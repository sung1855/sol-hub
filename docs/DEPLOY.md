# DEPLOY — sol-hub 운영 배포 가이드

> 버전: v0.1 (M1 종료 시점)
> 대상: 첫 운영 배포를 진행하는 운영자
> 참조: ADR-0001, ADR-0007, ADR-0011, [SECURITY_NOTES.md](SECURITY_NOTES.md)

---

## 1. 사전 요구사항

| 항목 | 버전/조건 | 비고 |
|---|---|---|
| Node.js | 20 LTS | CI와 동일 |
| pnpm | 10.x | `package.json#packageManager` 또는 `corepack enable` |
| PostgreSQL | 16 또는 17 | 관리형 권장(RDS/Neon/Supabase). Self-host도 가능 |
| HTTPS 종단점 | 필수(권장) | HSTS 헤더 동작 전제 (ADR-0011) |
| 시크릿 스토어 | 1Password / SOPS / 클라우드 시크릿 매니저 | `.env.local` 파일 형태 운영 환경 직접 배치 금지 |

---

## 2. 환경 변수

| 키 | 필수 | 설명 |
|---|---|---|
| `DATABASE_URL` | O | 운영 DB 연결 문자열 |
| `NEXTAUTH_URL` | O | 운영 도메인 (`https://example.com`) |
| `NEXTAUTH_SECRET` | O | 32바이트 이상 랜덤 (`openssl rand -base64 32`) |
| `NODE_ENV` | O | `production` 으로 고정 (CSP/HSTS 부착 조건) |
| `SOLHUB_HSTS` | (선택) | `0`이면 HSTS 비활성. HTTPS 미보장 환경에서만 |

전체 자리표시자: [.env.example](../.env.example) 참조.

### 시크릿 주입 원칙
- 운영 환경 변수는 **시크릿 스토어 → 배포 파이프라인**에서 주입. 파일/Git/공유 채널에 평문 저장 금지.
- `NEXTAUTH_SECRET`은 분기별 1회 또는 침해 의심 시 즉시 로테이션 (SECURITY_NOTES §4.4).
- 로테이션 절차: 신규 시크릿 생성 → 운영 스토어 갱신 → 재배포 → 기존 JWT 자동 무효화(서명 키 변경).

---

## 3. 빌드 & 배포 절차

### 3.1 처음 배포할 때

1. 운영 DB 생성 + `DATABASE_URL` 시크릿 등록.
2. 시크릿 등록: `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `NODE_ENV=production`.
3. 최초 마이그레이션 + 시드:
   ```bash
   pnpm install --frozen-lockfile
   pnpm exec prisma migrate deploy        # 운영용. dev/migrate dev 금지
   pnpm exec tsx prisma/seed.ts           # 관리자 1명 + 샘플 솔루션 3건
   # 운영 시드 후 admin@example.com 비밀번호("change-me")는 즉시 변경 — 별도 절차
   ```
4. 빌드 & 시작:
   ```bash
   pnpm build
   pnpm start
   ```

### 3.2 이후 배포 (롤링)

```bash
git pull
pnpm install --frozen-lockfile
pnpm exec prisma migrate deploy
pnpm build
pnpm start                               # 또는 PaaS의 자동 재시작
```

`prisma migrate deploy`는 미적용 마이그레이션만 적용. 파괴적 변경(컬럼 drop 등)은 ADR로 사전 승인.

### 3.3 PaaS 별 메모

- **Vercel**: Build Command = `pnpm build`, Install Command = `pnpm install --frozen-lockfile`. 마이그레이션은 빌드 단계 또는 별도 GitHub Actions에서 `prisma migrate deploy` 실행. 환경 변수는 Vercel Project Settings에서 등록. `public/uploads/`는 Vercel 서버리스에서 영속적 저장 불가 — S3/R2 전환 필요(M2 ADR 후보).
- **Cloud Run / Fly.io**: 컨테이너 기반. Dockerfile 작성 + 영속 볼륨에 `public/uploads` 마운트.
- **자체 VM**: pm2 또는 systemd 유닛으로 `pnpm start` 관리. `public/uploads` 백업 정책 별도.

---

## 4. 롤백

### 4.1 코드 롤백
직전 커밋으로 되돌린 뒤 재배포.

### 4.2 마이그레이션 롤백
**Prisma는 자동 down 마이그레이션을 생성하지 않는다.** 운영에서 down이 필요하면:

1. 새 forward 마이그레이션을 작성해 변경을 reverse하는 SQL을 추가.
2. `prisma migrate dev`로 dev에서 검증 후 `prisma migrate deploy`로 운영 적용.
3. 파괴적 reverse(데이터 손실)는 백업 복원 절차와 함께 ADR로 진행.

---

## 5. 감사 로깅 / 모니터링

- M1은 `console.log("[audit] <ISO> ...")` 수준. 표준 출력으로만 흘려보냄(SECURITY_NOTES §7.3).
- PaaS 로그 수집기(Vercel Logs, Cloud Logging 등)에서 검색 가능.
- 구조화 로거(pino) + 외부 수집기(Axiom/Datadog)는 M3+ 별도 ADR.

### 모니터링 항목 (수동, M1)
- 로그인 실패가 짧은 시간에 N회 이상 — IP+email 합성 키 rate limit이 1차 차단(SECURITY_NOTES §3.2).
- 5xx 응답 비율, 응답 시간.
- `Content-Security-Policy-Report-Only` 위반(브라우저 콘솔) — 1주 모니터링 후 ADR-0011에 따라 enforce 승격 검토.

---

## 6. 보안 체크리스트 (배포 전)

- [ ] `.env.local`이 운영 환경 파일시스템에 평문으로 남지 않음
- [ ] `NEXTAUTH_SECRET`이 32바이트 이상 랜덤
- [ ] `NEXTAUTH_URL`이 `https://` 시작
- [ ] HTTPS 종단점 정상 동작 (HSTS 부착 확인)
- [ ] `pnpm audit:high` 결과 0건
- [ ] `pnpm build` 녹색
- [ ] `prisma migrate deploy`로 마이그레이션 동기화 완료
- [ ] 시드 admin 비밀번호 즉시 변경 (운영 첫 배포 시)
- [ ] 운영 DB 사용자는 최소 권한 (수퍼유저 `postgres` 사용 금지 — SECURITY_NOTES §4.5)
- [ ] `public/uploads/` 영속 저장 확보 또는 S3 전환 계획 명시 (PaaS 환경 한정)
- [ ] 데모 시드 자산 라이센스 정리 — `public/seed/nspace.jpg`는 nspace24.com 메인 이미지의 정적 사본. 사용 허가 / 자체 자산 교체 / 시드 카드 제거 중 택일 (prisma/seed.ts 주석 참조)

---

## 7. 향후 보강 (M2+)

- 이미지 저장소를 `public/uploads` → S3/R2 전환 (서명 URL · CDN · 다중 인스턴스 공유)
- 구조화 로거 + 외부 로그 수집기
- CSP enforce 모드 승격 + nonce 도입
- HSTS preload 등록
- Dependabot security alerts(GitHub UI에서 활성화) — ADR-0012
- Owner / CODEOWNERS 도입 — Dependabot PR auto-reviewer
