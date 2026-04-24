# ARCHITECTURE

ADR-0001/0004/0005/0006/0007 ([shared/decisions.md](../shared/decisions.md)) 결정에 따른 구조.

## 1. 기술 스택

| 영역 | 선택 |
|---|---|
| 프레임워크 | Next.js 14 (App Router) |
| 언어 | TypeScript |
| UI | Tailwind CSS + shadcn/ui |
| ORM | Prisma |
| DB | PostgreSQL (로컬: Windows 네이티브 서비스 — ADR-0007) |
| 인증 | NextAuth (Auth.js) — Credentials Provider |
| API | Next.js Route Handlers (`app/api/**`) |
| 이미지 | `next/image` + `public/uploads/` (추후 S3 추상화) |
| 테스트 | Vitest + Playwright |
| 린트/포맷 | ESLint + Prettier |

별도 백엔드(Express/Nest)는 도입하지 않는다 — 현재 CRUD 규모에 Route Handlers로 충분 (ADR-0001).

## 2. 폴더 구조 (예정)

```
sol-hub/
├── CLAUDE.md                  # 최상위 지침 (팀메이트 자동 로드)
├── .gitignore
├── .claude/
│   ├── settings.json          # 실험 플래그 + teammateMode
│   ├── agents/                # 팀메이트 subagent 정의 (ADR-0004)
│   │   ├── orchestrator.md
│   │   ├── frontend.md
│   │   ├── backend.md
│   │   ├── designer.md
│   │   ├── tester.md
│   │   └── security.md
│   └── worktrees/             # 워크트리(git ignored)
├── docs/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   └── DATA_MODEL.md
├── shared/
│   └── decisions.md           # ADR 로그
├── scripts/
│   ├── db.sh                  # DB 헬퍼 (bash)
│   └── db.ps1                 # DB 헬퍼 (PowerShell)
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── src/
│   ├── app/
│   │   ├── (public)/
│   │   │   ├── page.tsx            # 메인 카드 그리드
│   │   │   └── solutions/[slug]/page.tsx  # 상세
│   │   ├── (admin)/
│   │   │   ├── admin/page.tsx      # 대시보드
│   │   │   ├── admin/login/page.tsx
│   │   │   └── admin/solutions/[id]/edit/page.tsx
│   │   └── api/
│   │       ├── auth/[...nextauth]/route.ts
│   │       └── solutions/route.ts
│   ├── components/
│   ├── lib/
│   │   ├── db.ts              # Prisma 클라이언트
│   │   ├── auth.ts            # NextAuth 설정
│   │   └── storage.ts         # 이미지 저장 추상화
│   ├── middleware.ts          # 관리자 라우트 보호 + rate limit
│   └── types/
├── public/
│   └── uploads/               # 로컬 썸네일 저장소
├── .env.example
├── package.json
├── next.config.mjs
├── tailwind.config.ts
└── tsconfig.json
```

## 3. 데이터 흐름

```
[Visitor]
  → GET /                 → app/(public)/page.tsx → Prisma.solution.findMany()
  → GET /solutions/:slug  → app/(public)/solutions/[slug]/page.tsx → Prisma.solution.findUnique()

[Admin]
  → POST /api/auth (NextAuth)     → 세션 쿠키 발급
  → GET /admin                    → middleware.ts 세션 체크
  → POST /api/solutions           → Prisma.solution.create()
  → PATCH /api/solutions/:id      → update
  → DELETE /api/solutions/:id     → delete
```

## 4. 주요 보안 통제 (ADR-0001 부가 결정)
- 관리자 라우트: `src/middleware.ts`에서 세션 검증 + IP 기반 rate limit (express-rate-limit 대체로 upstash/ratelimit 권장).
- NextAuth 세션 시크릿: `AUTH_SECRET`, 강력한 랜덤 값. 로컬은 `.env.local`, 운영은 시크릿 스토어.
- CSRF: NextAuth 기본 내장 — disable 금지.
- DB 쿼리: Prisma 파라미터 쿼리만 사용. `$queryRawUnsafe` 금지.
- 업로드: MIME 검증 + 크기 제한 + 랜덤 파일명. `public/uploads/`에 실행 가능 파일 저장 금지.

## 5. 로컬 개발 환경 (ADR-0007)
1. **Git for Windows** 설치 (Claude Code 네이티브 실행 요구사항).
2. **Claude Code CLI** 설치 (PowerShell): `irm https://claude.ai/install.ps1 | iex`
3. **PostgreSQL** 설치 (Windows 네이티브 서비스):
   ```powershell
   winget install PostgreSQL.PostgreSQL.17
   ```
   설치 중 `postgres` 수퍼유저 비밀번호를 지정(`.env.local` 에서 사용). 서비스는 자동 시작.
4. **Node.js 20 LTS + pnpm**:
   ```powershell
   winget install OpenJS.NodeJS.LTS
   npm install -g pnpm
   ```
5. DB 서비스 상태 확인 및 프로젝트 데이터베이스 생성:
   ```powershell
   powershell -File scripts\db.ps1 status
   powershell -File scripts\db.ps1 createdb
   ```
6. `.env.local` 구성 (`.env.example` 복사 후 `DATABASE_URL` 등 채움).
7. `pnpm install && pnpm prisma migrate dev && pnpm prisma db seed`
8. `pnpm dev`

## 5.1 팀 기동 (ADR-0004/0005/0006)
```powershell
cd C:\dev\sol-hub

# 1) 실시간 모니터 창 먼저 (선택, 권장)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\watch-team-split.ps1

# 2) 메인 Claude 세션
claude
```
Claude 세션에서 자연어로 팀 생성:
```
sol-hub 팀을 만들어줘. orchestrator/frontend/backend/designer/tester/security subagent를 팀메이트로 스폰.
```
- `Shift+Down`으로 팀메이트 순회, `Ctrl+T`로 태스크 리스트
- 훅이 자동으로 `logs/team.jsonl` 및 `logs/<agent>.log`에 이벤트 기록
- 팀 종료 시 리드에게 "clean up the team"

## 6. 변경 정책
아키텍처 변경은 [shared/decisions.md](../shared/decisions.md)에 새 ADR을 추가하고, 이전 ADR은 `Superseded by ADR-XXXX`로 연결.
