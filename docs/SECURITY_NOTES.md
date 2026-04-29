# SECURITY_NOTES — sol-hub 보안 정책 초안

> 버전: v0.1 (M1 초안)
> 작성: Security 에이전트
> 기준 ADR: ADR-0001, ADR-0007
> 상태: Draft — M1 구현의 기준선으로 사용. M3+ 보완 항목은 "향후 과제"에 명시.

---

## 1. 인증 / 세션

### 1.1 전략

- **Provider**: NextAuth.js Credentials Provider (`src/lib/auth.ts`)
- **세션 저장**: JWT 방식 (`strategy: "jwt"`). DB 세션 테이블 불필요.
- **비밀번호 해시**: bcrypt, cost factor 12 이상 권장. `AdminUser.passwordHash` 필드에 저장.
- **세션 만료**: `maxAge: 43200` (12시간). 관리자는 한 작업 세션 이후 재인증 강제. 장시간 무인 오픈 브라우저를 통한 피해를 제한하기 위한 판단.

> **[ADR 후보]** 세션 만료를 12시간보다 짧게(예: 2시간 + sliding 갱신) 조정하는 정책은 UX-보안 트레이드오프가 있으므로 별도 ADR 심사 권장.

### 1.2 쿠키 속성

NextAuth가 기본적으로 설정하는 속성 외에 아래를 명시적으로 확인한다.

| 속성 | 값 | 이유 |
|---|---|---|
| `HttpOnly` | true | JS에서 세션 토큰 접근 차단 (XSS 완화) |
| `SameSite` | `Lax` | CSRF 대부분 차단, 일반 링크 이동은 허용 |
| `Secure` | 운영 환경 true | HTTPS 아닌 채널로 쿠키 전송 금지 |
| `Path` | `/` | NextAuth 기본값 유지 |

로컬 개발(`http://localhost`)에서는 `Secure=false`가 정상이나 운영 배포 시 반드시 `Secure=true`임을 확인해야 한다.

### 1.3 CSRF 대응

- NextAuth 내장 CSRF 토큰(`csrfToken`)을 **비활성화하지 않는다**. `csrf: false` 옵션 사용 금지.
- Next.js App Router의 Server Actions + Route Handlers 조합에서 SameSite=Lax가 1차 방어선.
- `GET` Route Handler에서 상태 변경 작업을 수행하지 않는다(멱등성 원칙).

---

## 2. 관리자 가드 (미들웨어 RBAC)

### 2.1 보호 대상 경로

```
/admin              (대시보드, 인증 필요)
/admin/*            (모든 하위 경로, 인증 필요)
/admin/login        (로그인 폼 — 미인증 접근 허용, rate limit은 적용)
/api/solutions      POST
/api/solutions/*    PATCH, DELETE
/api/uploads/*      POST
```

### 2.2 미들웨어 동작 흐름

`src/middleware.ts`는 아래 순서로 동작해야 한다.

1. 요청 경로가 `matcher` 패턴에 해당하는지 확인
2. `/admin/login`은 rate limit만 적용하고 인증 검사 없이 통과
3. `getToken()` 으로 JWT 검증 — 토큰 없음/만료 시 `/admin/login?callbackUrl=…` 리다이렉트
4. 토큰의 `role` 클레임이 `"admin"` 인지 확인 — 불일치 시 `/admin/login` 리다이렉트 (403 대신 리다이렉트로 정보 노출 최소화)
5. Rate limit 검사 (섹션 3 참고) — 초과 시 `429 Too Many Requests` 반환
6. 통과 — `next()` 호출

### 2.3 matcher 설정 예시

```typescript
// src/middleware.ts 에 추가할 config export 형태
export const config = {
  matcher: [
    "/admin/:path*",
    "/api/solutions/:path*",
    "/api/uploads/:path*",
  ],
};
```

`/admin/login`은 `matcher`에 포함하되, 미들웨어 내부 로직에서 경로 비교 후 통과 처리한다. `matcher`에서 제외하면 로그인 폼 자체에 rate limit 적용이 불가능해지므로 포함 유지가 권장된다.

### 2.4 JWT 역할 클레임 주입

NextAuth `jwt` 콜백에서 `token.role = "admin"` 을 주입하고, `session` 콜백에서 `session.user.role` 에 반영해야 한다. 미들웨어는 `getToken()` 반환값의 `role` 클레임을 신뢰한다.

> **중요**: `token.role`은 서명된 JWT 내부에 있으므로 클라이언트가 위조할 수 없다. 단, `NEXTAUTH_SECRET`이 유출되면 전체 토큰 위조가 가능하므로 시크릿 관리(섹션 4)가 핵심 전제조건이다.

---

## 3. Rate Limit

### 3.1 M1 정책 — 인메모리 토큰 버킷

M1은 외부 Redis 의존성 없이 **인메모리 Map** 기반 rate limit을 `src/middleware.ts` 또는 전용 `src/lib/rateLimit.ts`에 구현한다.

> **[ADR 후보]** M3+에서 `@upstash/ratelimit` + Upstash Redis로 교체하면 멀티 인스턴스/엣지 배포에서도 공유 카운터를 유지할 수 있다. M1은 단일 프로세스 로컬 실행이 전제이므로 인메모리로 충분하다.

### 3.2 엔드포인트별 한도

| 엔드포인트 | 식별 키 | 한도 | 윈도우 |
|---|---|---|---|
| `POST /api/auth/callback/credentials` (로그인) | IP + 이메일 | 10회 | 15분 |
| `POST /api/uploads` (썸네일 업로드) | IP | 20회 | 1시간 |
| `POST/PATCH/DELETE /api/solutions` | IP | 60회 | 1시간 |

로그인 엔드포인트에 IP + 이메일 복합 키를 사용하는 이유: IP만 사용하면 NAT 환경에서 정상 사용자가 공격에 연루될 수 있고, 이메일만 사용하면 IP 로테이션으로 우회 가능하다.

### 3.3 429 응답 형식

```
HTTP/1.1 429 Too Many Requests
Retry-After: 900
Content-Type: application/json

{ "error": "요청이 너무 많습니다. 잠시 후 다시 시도하세요." }
```

`Retry-After` 헤더는 초 단위 잔여 대기 시간을 담는다.

---

## 4. 환경변수 / 시크릿 관리

### 4.1 필수 환경변수 목록

| 변수명 | 설명 | .env.example 자리표시자 |
|---|---|---|
| `NEXTAUTH_SECRET` | JWT 서명 및 쿠키 암호화 키. **32바이트 이상 랜덤 필수** | `your-nextauth-secret-min-32-chars` |
| `NEXTAUTH_URL` | 앱 기본 URL. 운영에서는 `https://` 필수 | `http://localhost:3000` |
| `DATABASE_URL` | 개발/운영 Postgres 연결 문자열 | `postgresql://USER:PASSWORD@localhost:5432/sol_hub` |
| `DATABASE_URL_TEST` | 테스트 전용 DB. 개발 DB와 반드시 분리 | `postgresql://USER:PASSWORD@localhost:5432/sol_hub_test` |

### 4.2 파일 관리 원칙

- `.env.local`: 로컬 전용. 실제 값 보유. **절대 git 커밋 금지**. `.gitignore`에 반드시 포함.
- `.env.example`: 자리표시자 값만. 실제 시크릿 없이 커밋 가능. 팀원 온보딩 안내용.
- 운영 환경 변수: 1Password, SOPS 등 외부 시크릿 스토어에서 CI/CD 시점에 주입. 파일로 저장하거나 커밋하지 않는다.
- **공유 채널(Slack, 이메일, PR 설명, 커밋 메시지 등)에 자격증명 절대 금지.**

### 4.3 NEXTAUTH_SECRET 생성 방법

```bash
# bash / Git for Windows
openssl rand -base64 32

# PowerShell 대안
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
```

길이가 32바이트 미만이면 JWT 서명 강도가 저하되므로 반드시 32바이트 이상을 사용한다.

### 4.4 로테이션 정책

- **정기 로테이션**: 분기별(3개월) 1회.
- **침해 의심 시**: 즉시 교체.
- **교체 절차**: 신규 시크릿 생성 → 운영 스토어 갱신 → 재배포 → 기존 JWT 자동 무효화 (서명 키 변경으로 기존 세션 강제 로그아웃 발생).
- `DATABASE_URL` 비밀번호: 동일 주기 또는 Postgres 서버 정책에 따름.

### 4.5 ADR-0007 특이사항 (Windows 네이티브 Postgres)

- `postgres` 수퍼유저 비밀번호는 설치 시 지정한 값을 `.env.local`에만 기입한다.
- 운영/개발 실사용 연결에는 수퍼유저 계정(`postgres`) 대신 **최소 권한 DB 사용자**를 별도 생성 후 연결을 권장한다(필요 권한: `SELECT`, `INSERT`, `UPDATE`, `DELETE` on 대상 테이블 + `USAGE` on sequences).

> **[ADR 후보]** 운영 환경 시크릿 스토어(1Password/SOPS)와 CI/CD 파이프라인 연동 방식을 별도 ADR로 결정.

---

## 5. 업로드 정책

### 5.1 허용 MIME 타입 (화이트리스트)

| MIME | 허용 | 비고 |
|---|---|---|
| `image/png` | O | |
| `image/jpeg` | O | |
| `image/webp` | O | |
| `image/gif` | 조건부 | M1에서는 제외 권장. 필요 시 ADR 심사 후 추가 |
| `image/svg+xml` | X | 사용자 업로드 SVG는 `<script>` 삽입으로 XSS 가능 — 차단 유지. `public/seed/*.svg` 자체 작성 자산은 ADR-0014에 따라 별도 허용(sandbox + `script-src 'none'` CSP) |
| `application/*` | X | |
| 위 목록 외 모든 MIME | X | 화이트리스트 방식 엄격 적용 |

### 5.2 서버 측 검증 순서

1. **Content-Type 헤더** 확인 (보조 참고. 클라이언트 제어 값이므로 단독 신뢰 금지)
2. **Magic bytes(파일 시그니처)** 서버 직접 확인 — `file-type` 또는 `image-type` 라이브러리 사용 권장
3. **파일 크기**: 2MB 이하. `Content-Length` 헤더 + 스트림 읽기 중 누적 크기 모두 확인
4. **확장자**: 허용 목록(`.png`, `.jpg`, `.jpeg`, `.webp`)에 없으면 거부
5. **파일명 정규화**: 원본 파일명 무시. `crypto.randomUUID()` + 허용 확장자 조합으로 새 이름 부여

### 5.3 경로 traversal 방지

- 저장 경로는 `public/uploads/<uuid>.<ext>` 고정 패턴.
- 파일명에 `../`, `..\`, URL 인코딩 변형(`%2e%2e%2f` 등) 포함 여부를 별도 검사.
- `path.resolve()` 결과가 허용 디렉터리(`public/uploads/`) 내부인지 확인(jail check). 허용 경계 밖이면 즉시 거부.

### 5.4 실행 가능 파일 차단

`public/uploads/` 디렉터리 내에 `.php`, `.js`, `.html`, `.sh`, `.exe`, `.cgi`, `.asp` 등 실행 가능 확장자가 절대 생성되지 않도록 **허용 확장자 화이트리스트**로만 저장한다. 블랙리스트 방식은 사용하지 않는다(누락 위험 존재).

### 5.5 파일 크기 2MB 선정 근거

썸네일 카드 이미지 용도이므로 2MB는 충분하다(`next/image` 최적화 후 실제 전송 크기는 더 작아짐). 고해상도 대표 이미지 등 용도 확장 시 ADR로 상향 심사.

---

## 6. 의존성 감사

### 6.1 감사 주기

| 시점 | 방법 | 비고 |
|---|---|---|
| PR 머지 전 | `pnpm audit` | CI 파이프라인에서 자동화 권장 |
| 주간 | `pnpm audit --audit-level=high` | |
| 월간 | `pnpm outdated` 전체 검토 | |

### 6.2 취약점 대응 SLA

| 심각도 | 대응 기한 | 조치 |
|---|---|---|
| Critical (CVSS 9.0+) | 24시간 이내 | 즉시 패치 또는 해당 기능 임시 차단 |
| High (CVSS 7.0–8.9) | 1주 이내 | 패치 버전 확인 후 업그레이드 |
| Medium (CVSS 4.0–6.9) | 다음 정기 스프린트 | 배포 전 해결 목표 |
| Low (CVSS < 4.0) | 월간 검토 시 처리 | |

### 6.3 공급망 원칙

- `pnpm-lock.yaml` 반드시 커밋. lockfile 없는 의존성 설치 금지.
- 신규 타사 패키지 추가 시 Security 에이전트 리뷰 선행.
- `postinstall` 스크립트가 포함된 패키지 추가 시 Security 에이전트 승인 필요.
- 패키지 이름 타이포스쿼팅 주의(예: `next-auth` vs `nextauth`, `prisma` vs `prisrna`).

---

## 7. 로깅 / 에러 처리

### 7.1 에러 노출 원칙

- 클라이언트(브라우저, API 응답)에는 **고정 문구**만 반환.
- 스택트레이스, DB 에러 메시지, 파일 경로, SQL 구문 등 내부 정보 외부 노출 금지.
- 고정 문구 예시: `"요청을 처리할 수 없습니다."` (500), `"인증이 필요합니다."` (401), `"접근이 거부되었습니다."` (403), `"요청이 너무 많습니다."` (429).
- 실제 에러 내용은 서버 콘솔 또는 내부 로그에만 기록한다.

### 7.2 로그 금지 항목

아래 정보는 어떤 로그에도 기록하지 않는다.

- `NEXTAUTH_SECRET` 및 JWT 토큰 원문
- `DATABASE_URL` (비밀번호 포함)
- 비밀번호 평문 또는 bcrypt 해시
- 세션 쿠키 토큰 값
- 업로드 파일 원본 내용

### 7.3 감사 로그 대상

아래 이벤트는 서버 로그에 반드시 기록한다. 민감 정보(비밀번호, 토큰)는 포함하지 않는다.

| 이벤트 | 기록 항목 |
|---|---|
| 관리자 로그인 성공 | `timestamp`, `email`, `ip` |
| 관리자 로그인 실패 | `timestamp`, `email`(마스킹 가능), `ip`, `reason` |
| Solution 생성 | `timestamp`, `adminId`, `solutionId`, `slug` |
| Solution 수정 | `timestamp`, `adminId`, `solutionId`, 변경된 필드 목록 |
| Solution 삭제 | `timestamp`, `adminId`, `solutionId` |
| 업로드 성공/실패 | `timestamp`, `ip`, `fileSize`, `detectedMime`, `result` |
| Rate limit 초과 | `timestamp`, `ip`, `endpoint` |

M1에서는 `console.log` 수준으로 시작해도 무방하다. M4+ 이전에 구조화 로거(`pino` 등) 도입 검토.

> **[ADR 후보]** 구조화 로거 및 감사 로그 외부 저장소(Axiom, Datadog 등) 연동 방식을 별도 ADR로 결정.

---

## 8. 보안 헤더

`next.config.mjs`의 `headers()` 함수에서 아래 헤더를 전체 경로(`source: "/(.*)"`)에 적용한다.

| 헤더 | 권장 값 | 이유 |
|---|---|---|
| `X-Frame-Options` | `DENY` | Clickjacking 방지 |
| `X-Content-Type-Options` | `nosniff` | MIME 스니핑 방지 |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | 외부 링크로 referrer 누출 제한 |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | 불필요한 브라우저 API 차단 |
| `X-XSS-Protection` | `1; mode=block` | 구형 브라우저 XSS 필터 활성화 |

`Strict-Transport-Security`(HSTS)는 HTTPS 배포 환경에서만 활성화한다(섹션 10 참고).

---

## 9. SQL 인젝션 방지

- **Prisma 파라미터 쿼리만 사용**. 사용자 입력은 모두 Prisma 모델 API로 처리.
- `prisma.$queryRaw` 사용 시 반드시 태그드 템플릿 리터럴(`Prisma.sql` 태그) 사용. 문자열 연결 금지.
- `prisma.$queryRawUnsafe` 및 `prisma.$executeRawUnsafe` **사용 금지**. 코드 리뷰에서 자동 차단 대상으로 간주.
- `slug`, `title`, `email` 등 사용자 입력이 포함된 조건은 반드시 Prisma `where` 객체로 전달.

---

## 10. 향후 과제 (M4+)

아래 항목은 M1~M3 범위 밖이며, 운영 배포 전 별도 ADR 및 구현이 필요하다.

### 10.1 CSP (Content Security Policy)

- `next.config.mjs` 또는 미들웨어에서 `Content-Security-Policy` 헤더 설정.
- 최소 정책 후보: `default-src 'self'; img-src 'self' data: blob:; script-src 'self'`.
- `next/image` 외부 도메인, shadcn/ui 인라인 스타일 처리 방식 사전 검토 필요.

> **[ADR 후보]** CSP 정책 수준(Report-Only vs Enforce, nonce 방식 여부)을 별도 ADR로 결정.

### 10.2 HSTS (HTTP Strict Transport Security)

- HTTPS 배포 환경에서만 활성화. 비HTTPS 환경에서 활성화 시 브라우저 캐시로 인해 롤백이 어려움.
- 권장 값: `Strict-Transport-Security: max-age=31536000; includeSubDomains`.
- Preload 등록은 도메인 확정 이후 별도 심사.

### 10.3 이미지 CDN 서명 URL

- 현재 `public/uploads/` 직접 서빙 방식 → M4+에서 S3/Cloudinary 전환 시 서명 URL(`X-Amz-Signature` 등) 적용.
- 서명 만료 시간은 공개 썸네일 vs 비공개 자산 접근 시나리오에 따라 결정.

### 10.4 구조화 로거 및 감사 로그 외부 저장

- `pino` + 외부 로그 수집기 도입 검토.
- 로그인 실패 임계치 초과 시 알림(이메일/Slack) 연동 검토.

### 10.5 의존성 자동 업데이트

- Dependabot 또는 Renovate 설정으로 보안 패치 PR 자동 생성.

---

## 체크리스트 (Backend/Frontend 구현 후 Security 리뷰 전 자가 점검)

<!-- M1 Security 리뷰 완료: 2026-04-24. 판정 기준: PASS/FAIL/WARN -->
<!-- M1+업로드슬라이스 Security 리뷰 완료: 2026-04-24. -->
- [x] `NEXTAUTH_SECRET`이 `.env.local`에만 존재하고 `.env.example`에는 자리표시자만 있는가
- [x] `.env.local`이 `.gitignore`에 포함되어 있는가
- [ ] `NEXTAUTH_SECRET`이 32바이트 이상 랜덤 값인가 (`openssl rand -base64 32` 등) <!-- 미충족 사유: 런타임 실제 값 검증 불가. .env.example 자리표시자 문자열이 짧음. 운영 배포 전 직접 확인 필요 -->
- [x] `middleware.ts`의 `matcher`가 `/admin/:path*`, `/api/solutions/:path*`, `/api/uploads/:path*`를 포함하는가
- [x] `/admin/login` 경로는 matcher에 포함하되 미들웨어 내부에서 인증 검사 없이 통과 처리하는가
- [x] JWT 콜백에서 `role` 클레임이 주입되고 미들웨어에서 검증되는가
- [x] 로그인 엔드포인트에 IP + 이메일 복합 키 rate limit이 적용되는가 <!-- 충족: 미들웨어(IP, 10/15min) + authorize() 내부(email 단위, 5/15min) 2중 방어. src/lib/auth.ts authorize() 상단 checkRateLimit 참조 -->
- [x] 업로드 핸들러에서 Magic bytes 검증을 수행하는가 <!-- 충족: file-type 라이브러리로 magic bytes 검증 구현. src/app/api/uploads/route.ts:74~87 -->
- [x] 업로드 파일명이 UUID로 정규화되는가 <!-- 충족: crypto.randomUUID() + MIME 기반 확장자. src/app/api/uploads/route.ts:93 -->
- [x] 업로드 저장 경로에 jail check가 있는가 <!-- 충족: path.resolve() + startsWith(resolvedDir + path.sep) 검사. src/app/api/uploads/route.ts:99~107 -->
- [x] `$queryRawUnsafe` / `$executeRawUnsafe` 사용이 없는가
- [x] 500 에러 응답에 스택트레이스나 내부 메시지가 포함되지 않는가
- [ ] `pnpm audit` 통과 (High 이상 취약점 없음) <!-- 미충족 사유: 리뷰 시점 미실행. 별도 확인 필요 -->
- [ ] `externalUrl` Zod 검증에서 `javascript:` / `data:` 등 위험 스키마를 차단하는가 <!-- FAIL: z.string().url()은 javascript: URL을 통과시킴. SECURITY_NOTES §5 §10 참고. BLOCKING — 운영 전 수정 필요 -->
- [x] 업로드 핸들러에서 `req.formData()` 호출 전 Content-Length 기반 선제 차단이 있는가 <!-- 충족: MAX_SIZE+64KB 초과 시 formData 파싱 없이 즉시 413 반환. src/app/api/uploads/route.ts POST() 상단 참조 -->
- [ ] 감사 로그에 timestamp가 포함되는가 <!-- WARN: 현재 console.log 출력에 timestamp 없음. Node.js 런타임 기본 출력 의존. M2 구조화 로거 도입 시 보완 권고 -->
