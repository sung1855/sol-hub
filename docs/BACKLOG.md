# BACKLOG — sol-hub M3+

> 버전: v0.1 (M2 종료 시점, 2026-04-30)
> 목적: M3 이후로 미루는 기능·구조 변경을 한 곳에 모아 관리.
> 운영 배포 전 결정이 필요한 항목은 [docs/DEPLOY.md](DEPLOY.md) §체크리스트 참조.

---

## 1. 데이터 모델 확장

### 1.1 Category 모델 도입
- 현재: `Solution.tags String[]` 단일 필드로 분류·필터링.
- 한계: 태그 정규화 어려움(대소문자/오타/유사 태그 정리 부담), 정렬·계층 관계 표현 불가.
- 제안:
  ```prisma
  model Category {
    id          String     @id @default(cuid())
    slug        String     @unique
    name        String
    parentId    String?
    parent      Category?  @relation("CategoryTree", fields: [parentId], references: [id])
    children    Category[] @relation("CategoryTree")
    solutions   Solution[]
  }
  ```
  - Solution↔Category many-to-many 또는 단일 categoryId.
  - 어드민에서 카테고리 CRUD UI.
- 도입 조건: 솔루션 30건+ 또는 분류 체계 요구사항이 명시될 때.

### 1.2 다중 스크린샷 (`SolutionAsset`)
- 현재: `thumbnailUrl` 단일 이미지만.
- 한계: 상세 페이지에 추가 스크린샷·갤러리 표현 불가.
- 제안:
  ```prisma
  model SolutionAsset {
    id          String   @id @default(cuid())
    solutionId  String
    solution    Solution @relation(fields: [solutionId], references: [id], onDelete: Cascade)
    url         String
    caption     String?
    sortOrder   Int      @default(0)
    createdAt   DateTime @default(now())
    @@index([solutionId, sortOrder])
  }
  ```
  - 어드민 폼에 다중 업로드 UI (드래그·정렬).
  - 상세 페이지에 갤러리/캐러셀 컴포넌트.
- 도입 조건: 시각 자산 풍부화 요구가 명확해지는 시점.

### 1.3 AdminUser 다중 역할
- 현재: 단일 admin 모델 (모든 admin이 동등 권한).
- 한계: editor/admin/superadmin 같은 위계 분리 불가.
- 제안:
  ```prisma
  enum AdminRole { SUPERADMIN ADMIN EDITOR }
  // AdminUser에 role AdminRole @default(ADMIN) 필드
  ```
  - 미들웨어 RBAC을 role별로 분기 (editor는 글 작성만, admin은 사용자 관리, superadmin은 정책 변경).
  - JWT 토큰의 role 클레임을 enum으로.
- 도입 조건: 운영자 2명 이상 + 권한 분리 요구.

---

## 2. 운영·관측

### 2.1 외부 로그 수집기
- 현재: pino JSON 라인이 stdout/PaaS 로그 수집기로 흘러감 (M2-8).
- 다음: Axiom / Datadog / Better Stack 등 외부 수집기 통합.
- 도입 조건: 운영 배포 후 로그 검색·알림 요구.

### 2.2 모니터링 대시보드
- 5xx 비율 / p95 latency / 로그인 실패율 / rate limit 초과 비율.
- Grafana / Vercel Analytics / Datadog 등.

### 2.3 로그인 실패 알림 채널 확장
- 현재: Console + Slack webhook (M2-8).
- 다음: 이메일(SMTP/Resend) / Discord / PagerDuty 등.

### 2.4 감사 로그 영구 보존
- pino → 외부 저장소(S3 / BigQuery / ClickHouse).
- SECURITY_NOTES §7.3 이벤트(login, solution.*, upload, rate_limit)를 정책 기반 N개월 보관.

---

## 3. 보안

### 3.1 CSP enforce 승격 (Report-Only → Enforce)
- 현재: ADR-0011/0016에 따라 Report-Only.
- 조건: 운영 배포 후 1주+ 위반 모니터링 + 화이트리스트 보강.
- ADR-0011 §"되돌릴 조건" 참조.

### 3.2 CSP `'unsafe-inline'` (style-src) 제거
- 현재: shadcn/Radix 인라인 스타일 호환 위해 유지 (ADR-0016 §한계).
- 다음: nonce를 style에도 적용하거나 hashed-allowlist 도입.
- 도입 조건: shadcn/Radix가 nonce 기반 inline style 지원 추가.

### 3.3 HSTS preload 등록
- 도메인 확정 후 chromium preload list 등록 (https://hstspreload.org/).
- ADR-0011 §10.2.

### 3.4 SVG 자체 sanitize 도입
- 현재: 자체 작성 시드 SVG만 허용 (ADR-0014).
- 다음: 사용자 업로드 SVG 허용 시 svgo strict + DOMPurify SVG 모드.
- 도입 조건: 어드민이 SVG 업로드를 요구.

### 3.5 의존성 자동 업데이트 정책 확장
- 현재: Dependabot weekly + 메이저는 ignore (ADR-0012).
- 다음: 메이저 후보를 별도 라벨로 자동 PR 생성 + 매뉴얼 머지 워크플로.

---

## 4. UI / UX

### 4.1 어드민 폼 Markdown 미리보기 개선
- 현재: 편집/미리보기 탭 토글 (M2-6 shiki까지 적용).
- 다음: 좌우 split-view + 동기 스크롤.
- 도입 조건: 본문 길어지는 사용 사례 누적.

### 4.2 검색 debounced auto-update
- 현재: 폼 submit 기반 (F1).
- 다음: 입력 후 300ms debounce + URL 자동 갱신.

### 4.3 카드 그리드 가상화
- 현재: 페이지당 12개 (F1 PAGE_SIZE).
- 다음: 솔루션 100건 이상이 되면 react-window 기반 virtual scroll 검토.

### 4.4 a11y 강화
- 키보드 단축키 토너먼트(검색 `/`, 필터 토글 `f` 등).
- 스크린 리더 자세한 라벨링.
- 색대비 자동 검증 도구(axe-core) CI 통합.

---

## 5. 인프라·배포

### 5.1 ImageStorage S3/R2 어댑터 구현
- 현재: LocalDiskStorage만 (ADR-0015, M2-3).
- 다음: S3/R2 어댑터 + 마이그레이션 스크립트 + 서명 URL 처리.
- 도입 조건: 운영 PaaS 결정 후 (Vercel·Cloud Run 등 영속 디스크 부재 환경).

### 5.2 데이터베이스 백업
- pg_dump 스케줄 / 관리형 Postgres의 자동 스냅샷.
- 보존 기간: 운영 정책에 따라 결정 (예: 7일 + 월간 1회 영구).

### 5.3 DR 시나리오 / 멀티 리전
- 현 단계는 단일 리전 가정.
- 다음: 읽기 복제본 / 다중 리전 / failover 절차.

---

## 6. 테스트 / 품질

### 6.1 시각 회귀 테스트(Playwright snapshot)
- 카드 그리드, 상세 페이지, 어드민 폼 — 디자인 회귀 자동 감지.
- OS/폰트 차이로 깨지기 쉬워 도입 시 베이스라인 관리 정책 필요.

### 6.2 axe-core a11y CI 통합
- Playwright + `@axe-core/playwright`로 페이지별 a11y 점수 측정.

### 6.3 부하 테스트
- k6 / artillery — 100 RPS 기준 응답 시간 / DB 커넥션 풀 검증.

---

## 7. 분류 외

### 7.1 인터내셔널라이제이션 (i18n)
- 현재: 한국어 단일.
- 다음: next-intl 등으로 다국어 지원 (en/ja 후보).

### 7.2 RSS / 사이트맵
- 솔루션 추가 시 RSS 자동 발행, sitemap.xml 자동 생성.

### 7.3 외부 OAuth 제공자
- 현재: Credentials만 (NextAuth).
- 다음: Google / GitHub / Microsoft (관리자 풀이 회사 도메인일 때).

---

## 우선순위 가이드

운영 배포 전:
- 5.1 (S3/R2) — PaaS 영속 저장 가능성 따라
- 5.2 (DB 백업)
- 3.1 (CSP enforce 승격) — 모니터링 후

운영 배포 직후 (1~3개월):
- 2.1 (외부 로그 수집기), 2.2 (모니터링), 2.3 (알림 채널 확장)
- 3.3 (HSTS preload — 도메인 확정 후)
- 6.2 (axe-core CI)

기능 수요 누적 시:
- 1.x (모델 확장)
- 4.x (UI/UX)
- 7.x (i18n/RSS/OAuth)
