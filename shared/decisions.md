# Decisions Log

프로젝트 중대 결정 사항을 **ADR(Architecture Decision Record) 스타일**로 기록합니다.
한 결정 = 한 블록. 뒤집힐 경우 원 결정을 지우지 말고 하단에 **Superseded by**로 연결하세요.

---

## ADR-0001 — 기술 스택 기본안

- **일자**: 2026-04-24
- **상태**: Accepted
- **참여**: Orchestrator(팀장), Frontend, Backend, Security 에이전트
- **결정**: **Next.js 14 (App Router)** + **TypeScript** + **Prisma** + **PostgreSQL** + **Tailwind CSS** + **shadcn/ui** + **NextAuth(Auth.js)**

### 토론 요지
- **Frontend**: App Router + Tailwind는 카드 리스트/상세 페이지 SSR과 관리자 CRUD에 적합. shadcn/ui로 UI 생산성 확보 제안.
- **Backend**: 초기 기본안의 SQLite에 반대. **PostgreSQL로 시작**하여 prod parity 확보(JSON/배열/트랜잭션 차이 회피). 현재 CRUD 규모에는 Next.js Route Handlers로 충분, 별도 Express/Nest는 과설계.
- **Security**: **PostgreSQL 선호**. SQLite는 파일 권한·동시성·백업 암호화가 취약하여 운영 전환 시 재작업 발생. NextAuth 세션 시크릿·CSRF 관리와 Prisma raw query의 SQLi가 주요 우려.

### 부가 결정
- 썸네일 이미지는 `next/image` + `public/` 폴더로 시작, 추후 S3/Cloudinary 전환을 위한 추상화 레이어 설계.
- 초기 Prisma 모델: `Solution`, `AdminUser` 2개로 고정 (1스프린트 범위).
- 관리자 인증은 **NextAuth Credentials Provider** 사용.
- 관리자 라우트는 **미들웨어 레벨 RBAC + rate limit** 적용.
- `.env`는 git-ignore, 시크릿은 별도 스토어(1Password/SOPS 등) 분리. 공유 채널 파일에 자격증명 절대 금지.

---

## ADR-0002 — 에이전트 실행 방식

- **일자**: 2026-04-24
- **상태**: **Superseded by ADR-0004** (2026-04-24)
- **참여**: Orchestrator, Frontend, Backend, Security
- **결정**: **(A) 각 에이전트를 별도 Claude Code 세션**으로 실행하고, 터미널 멀티플렉서로 패널 분할하여 병렬 작업. 에이전트 간 소통은 **파일 기반 공유 채널**(`shared/`) 사용.

### 토론 요지 (만장일치)
- **Frontend**: 프론트/백엔드/관리자 UI를 동시에 독립 진행 가능, 컨텍스트 오염 없이 속도가 빠름.
- **Backend**: 에이전트별 컨텍스트·로그 격리가 명확해 디버깅/롤백이 쉽고, 병렬 작업 충돌이 줄어듦.
- **Security**: 보안 리뷰어는 구현 에이전트의 컨텍스트에 오염되지 않은 **독립 프로세스에서 diff만 읽어야** 판단이 객관적.

### 대안 (기각)
- (B) 단일 세션 + Claude Code 서브에이전트(`Agent` 툴): 구현 간단, 단 "tmux로 각 팀원의 작업을 실시간 확인"이라는 원 요구를 충족하지 못함.

---

## ADR-0003 — 터미널 환경

- **일자**: 2026-04-24
- **상태**: **Superseded by ADR-0005** (2026-04-24)
- **참여**: Orchestrator, Frontend, Backend, Security
- **결정**: **WSL + tmux** (Ubuntu on WSL2 가정). 투표 2:1 + Postgres 채택과의 일관성으로 채택.

### 토론 요지
- **Backend**: Prisma/Docker/Postgres는 리눅스에서 가장 안정적, tmux 세션 지속성이 장시간 에이전트 운영에 유리.
- **Security**: POSIX 권한 모델과 표준 보안 툴체인(ssh-agent, gpg, semgrep 등)이 네이티브 동작, 공급망·시크릿 관리 일관성 확보.
- **Frontend (반대 의견)**: Windows Terminal 패널 분할 선호 — Next.js/Prisma가 Windows 네이티브에서 동작하므로 WSL 오버헤드 불필요.

### 타협안
- **WSL + tmux**를 기본으로 채택하되, `scripts/`에 Windows Terminal 대체 런처도 제공하여 프론트엔드 단독 작업 시 선택 가능하게 함.

---

## ADR-0004 — 공식 Agent Teams 채택 (Supersedes ADR-0002)

- **일자**: 2026-04-24
- **상태**: Accepted
- **참여**: Orchestrator (공식 문서 검증 기반)
- **결정**: 커스텀 파일 기반 공유 채널(`shared/board.md`, `shared/questions.md`) 대신 Claude Code의 **공식 Agent Teams 기능**(실험적)을 채택한다. 역할별 에이전트는 `.claude/agents/*.md` subagent 정의로 작성하고, 리드(Orchestrator) 세션이 자연어 지시로 팀을 구성한다.

### 결정 근거
- 우리가 직접 구현하려 한 "리드 + 여러 팀메이트 + 공유 태스크 리스트 + 에이전트 간 메시징"이 **이미 공식 내장 기능**으로 존재.
- 공식 Agent Teams 구성요소가 우리 설계에 1:1 대응:
  - Team lead = Orchestrator 역할
  - Teammates = Frontend/Backend/Designer/Tester/Security
  - Shared task list (`~/.claude/tasks/{team-name}/`) = 우리의 `shared/board.md`
  - Mailbox messaging = 우리의 `shared/questions.md`
- **파일 잠금 기반 태스크 클레임**·자동 의존성 해제·`TeammateIdle`/`TaskCreated`/`TaskCompleted` 훅 등 우리가 구현하지 않은 신뢰성 기능 내장.
- 요구사항: Claude Code v2.1.32+, `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` 설정 필요.

### 이후 구조
- **유지**: `CLAUDE.md`(팀메이트 자동 로드), `docs/`, `shared/decisions.md`(ADR 로그).
- **제거**: `shared/board.md`, `shared/questions.md`, `scripts/team.sh`, `scripts/team.ps1`, `agents/_shared.md`, `agents/*.md`.
- **신설**: `.claude/settings.json`(실험 플래그 + `teammateMode`), `.claude/agents/*.md` (프론트매터 포함 subagent 정의). `.gitignore`에 `.claude/worktrees/`.

### 알려진 한계 (실험 기능 공식 명시)
- In-process 팀메이트는 `/resume`·`/rewind` 복원 불가 — 필요 시 리드가 재생성.
- 태스크 상태 지연 가능.
- 한 세션당 **한 팀**만.
- 팀메이트가 추가 팀을 만들 수 없음 (Nested teams 금지).
- Lead 고정: 팀을 만든 세션만 lead, 승격/이전 불가.
- 스플릿 패널은 tmux 또는 iTerm2 필요 (ADR-0005 참조).

### 운영 규약
- 팀 시작: 자연어로 "sol-hub 팀을 만들어 — Orchestrator 역할로, Frontend/Backend/Designer/Tester/Security 팀메이트 소환"
- 팀 종료: "clean up the team" — 리드에게만 요청(팀메이트는 cleanup 금지, 공식 경고 준수).
- 중요한 아키텍처 결정은 계속 이 파일에 **ADR**로 기록. 일상 태스크는 내장 태스크 리스트 사용.

---

## ADR-0005 — 팀메이트 디스플레이 = In-Process (Supersedes ADR-0003)

- **일자**: 2026-04-24
- **상태**: Accepted
- **참여**: Orchestrator
- **결정**: 팀메이트 디스플레이 모드를 **`in-process`**로 고정한다. 한 메인 터미널에서 `Shift+Down`으로 팀메이트를 순회하며 상호작용.

### 결정 근거 (공식 문서 인용)
> "Split panes require tmux or iTerm2: the default in-process mode works in any terminal. **Split-pane mode isn't supported in VS Code's integrated terminal, Windows Terminal, or Ghostty.**"

- 사용자는 **Windows 11** 환경이며, VSCode 확장 또는 Windows Terminal에서 Claude를 실행.
- 위 공식 제약으로 **분할 패널 모드는 Windows에서 사실상 사용 불가** (iTerm2 없음, tmux는 WSL 설치 시에만).
- WSL+tmux는 설치 부담이 커서 제외 (ADR-0002 Superseded 맥락과 동일).
- 따라서 **in-process 모드가 Windows에서 유일한 실용적 선택**.

### 변경 사항
- `~/.claude.json` 또는 프로젝트 `.claude/settings.json`에 `"teammateMode": "in-process"`.
- 사용자는 `Shift+Down`으로 팀메이트 순회, 특정 팀메이트에 메시지 전송. `Ctrl+T`로 태스크 리스트 토글, `Enter`로 세션 진입, `Esc`로 빠져나옴.

### 타협·포기
- 원 요구 "tmux로 각 팀원 작업을 한 화면에서 동시 관찰"은 **Windows 구조적 제약**으로 tmux 경로로는 포기.
- 대체 경로: **ADR-0006의 훅 기반 로그 시스템 + Windows Terminal 분할 로그 뷰어**(`scripts/watch-team-split.ps1`)로 실시간 동시 관찰을 우회 구현.
- 향후 iTerm2/Linux 환경으로 이동하거나 WSL 도입 결정 시, 본 ADR을 Superseded 처리하고 `teammateMode: tmux`로 전환.

---

## ADR-0006 — 에이전트 활동 로그 & 실시간 모니터링 화면

- **일자**: 2026-04-24
- **상태**: Accepted
- **참여**: Orchestrator (사용자 요구 반영)
- **결정**: Claude Code **내장 훅**(`TaskCreated`, `TaskCompleted`, `TeammateIdle`, `Notification`, `PostToolUse`, `Stop`)을 사용해 각 에이전트의 활동을 `logs/team.jsonl`(구조화 원본)과 `logs/<agent>.log`(사람이 읽기 쉬운 요약) 두 곳에 자동 기록한다. 실시간 관찰은 **Windows Terminal 분할 뷰어**(`scripts/watch-team-split.ps1`)와 **단일창 통합 뷰어**(`scripts/watch-team.ps1`) 2종 제공.

### 결정 근거
- ADR-0005에 따라 `teammateMode=in-process`로 확정됨 → 팀메이트는 `Shift+Down`으로만 볼 수 있고 "한 화면에서 모든 팀원 동시 관찰"이라는 사용자 원 요구를 충족하지 못함.
- Windows Terminal의 **일반 명령용 분할 패널은 정상 동작**(Agent Teams의 tmux 제약과 별개). 따라서 각 패널에서 로그 파일을 `Get-Content -Wait`로 tail 하면 "동시 관찰" 효과 재현 가능.
- Claude Code 훅은 이벤트 시점에 shell 명령을 실행하므로, 에이전트가 명시적으로 로그를 쓰도록 프롬프트로 요구하지 않고도 자동 기록 가능.

### 구성 요소
- **훅 핸들러**: [scripts/hooks/log-event.ps1](../scripts/hooks/log-event.ps1)
  - stdin JSON 페이로드를 읽어 에이전트명/요약 추출
  - `logs/team.jsonl` (append-only, 구조화) + `logs/<agent>.log` (append-only, 사람이 읽기 쉬움)에 기록
  - **훅 실패가 팀 작업을 차단하지 않도록 항상 `exit 0`**
- **실시간 뷰어**:
  - [scripts/watch-team.ps1](../scripts/watch-team.ps1) — 단일 창 통합 스트림, 에이전트별 색상
  - [scripts/watch-team-split.ps1](../scripts/watch-team-split.ps1) — Windows Terminal 6분할, 패널 당 에이전트 1명
- **훅 설정**: [.claude/settings.json](../.claude/settings.json) — 6개 이벤트에 훅 등록
- **git 정책**: `logs/*.log`, `logs/*.jsonl` git-ignore. `logs/.gitkeep`만 추적.

### 운영 규약
- 사용자는 팀 기동 전/동시에 `powershell -File scripts\watch-team-split.ps1` 실행하여 모니터 창을 먼저 띄운다.
- 에이전트 역할 파일에는 **로그 기록을 요구하지 않는다** — 훅이 자동 처리.
- 로그는 로컬 전용 — **자격증명·시크릿 등은 훅 페이로드에 실리지 않도록 주의**. `raw` 필드에 시크릿이 담길 가능성이 있으므로 `logs/`를 git-ignore 유지.
- 프로덕션 디버깅용이 아니라 팀 관찰용. 대용량이 되면 `logs/*` 삭제 후 새로 시작 가능.

### 위험 & 완화
| 위험 | 완화 |
|---|---|
| 훅 페이로드에 시크릿 포함 가능 | `logs/` git-ignore, 팀 규약에 `logs/` 외부 공유 금지 명시 |
| 훅 오작동으로 팀 블록 | `log-event.ps1`은 항상 exit 0 |
| 로그 파일 대량 증가 | `*.log` 는 git 무시. 주기적 삭제 권장 |
| PowerShell 실행 정책 | `-ExecutionPolicy Bypass` 를 훅 명령에 내장 |
| 훅 이벤트 스키마 변경 (실험 기능) | 핸들러가 다각도 필드명 시도 + 실패 시 raw 로만 기록 |

---

## ADR-0007 — 로컬 Postgres 제공 방식: Windows 네이티브 (Amends ADR-0001)

- **일자**: 2026-04-24
- **상태**: Accepted
- **참여**: Orchestrator (사용자 결정)
- **결정**: ADR-0001의 "로컬 Postgres는 docker-compose로 기동" 부가 결정을 철회하고, **Windows 네이티브 PostgreSQL** 로 전환한다. **Docker Desktop 설치 불필요**.

### 결정 근거
- ADR-0001의 핵심("DB는 PostgreSQL", "Prisma + NextAuth 스택")은 유지. 로컬 제공 방식만 변경.
- 프로젝트 요구사항에 Postgres 외 다른 서비스(Redis/MinIO/메일서버 등) 없음 → 컨테이너 오케스트레이션 불필요.
- Docker Desktop 설치 중 `C:\ProgramData\DockerDesktop` 소유권 에러 발생 (사용자 환경에서 재현). 설치 마찰 vs 편익 비대칭.
- Docker Desktop의 부가 비용: WSL2 백엔드 ~2GB RAM 상주, Docker Desktop 상시 기동 필요, 기업 라이선스 고려.
- 네이티브 Postgres는 `winget install PostgreSQL.PostgreSQL.17` 한 줄로 끝. Windows 서비스로 자동 상주 → `pnpm dev`에서 바로 사용 가능.

### 구성
- 설치: `winget install PostgreSQL.PostgreSQL.17` (또는 EnterpriseDB 설치기)
- 기본: 포트 5432, 서비스명 `postgresql-x64-17`, 바이너리 `C:\Program Files\PostgreSQL\17\bin\`
- 초기 수퍼유저: `postgres` (설치 시 비밀번호 지정)
- 프로젝트 DB: `sol_hub` (최초 1회 `createdb`)
- 연결 문자열: `postgresql://postgres:<password>@localhost:5432/sol_hub` → `.env.local`

### 변경 사항
- `scripts/db.ps1` / `scripts/db.sh`: `docker compose up/down/logs` 명령 제거. 대신:
  - `status` — Windows 서비스 상태 확인
  - `createdb` — `sol_hub` 데이터베이스 없으면 생성
  - `migrate`, `seed`, `reset` — `pnpm prisma` 위임
  - `psql` — psql 대화형 쉘
- `docs/ARCHITECTURE.md` §5 로컬 개발 환경: Docker Desktop 단계 제거, 네이티브 Postgres 설치 단계 추가.
- `.claude/agents/backend.md` 담당 영역에서 `docker-compose.yml` 제거.
- `docker-compose.yml` 은 생성하지 않는다 (애초에 아직 없음).

### CI/운영 parity 전략
- CI: GitHub Actions의 `services.postgres` 이미지로 동일 메이저 버전(16/17) 고정 → 로컬과 parity 확보.
- 운영: 관리형 Postgres(RDS/Neon/Supabase 등) 사용 시 `DATABASE_URL` 만 교체하면 코드·마이그레이션은 그대로.

### 되돌릴 조건
- 프로젝트에 Postgres 외 서비스 2개 이상 추가되는 시점(Redis, S3-mock, mail 등) → Docker Compose 재도입을 차기 ADR 로 심사.

---

## ADR-0008 — shadcn/ui 스타일·색상 토큰

- **일자**: 2026-04-24
- **상태**: Accepted
- **참여**: Designer (결정권), Orchestrator (기록)
- **결정**: shadcn/ui 초기화 시 **Style = `new-york`**, **Base color = `slate`**, **Accent = `indigo-600`** 을 채택한다. 다크모드는 v2 대상이므로 v1에선 라이트 전용으로 적용.

### 결정 근거 (Designer)
- `new-york` 스타일은 `default` 대비 컴포넌트 테두리·그림자 처리가 더 절제되어, 썸네일이 주인공인 카드 그리드와 부합 (PRD §3.1, designer.md "집중 → 산만 금지" 원칙).
- `slate`는 순수 gray보다 옅은 청색 기미가 있어 차갑지 않으면서 집중도가 높고, shadcn 공식 예제의 콘트라스트 검증이 충분.
- `indigo-600`은 slate 중성 배경과 명도 차가 커서 CTA("프로젝트 열기")·포커스 링(2px) 가시성이 확실.

### WCAG 대비 검증 (근사치)
| 조합 | 대비비 | 기준 |
|---|---|---|
| `slate-900` 텍스트 / `slate-50` 배경 | ≈ 18:1 | AAA (7:1↑) 통과 |
| `indigo-600` 텍스트 / white 배경 | ≈ 5.9:1 | AA (4.5:1↑) 통과 |

### M1 반영
- Frontend는 `pnpm dlx shadcn@latest init` 프롬프트에서 **Style = "New York"**, **Base color = "Slate"** 선택.
- `src/app/globals.css`에 자동 생성되는 CSS 변수(`--background`, `--foreground`, `--primary` 등)가 위 토큰을 반영하므로 별도 수정 없이 사용.
- 상세 토큰 사양(`docs/DESIGN_SYSTEM.md` v0)은 M1 D1에서 Designer가 작성.

### 되돌릴 조건
- 사용성 테스트에서 대비·가독성 문제가 보고되거나, 브랜드 디렉션이 변경되는 경우 차기 ADR로 교체.

---

## ADR-0009 — Next.js 16 채택 (Amends ADR-0001)

- **일자**: 2026-04-24
- **상태**: Accepted
- **참여**: Orchestrator (사용자 결정), Backend (보고)
- **결정**: ADR-0001의 "Next.js 14 (App Router)" 표기를 **Next.js 16 (App Router)** 로 정정한다. M1 스캐폴딩 시점의 `create-next-app@latest`가 **Next.js 16.2.4**를 설치했고, `pnpm build` 녹색 확인됨. Downgrade 대신 최신 안정 버전 유지.

### 결정 근거
- ADR-0001 작성 시점(2026-04-24 오전)에 명시한 "14"는 작성자가 당시 인식한 메이저 버전이었음. 실제 2026-04-24 현재 `create-next-app@latest`는 Next.js 16을 설치.
- App Router 기본 구조(서버 컴포넌트, 라우트 그룹, middleware, Route Handler, `next/image`)는 14↔16에서 호환. 본 프로젝트 범위(카드 그리드 + 관리자 CRUD) 안에서 13→16 마이그레이션급 위험은 없음.
- Backend 보고: `pnpm build` 녹색, TypeScript 체크 통과, 정적 페이지 4개 생성 완료.
- Downgrade 비용 > 유지 편익: 스캐폴딩 재작업 + Next.js 14 템플릿 별도 조달 필요.

### 영향
- `package.json`: `next@16.2.4`.
- **Tailwind**: 함께 설치된 `tailwindcss@^4` 및 `@tailwindcss/postcss@^4` 기본 구성. 별도 `tailwind.config.*` 파일 없이 PostCSS 플러그인 + CSS `@import` 방식. **shadcn/ui new-york(ADR-0008) 호환성은 M1의 F1(Frontend)에서 선제 점검** — 비호환 발견 시 차기 ADR로 Tailwind v3 downgrade 심사.
- 공식 문서 레퍼런스는 Next.js 16.x 대상으로 통일.
- 팀메이트 역할 파일(`.claude/agents/*`)은 메이저 버전을 명시적으로 박고 있지 않아 즉시 수정 불필요.

### 알려진 변경점(14 → 16 요약)
- `fetch` 기본 캐시 정책 변화(auto no-store 방향). 필요 시 `cache: 'force-cache'` 명시.
- `dynamic = 'force-dynamic'` / `revalidate` 시맨틱 유지.
- `next/image`는 호환.
- middleware matcher 문법 유지.
- Turbopack이 dev/빌드 기본 옵션으로 편입 가능 (`pnpm build` 결과에서 Turbopack 확인됨).

### 되돌릴 조건
- shadcn/ui 또는 주요 생태계 라이브러리가 Next.js 16 + Tailwind v4 스택에서 안정 동작하지 않는 것이 M1에서 입증되면, 본 ADR을 Superseded 처리하고 Next.js 14.x + Tailwind v3로 pin.

---

## ADR-0010 — Markdown 렌더링과 Sanitize 정책

- **일자**: 2026-04-27
- **상태**: Accepted
- **참여**: Orchestrator (결정), Security (정책 검토 위임), Frontend (구현 위임)
- **결정**: Solution `description` 필드의 Markdown 렌더링은 **`react-markdown` + `rehype-sanitize`** 조합으로 처리한다. sanitize 스키마는 `rehype-sanitize`의 GitHub 기본 스키마를 베이스로 하되, **raw HTML / `<script>` / `<iframe>` / 인라인 이벤트 핸들러는 모두 제거**한다.

### 배경
- M1 공개 상세 페이지(`/solutions/[slug]`)의 description은 현재 `whitespace-pre-line`으로 평문 렌더 — 줄바꿈만 보존되고 `**bold**` 등 Markdown 구문은 그대로 노출.
- DATA_MODEL §1.1에서 `description`을 "Markdown" 본문이라고 명시했고, 시드 데이터(`prisma/seed.ts`)도 이미 `**Bold**` 같은 Markdown 표기를 포함.
- 관리자 입력 컨텐츠지만 **계정 침해·실수·향후 멤버 추가**를 대비해 sanitize는 필수 (defense in depth).

### 결정 근거
- **`react-markdown`**: React 생태계 표준, App Router 서버 컴포넌트에서 그대로 동작, remark/rehype 플러그인 체인으로 확장 가능.
- **`rehype-sanitize`**: hast(HTML AST) 단위에서 화이트리스트 기반 sanitize. `defaultSchema`(GitHub schema)는 검증된 기본값.
- 대안 검토:
  - `marked` + `DOMPurify`: 클라이언트 sanitize라 SSR에서 추가 처리 필요. 서버 환경 일치성 떨어짐.
  - `unified` 직접 구성: 유연하나 보일러플레이트 큼. M1 범위에는 과설계.
  - 자체 파서: 보안 위험 + 유지비용 — 검토에서 제외.

### 허용 노드 / 차단 노드
sanitize 스키마는 `rehype-sanitize` `defaultSchema` 기준으로 **추가 차단**:

| 카테고리 | 정책 |
|---|---|
| 텍스트·인라인 | `strong`, `em`, `code`, `del`, `br` 허용 |
| 블록 | `p`, `h1`–`h6`, `ul`, `ol`, `li`, `blockquote`, `hr`, `pre`+`code` 허용 |
| 링크 | `a` 허용. **`href`는 `http:` / `https:` / mailto: / 상대 경로만**. `javascript:` / `data:` 차단 |
| 이미지 | `img` 허용. `src`는 `https://` 또는 `/uploads/`만 |
| 표 | `table`, `thead`, `tbody`, `tr`, `th`, `td` 허용 |
| 위험 | `script`, `iframe`, `object`, `embed`, `style`, 인라인 이벤트(`onclick` 등) **차단** |
| Raw HTML | 기본적으로 escape (rehype-sanitize 기본 동작) |

> defaultSchema는 위 항목 대부분을 이미 충족. 추가 강화는 attributes 화이트리스트(특히 `a.href`, `img.src` 프로토콜)에서 진행.

### 링크·이미지 보안 강화 (defense in depth)
- 외부 링크(`<a>`)는 자동으로 `target="_blank" rel="noopener noreferrer"` 부착 — `react-markdown`의 `components.a` 커스텀으로 구현.
- 이미지(`<img>`)는 `next/image` 또는 일반 `<img>` — M1은 일반 `<img>` + 화이트리스트 prefix 검증으로 시작. `next/image` 전환은 도메인 정책 확정 후 별도 ADR.

### 구현 위치
- 컴포넌트: `src/components/MarkdownRenderer.tsx` — 서버 컴포넌트, props `{ source: string }`.
- 사용처: `src/app/solutions/[slug]/page.tsx`의 description 영역 — 기존 `whitespace-pre-line` `<div>` 교체.
- 어드민 폼(편집·생성)은 Markdown 미리보기를 **M1에선 도입하지 않음** — 입력은 textarea 그대로, 미리보기 도입은 M2 결정.

### 스타일링
- Tailwind v4 환경. `@tailwindcss/typography` 플러그인은 v4 호환 검증 부담이 있어 **M1은 미사용**.
- 대신 `MarkdownRenderer` 컨테이너에 최소 `prose-style` 클래스 직접 정의(헤딩 마진, 리스트 들여쓰기, 코드 배경색 등) — DESIGN_SYSTEM 토큰(`text-slate-*`, `bg-slate-100`) 활용.
- `@tailwindcss/typography` 도입은 M2에서 별도 평가.

### 테스트 정책
- Vitest 단위: 허용 요소 렌더(headings, lists, code, link), 위험 요소 차단(script/iframe/onclick), 링크에 `rel="noopener noreferrer"` 자동 부착, `javascript:` href 제거.
- E2E: 상세 페이지에 시드의 `**Bold**`가 `<strong>`으로 렌더되는지 회귀 확인.

### 되돌릴 조건
- `react-markdown` 또는 `rehype-sanitize`가 Next.js 16 / Tailwind v4와 비호환임이 드러나면 본 ADR을 Superseded 처리하고 대안(예: `marked` + `isomorphic-dompurify`) 재평가.
- 운영 단계에서 사용자 입력(관리자 외) 컨텐츠가 도입되면 본 정책을 보강한 별도 ADR(예: 첨부파일·외부 임베드 정책)을 작성.

---

## ADR-0011 — CSP / HSTS 정책 및 운영 헤더 분기

- **일자**: 2026-04-27
- **상태**: Accepted
- **참여**: Orchestrator (결정), Security (정책 검토 위임), Backend (구현 위임)
- **결정**: SECURITY_NOTES §10.1·§10.2의 향후 과제 항목을 닫는다.
  - **CSP**: M1에서 `Report-Only` 모드로 시작. 위반 보고를 1주 이상 모니터링 후 `enforce`로 승격.
  - **HSTS**: `NODE_ENV === "production"`이고 요청이 HTTPS일 때만 `Strict-Transport-Security` 부착. `max-age=31536000; includeSubDomains` (preload는 도메인 확정 후 별도 ADR).
  - 두 헤더 모두 `next.config.ts`의 `headers()` 함수 안에서 환경 분기로 추가 — 기존 5종 헤더는 그대로 유지.

### CSP 정책 (Report-Only 시작)

다음을 베이스라인으로 채택. 추후 위반 보고가 누적되면 enforce로 승격하면서 화이트리스트 보강.

```
default-src 'self';
img-src 'self' data: blob: https:;
script-src 'self' 'unsafe-inline';
style-src 'self' 'unsafe-inline';
font-src 'self' data:;
connect-src 'self';
frame-ancestors 'none';
base-uri 'self';
form-action 'self';
object-src 'none';
```

- **`'unsafe-inline'` (script/style)**: M1 단계에서 Next.js가 hydration용 인라인 스크립트와 shadcn 인라인 스타일을 사용하므로 잠정 허용. M2에서 nonce 방식 도입을 별도 ADR로 평가. → **ADR-0016으로 클로즈** (script-src nonce 전환 완료; style-src unsafe-inline은 ADR-0016 §한계로 유지).
- **`img-src ... https:`**: 외부 썸네일을 허용해야 하기 때문에 https 전체 허용. 도메인 화이트리스트로 좁히는 것은 도메인 정책 ADR과 동시 처리.
- **`frame-ancestors 'none'`**: `X-Frame-Options: DENY`와 동일 효과 — Clickjacking 차단.
- **`object-src 'none'`**: 플러그인 콘텐츠 완전 차단.

### 환경 분기

| 환경 | CSP | HSTS |
|---|---|---|
| dev (`NODE_ENV !== "production"`) | **부착 안 함** (Next.js HMR과 충돌) | 부착 안 함 |
| prod (`NODE_ENV === "production"`) | `Content-Security-Policy-Report-Only`로 부착 | 부착 (HTTPS 가정) |

- 프로덕션은 보통 HTTPS 종단점(Vercel·Cloud Run 등) 뒤에서 동작하므로 HSTS 부착이 안전. 만약 HTTPS 미보장 환경에 배포할 경우 본 ADR을 부분 비활성하는 환경변수(`SOLHUB_HSTS=0`)로 회피 가능 — 단 가능한 한 HTTPS 종단점 사용 권고.

### 위반 보고 (선택)

`Content-Security-Policy-Report-Only`의 `report-uri` 또는 `report-to`는 M1에서 미설정. 위반 발견은 브라우저 개발자 도구 콘솔로 수동 모니터링. 외부 리포트 엔드포인트 도입은 M3+에서 별도 ADR.

### 구현 위치

- `next.config.ts`의 `headers()` 함수 안에서 `process.env.NODE_ENV`로 분기 — dev/prod 헤더 배열을 다르게 구성.
- 기존 5종 헤더(X-Frame-Options 등)는 항상 부착.

### 테스트 정책

- Vitest: `next.config.ts`는 정적 import 어렵고 직접 단위 테스트 부적합 — **테스트 안 작성**. 검증은 빌드 통과 + 수동 헤더 확인으로 갈음.
- E2E 또는 dev curl 검증: 개발 모드에선 CSP 헤더가 없고, prod 빌드(`NODE_ENV=production pnpm build && pnpm start`) 시 부착되는지 1회 수동 확인 후 ADR 클로즈.

### 되돌릴 조건

- CSP가 정상 페이지 동작을 깨뜨리면(hydration 실패, shadcn 스타일 깨짐 등) 본 ADR을 부분 Superseded 처리하고 enforce 승격 시점을 늦추거나 화이트리스트를 보강.
- preload 등록은 도메인 확정 후 별도 ADR.

---

## ADR-0012 — 의존성 자동 업데이트: Dependabot

- **일자**: 2026-04-27
- **상태**: Accepted
- **참여**: Orchestrator (결정), Security (정책 검토 위임), Backend (구현 위임)
- **결정**: SECURITY_NOTES §10.5의 향후 과제를 닫는다. **GitHub Dependabot**을 활성화해 보안 취약점·메이저 외 업데이트를 자동 PR로 발행한다. 대안인 Renovate는 설정 부담이 더 크고 공급사 다양성이 우선순위가 아니므로 채택하지 않는다.

### 결정 근거
- GitHub Actions CI(ADR 미작성, `.github/workflows/ci.yml`로 운영 중)와 동일한 GitHub 생태계 — 별도 가입·키 발급 불필요.
- `pnpm` 지원이 안정적(GitHub 공식 도큐먼트 기준).
- 설정 파일(`.github/dependabot.yml`) 한 개로 시작 가능. 이후 Renovate 전환은 비용 < 편익이 명확해질 때 별도 ADR로 평가.

### 정책

#### 업데이트 대상 ecosystem

| ecosystem | 디렉터리 | 빈도 | 그룹화 |
|---|---|---|---|
| `npm` (pnpm 호환) | `/` | weekly (월요일 09:00 KST) | dev/prod 분리 |
| `github-actions` | `/` | weekly | 단일 그룹 |

#### 메이저 업데이트 정책
- **메이저는 ignore** — 의도하지 않은 호환성 깨짐을 방지. 명시적 수동 검토 후 별도 PR로 진행.
- 마이너·패치만 자동 PR. SECURITY_NOTES §6.2 SLA(High 24h, Critical 24h, Moderate 다음 스프린트)에 따라 Dependabot security alerts(별도 채널)로 critical 보안 패치는 우선 처리.

#### 그룹화
주간에 같은 ecosystem에서 여러 패치가 발견되면 **단일 PR로 묶음** — 리뷰 부담 감소.
- `dev-deps` 그룹: `devDependencies` 전체.
- `prod-deps` 그룹: `dependencies` 전체.
- 두 그룹은 분리 — dev 변경이 prod 변경과 섞이지 않도록.

#### Reviewer / Labeler
- Reviewer: 미지정(M1 단계는 사용자 1인 운영). M2에서 Owner/CODEOWNERS 도입.
- Labels: `dependencies`, `automated`. PR 제목 prefix는 Dependabot 기본값(`build(deps): ...`).

### 보안 알림 (Security Alerts)
- Dependabot security alerts는 GitHub UI에서 별도 활성화 필요(`Settings → Security → Dependabot alerts`). 본 ADR은 활성화를 권고만 하고 설정 파일에는 영향 없음.
- High/Critical alert는 SECURITY_NOTES §6.2 SLA에 따라 처리.

### CI 상호작용
- Dependabot PR도 본 프로젝트의 `.github/workflows/ci.yml`을 트리거 — 머지 전 자동 회귀 방어 보장.
- 의존성 업그레이드 후 `pnpm audit:high`가 깨지면 머지 차단.

### 되돌릴 조건
- 의존성 PR 노이즈가 일주일에 5건 이상 누적되어 작업 흐름을 방해하면 빈도를 monthly로 하향하거나 Renovate(더 정교한 schedule/auto-merge)로 전환.
- 모노레포(`pnpm-workspace.yaml`)가 도입되어 디렉터리별 정책이 필요해지면 본 ADR을 보강.

---

## ADR-0013 — 다크 모드 채택

- **일자**: 2026-04-24
- **상태**: Accepted
- **참여**: Designer (정의), Orchestrator (승인·기록)
- **결정**: shadcn dark schema 기반 3-state 토글(system / light / dark)을 도입한다. `<html class="dark">` 토글 방식을 채택하며, accent(`--accent`)·포커스 링(`--ring`)은 라이트와 동일하게 `indigo-600`을 유지한다.

### 상세 결정

- **토큰 전략**: semantic 토큰(`bg-card`, `text-foreground`, `text-muted-foreground` 등) 우선 사용 — `dark:` 변형 없이 자동 처리. 하드코딩 slate 토큰 사용 시 `dark:` 변형 의무 추가.
- **CSS 변수**: `globals.css`에 `.dark { ... }` 블록 신설. Dark HSL 값은 `docs/DESIGN_SYSTEM.md §1.2`의 Dark HSL 컬럼 기준. shadcn init 자동 생성 파일에는 다크 블록이 없으므로 X1 슬라이스에서 frontend가 신설.
- **Accent·Ring 브랜드 일관성**: `--accent`/`--ring`은 라이트·다크 양 모드에서 `239 84% 67%`(indigo-600) 동일 유지. 다크 배경(`slate-800/900`)에서도 대비비 ≈5.9:1(AA 통과) 확인.
- **진입 UX**: 헤더 우측 아이콘 버튼(lucide-react `<Sun>`/`<Moon>`/`<Monitor>`). 클릭 시 `system → light → dark → system` 순환. `aria-label="테마 변경 (현재: {모드})"` 적용.
- **상태 저장**: localStorage 키 `sol-hub-theme`, 값 `"system" | "light" | "dark"`, 기본값 `"system"`.
- **FOUC 방지**: `layout.tsx`에 인라인 스크립트 삽입 — 브라우저 파싱 즉시 실행하여 초기 렌더 전 `dark` 클래스 부착. 패턴은 `docs/DESIGN_SYSTEM.md §1.3` 참조.

### 결정 근거

- 야간 사용 시 시각 피로 감소 — 사용자 요청.
- shadcn CSS 변수 기반 구조상 `.dark` 클래스 토글만으로 전체 UI가 자동 전환되므로 구현 부담 최소화.
- system preference 추적으로 OS 다크 모드 설정 사용자에게 별도 조작 불필요.
- indigo-600 accent를 양 모드에서 동일하게 유지하면 브랜드 인식 일관성 및 대비 검증 단순화 효과.

### 영향

- **globals.css**: `:root` 블록 유지, `.dark { ... }` 블록 신설 (frontend 담당).
- **layout.tsx**: FOUC 방지 인라인 스크립트 + `<html>` 클래스 제어 로직 추가 (frontend 담당).
- **Header 컴포넌트**: 테마 토글 버튼 추가 (frontend 담당).
- **SolutionCard 등 컴포넌트**: semantic 토큰 우선, 하드코딩 토큰 사용 시 `dark:` 변형 추가 (frontend 담당).
- **DESIGN_SYSTEM.md**: v1으로 갱신 — 다크 컬럼, 대비 검증, §1.3 진입 패턴, §6.4 다크 변형, A11y 항목 13·14 추가.

### 되돌릴 조건

- 다크 모드에서 특정 컴포넌트의 가독성 회귀가 보고되면, 해당 컴포넌트의 다크 스타일만 라이트 고정으로 예외 처리. 전면적 가독성 문제 시 본 ADR을 부분 Superseded 처리 후 라이트 전용으로 복귀.

---

## ADR-0014 — SVG 자산 처리 정책 (`dangerouslyAllowSVG`)

- **일자**: 2026-04-29
- **상태**: Accepted
- **참여**: Orchestrator (결정), Security (정책 검토 위임)
- **결정**: `next.config.ts`의 `images.dangerouslyAllowSVG: true`를 **자체 작성 정적 자산(`public/seed/*.svg`)에 한해** 명시 허용한다. 사용자 업로드 SVG는 SECURITY_NOTES §5에 따라 **계속 차단**한다. 두 경로의 분리를 본 ADR로 명문화.

### 배경
- 시드 자산 6건 중 5건이 자체 작성 SVG 일러스트(`public/seed/*.svg`) — Next.js의 `next/image`가 이를 처리하려면 `dangerouslyAllowSVG: true` 필요.
- 한편 `/api/uploads`는 SVG MIME(`image/svg+xml`)을 화이트리스트에서 제외 — 사용자가 업로드한 SVG는 DB의 thumbnailUrl·Markdown 본문 어디에도 도달할 수 없음.
- "위험" 접두는 임의 사용자 SVG가 인라인 스크립트·외부 fetch로 XSS 매개체가 될 수 있어 Next.js가 경고하는 것 — 우리 경로는 신뢰 자산만이므로 수용 가능한 트레이드오프.

### 정책

| 경로 | 정책 |
|---|---|
| `public/seed/*.svg` | 허용. 자체 작성, git 이력으로 변경 추적 |
| `public/uploads/<uuid>.<ext>` | **SVG 차단** (SECURITY_NOTES §5.1 화이트리스트 png/jpg/webp만) |
| Markdown 본문 `<img>` | `https://` 또는 `/uploads/`만 (ADR-0010) — `/seed/`도 동일 정책 적용. SVG MIME은 사이트 정책상 도달 불가 |
| 외부 도메인 SVG | 별도 ADR 후 명시적 화이트리스트 |

### 보강 헤더

`next.config.ts`에 SVG 전용 CSP를 명시(이미 적용 중):

```ts
images: {
  dangerouslyAllowSVG: true,
  contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
}
```

- `script-src 'none'` — SVG 안의 `<script>` 실행 차단(브라우저 레벨)
- `sandbox` — 외부 fetch / 폼 제출 차단

### 운영 시 점검

- PR에서 `public/seed/*.svg` 변경이 있으면 **인라인 `<script>` / `on*=` / `xlink:href="javascript:"` 부재** 점검(코드 리뷰 체크리스트로). 자동화는 M3+에서 lint 룰로 검토.
- 시드 SVG는 git 이력으로 출처가 추적되므로 임의 주입 위험 ≈ 0.

### 되돌릴 조건

- 시드 자산이 PNG/WebP로 전환되어 SVG 경로가 사라지면 본 플래그 제거 후 `dangerouslyAllowSVG: false`로 복귀.
- 사용자 업로드 SVG 허용이 요구사항에 추가되면 본 ADR을 Superseded 처리하고 sanitize 파이프라인(예: `svgo` strict + `dompurify` SVG 모드) 도입을 별도 ADR로 평가.

---

## ADR-0016 — CSP nonce 채택 (script-src `'unsafe-inline'` 제거)

- **일자**: 2026-04-24
- **상태**: Accepted
- **참여**: Orchestrator (지시), Backend (구현), Security (공동 소유 — proxy.ts / middleware)
- **결정**: ADR-0011 §`'unsafe-inline'` 평가 항목을 클로즈한다. `script-src`의 `'unsafe-inline'`을 **요청별 nonce** 방식으로 교체하여 XSS 시 외부 스크립트 주입을 차단한다.

### 주요 변경

| 파일 | 변경 내용 |
|---|---|
| `src/proxy.ts` | `crypto.randomUUID()` 기반 32자 hex nonce 생성 → `x-nonce` 요청 헤더 전달 → 응답에 `Content-Security-Policy-Report-Only` 동적 부착 |
| `next.config.ts` | `productionOnlyHeaders`에서 `Content-Security-Policy-Report-Only` 제거 (HSTS는 유지). CSP 책임이 proxy로 이동 |
| `src/app/layout.tsx` | `headers()`로 `x-nonce` 읽어 FOUC 방지 인라인 `<script nonce={nonce}>` 에 부착 |
| `shared/decisions.md` | ADR-0011 해당 항목에 "ADR-0016으로 클로즈" 인라인 메모 추가 |

### CSP 정책 (nonce 적용 후)

```
default-src 'self';
script-src 'self' 'nonce-<32자 hex>';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https:;
font-src 'self' data:;
connect-src 'self';
frame-ancestors 'none';
base-uri 'self';
form-action 'self';
object-src 'none';
```

### 한계 (수용)

- **`style-src 'unsafe-inline'` 유지**: shadcn(Radix UI) 및 Tailwind v4의 인라인 스타일 빌드물이 많아 nonce 적용이 어려움. M3+ 이후 별도 ADR로 재평가.
- Next.js 내장 hydration 스트리밍 스크립트는 nonce를 자동 전파하지 않을 수 있음. 위반은 Report-Only 모드에서 콘솔로 관찰하고 enforce 승격 시 보강.

### 환경 분기

- **dev**: CSP 헤더 미부착 (HMR 충돌 회피 — ADR-0011 정책 유지).
- **prod**: `Content-Security-Policy-Report-Only` 동적 부착 (enforce 승격 전까지 Report-Only 유지).

### 되돌릴 조건

- nonce 헤더 전달이 Next.js 버전 업그레이드에서 깨지면 본 ADR을 Superseded 처리하고 `'strict-dynamic'` + hash 기반 정책으로 대체 평가.
- enforce 승격 후 실 위반(hydration 스크립트 차단 등) 발생 시 nonce 적용 범위를 재조정.

---

## ADR-0015 — 이미지 저장소 추상화 및 S3/R2 전환 계획

- **일자**: 2026-04-29
- **상태**: Accepted (인터페이스 정의) / 구현은 운영 PaaS 결정 시점에 진행
- **참여**: Orchestrator (결정), Backend (구현 위임), Security (정책 검토 위임)
- **결정**: `public/uploads/`에 직접 저장하는 현재 방식을 **`ImageStorage` 추상화**로 격리하고, 운영 PaaS 결정 시점에 S3/R2 어댑터로 무중단 전환할 수 있도록 설계만 미리 합의한다. 본 ADR 수락 시점에는 `LocalDiskStorage` 어댑터만 구현(현행 동작 유지), `S3Storage` / `R2Storage`는 운영 결정 후 추가.

### 배경
- 현재 `/api/uploads`는 `public/uploads/<uuid>.<ext>`에 직접 `writeFile`. PaaS(Vercel·Cloud Run) 서버리스 환경에서는 영속 디스크가 없어 동작 불가.
- 멀티 인스턴스 / 다중 리전에서도 단일 디스크 가정은 깨짐.
- 외부 사이트 자산(NSPACE 썸네일 — ADR-0014 컨텍스트의 `public/seed/nspace.jpg`)도 향후 자체 호스팅으로 옮길 때 동일한 추상화가 필요.

### 인터페이스 (선언만, 구현은 추후)

```ts
// src/lib/storage/types.ts (신규 예정)
export type StoredImage = {
  /** 절대 또는 상대 URL — next/image의 src에 그대로 사용 가능 */
  url: string;
  /** 객체 키(저장소 내부 경로). 삭제·만료에 사용 */
  key: string;
  mime: string;
  size: number;
};

export interface ImageStorage {
  put(input: { buffer: Buffer; mime: string; ext: string }): Promise<StoredImage>;
  delete(key: string): Promise<void>;
}
```

### 어댑터

| 어댑터 | 환경 | 키 형식 | URL 형식 |
|---|---|---|---|
| `LocalDiskStorage` | 로컬 dev / VM 운영 | `<uuid>.<ext>` | `/uploads/<uuid>.<ext>` (`public/` 정적 서빙) |
| `S3Storage` (M2 이연) | AWS / MinIO | `uploads/<uuid>.<ext>` | 서명 URL(공개 자산은 CloudFront/공개 버킷) |
| `R2Storage` (M2 이연) | Cloudflare | 동일 | R2 공개 URL 또는 Workers 라우트 |

선택은 `STORAGE_DRIVER` 환경 변수(`local` / `s3` / `r2`)와 어댑터별 추가 환경 변수로 결정.

### 호출부 변경 (구현 시)

- `src/app/api/uploads/route.ts`: 직접 `writeFile` 대신 `storage.put({ buffer, mime, ext })` 호출.
- `src/lib/uploadCleanup.ts`: 정규식·jail check를 유지하되 실제 삭제는 `storage.delete(key)`. 키 추출 함수는 어댑터별 매핑.
- 기존 `/uploads/<uuid>.<ext>` 정규식과 `thumbnailUrl` validator는 그대로 유지(URL 형식 호환).

### 보안 요구사항 (S3/R2 어댑터 도입 시)

- **버킷 권한**: write는 백엔드 자격증명만(IAM 정책 최소 권한 — `s3:PutObject` / `s3:DeleteObject` only). public read는 별도 prefix.
- **서명 URL 만료**: 비공개 자산은 5~15분, 공개 자산은 직접 URL.
- **MIME / 크기 / magic bytes 검증**: 어댑터로 책임 이동 금지 — 호출부(`/api/uploads`)에서 계속 수행. 어댑터는 신뢰된 입력만 받는 단순 저장소.
- **공급망**: AWS SDK / Cloudflare SDK는 추가 시점에 SECURITY_NOTES §6.1 절차(audit + 리뷰)로 도입.

### 마이그레이션 절차 (계획)

1. 본 ADR Accepted (인터페이스만 합의 — **현 단계**).
2. 운영 PaaS 결정 ([docs/DEPLOY.md](../docs/DEPLOY.md) §3.3).
3. 어댑터 구현 + `STORAGE_DRIVER` 환경 변수 도입. 기존 데이터(`public/uploads/`)는 일회성 마이그레이션 스크립트로 새 저장소에 업로드.
4. `Solution.thumbnailUrl` DB 데이터 일괄 갱신(URL 변경). slug alias 패턴과 유사한 backfill.
5. 추상화 도입 후 회귀 테스트(기존 업로드 단위/E2E)로 검증.

### 되돌릴 조건

- 운영이 단일 VM(자체 디스크) 영구 유지로 결정되면 추상화 도입 자체를 보류하고 `LocalDiskStorage`만 사용. ADR을 Status: Deferred로 표기.
- AWS SDK 도입 비용이 부담스러우면 R2 단독 또는 자체 MinIO 인스턴스로 시작.

---

## ADR-0017 — Rate Limit 어댑터: Upstash Redis 도입 (M2-9)

- **일자**: 2026-04-24
- **상태**: Accepted
- **참여**: Backend (구현), Security (정책 공동 소유)
- **결정**: `src/lib/rateLimit.ts`의 인메모리 슬라이딩 윈도우를 **환경변수 토글** 방식으로 Upstash Redis 어댑터와 공존시킨다. `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` 두 변수가 모두 설정될 때만 Upstash 어댑터가 활성화된다. 미설정(또는 한 변수만 설정) 시 기존 인메모리 슬라이딩 윈도우로 안전 폴백.

### 주요 변경

| 항목 | 내용 |
|---|---|
| `checkRateLimit` 시그니처 | **동기 → 비동기** (`Promise<RateLimitResult>`) — Breaking change |
| 호출부 | `src/proxy.ts` 4곳, `src/lib/auth.ts` 2곳 모두 `await` 추가 |
| Upstash 어댑터 | `@upstash/ratelimit` `slidingWindow`, prefix `sol-hub:rl`, (limit, windowMs) 별 인스턴스 캐시 |
| 인메모리 fallback | 기존 `MAX_BUCKETS=10_000` 가드 포함, 동작 동일 |
| 신규 의존성 | `@upstash/ratelimit`, `@upstash/redis` (production dependencies) |

### 결정 근거

- SECURITY_NOTES §3.1 "M3+에서 Upstash로 교체" 항목을 M2-9에서 선제 완료.
- 멀티 인스턴스(서버리스 함수, 복수 Pod) 환경에서 인메모리 카운터는 인스턴스별 독립 상태라 실효 rate limit이 `limit × 인스턴스 수`로 희석됨. Upstash Redis 공유 카운터로 이를 해소.
- 환경변수 토글로 단일 인스턴스 운영은 추가 비용 없이 기존 인메모리 사용 가능.

### 환경변수 분기 정책

| 상태 | 드라이버 |
|---|---|
| 두 변수 모두 설정 | Upstash Redis slidingWindow |
| 한 변수만 설정 또는 미설정 | 인메모리 slidingWindow (기존 동작) |

### 되돌릴 조건

- Upstash 가용성 문제(다운타임, 응답 지연)가 발생하면 두 환경변수를 제거하거나 비워두면 자동으로 인메모리 fallback으로 전환 — 코드 변경 불필요.
- `@upstash/ratelimit` / `@upstash/redis` API가 Next.js 메이저 업그레이드에서 비호환됨이 확인되면 본 ADR을 Superseded 처리하고 대안(예: `ioredis` + 자체 Lua 스크립트) 재평가.

---

## ADR-0018 — Markdown 본문 YouTube 임베드 및 영상 파일 첨부 (Amends ADR-0010·0015·0016)

- **일자**: 2026-06-08
- **상태**: Accepted
- **참여**: Frontend (구현), Security (정책 공동 소유)
- **결정**: 솔루션 상세 설명 Markdown 본문에서 **YouTube 임베드**와 **영상 파일(mp4/webm) 첨부**를 지원한다. 단, **rehype-sanitize 스키마는 변경하지 않는다**(ADR-0010 유지). 마크다운에는 sanitize가 허용하는 `![](url)` 토큰만 저장하고, 렌더 시점에 React 컴포넌트 오버라이드(`components.img`)에서 URL을 재검증해 YouTube → `<iframe>`, 영상 확장자 → `<video>`로 변환한다.

### 결정 근거

- 컴포넌트 오버라이드가 만드는 React 요소는 rehype-sanitize 트리를 거치지 않으므로, `iframe`/`video`를 sanitize 화이트리스트에 추가할 필요가 없다 → ADR-0010의 "iframe/object/embed 차단" 정책을 그대로 유지(원시 `<iframe>` HTML은 여전히 제거됨).
- iframe `src`는 사용자 입력을 그대로 쓰지 않고, 추출한 11자 video id로 `https://www.youtube-nocookie.com/embed/<id>`를 **직접 구성** → 임의 src 주입 불가.
- `<video>`/iframe은 phrasing content라 `<p>` 내부 무효 중첩이 없도록 래퍼는 `<span class="block">` 사용(hydration 오류 방지).

### 주요 변경

| 항목 | 내용 |
|---|---|
| 감지/정규화 헬퍼 | `src/lib/markdownMedia.ts` — `getYouTubeId`, `youTubeEmbedUrl`(nocookie), `isVideoUrl` 등 순수 함수 |
| 렌더 컴포넌트 | `src/components/MediaEmbed.tsx` — `YouTubeEmbed`/`VideoEmbed` (서버·클라이언트 공용) |
| 렌더러 | `MarkdownRenderer`·`MarkdownLivePreview`의 `img` 오버라이드에서 YouTube/영상 분기 |
| 업로드 API | `video/mp4`·`video/webm` 허용, magic bytes 검증 유지. 크기 상한 **이미지 2MB / 영상 20MB**(MIME 확정 후 종류별 검사) |
| 저장소 | `LocalDiskStorage` 삭제 key 정규식에 `mp4\|webm` 추가 (ADR-0015) |
| CSP | `src/proxy.ts`에 `frame-src https://www.youtube-nocookie.com` + `media-src 'self'` 추가 (ADR-0016) |
| 에디터 | `MarkdownEditor` 툴바에 "영상 삽입"·"YouTube" 버튼, 드래그/붙여넣기 영상 허용 |

### 한계 / 되돌릴 조건

- 본문 인라인 미디어(이미지·영상)는 기존과 동일하게 orphan cleanup 대상이 아니다(썸네일/asset만 `deleteUploadFile` 적용). 영상 누적 시 디스크 부담 → ADR-0015의 S3/R2 전환을 앞당길 수 있다.
- 20MB 영상은 서버에서 메모리로 읽어 magic bytes 검증한다(rate limit 20회/시간). 부하가 문제되면 스트리밍 업로드/스토리지 직접 업로드로 재설계(별도 ADR).
- 추가 임베드 제공자(Vimeo 등)나 자막/포스터가 필요하면 본 ADR을 확장한다.

---

## ADR-0019 — 코드 강조: shiki → react-syntax-highlighter 전환 (Supersedes M2-6 shiki 결정)

- **일자**: 2026-06-08
- **상태**: Accepted
- **참여**: Frontend (구현), Security (sanitize 정책 공동 소유)
- **결정**: Markdown 코드 블록 구문 강조를 **shiki + rehype-pretty-code(rehype 파이프라인, async)**에서 **react-syntax-highlighter(Prism, sync) 기반 공용 `CodeBlock` 컴포넌트**로 전환한다. 코드 블록은 macOS 창 헤더(언어 라벨 + 신호등) + **OneDark(항상 다크)** + 줄번호로 렌더한다(markdown.develop-on.co.kr 스타일 참고).

### 결정 근거

- 기존: 공개 페이지(`MarkdownRenderer`, RSC)만 shiki 강조가 적용되고, 어드민 라이브 미리보기(`MarkdownLivePreview`, client)는 shiki가 async라 **강조 없이 plain**으로 렌더 → 미리보기가 실제 출력과 불일치.
- react-syntax-highlighter는 **동기**라 서버·클라이언트 양쪽에서 동일하게 렌더 가능 → **미리보기 == 공개 페이지**.
- 강조를 **sanitize 이후 React 컴포넌트**에서 수행(`code`/`pre` 오버라이드 → `CodeBlock`). 파이프라인은 코드 텍스트 + `language-*` 클래스만 보존 → **rehype-sanitize 스키마에서 shiki용 `span[style]`·`data-*` 허용을 제거**(보안 강화, ADR-0010 차단 정책 유지: 원시 `<iframe>`/`<style>` 등 여전히 차단).

### 주요 변경

| 항목 | 내용 |
|---|---|
| 신규 컴포넌트 | `src/components/CodeBlock.tsx` — PrismLight + oneDark + 줄번호 + 창 헤더(언어 큐레이션 등록) |
| 렌더러 | `MarkdownRenderer`·`MarkdownLivePreview`에 `code`/`pre` 오버라이드 추가(블록 코드 → `CodeBlock`, 인라인 코드 → 기본 `<code>`) |
| sanitize | shiki용 `span[style]`/`code`·`pre` `data-*`/`figure` 허용 제거, `code[className]`만 유지 |
| globals.css | shiki dual-theme CSS 변수 블록 제거, 인라인 코드 chip 스타일만 유지 |
| 의존성 | `shiki`·`rehype-pretty-code` **제거**, `react-syntax-highlighter`(+types) 추가 |

### 한계 / 되돌릴 조건

- `CodeBlock`은 `PrismLight`에 **큐레이션된 언어만 등록** — 미등록 언어는 plain 텍스트(에러 없음). 필요 언어는 등록 목록에 추가.
- 코드 블록은 **항상 다크(OneDark)** — 라이트 페이지에서도 다크 "코드 창"으로 표시(의도된 디자인).
- 어드민 미리보기 클라이언트 번들에 Prism이 포함된다(공개 페이지는 RSC라 서버 렌더 → 클라 번들 영향 없음). 번들이 문제되면 등록 언어를 더 줄이거나 lazy 로딩 재검토.

---

## ADR-0020 — 솔루션 댓글·별점 (관리자 작성 UGC)

- **일자**: 2026-06-08
- **상태**: Accepted
- **참여**: Frontend (구현), Security (인증·권한 공동 소유)
- **결정**: 각 솔루션에 **별점(1~5, 노란 별 hover 위젯)**과 **plain text 댓글**을 추가한다. 작성은 **관리자(로그인 세션)만** 가능하고, 공개 방문자는 평균 별점과 댓글을 **읽기 전용**으로 본다. 노출은 즉시이며 관리자가 삭제할 수 있다.

### 결정 근거

- sol-hub는 **관리자 전용 인증**이고 공개 사용자 로그인·신원 시스템이 없다([src/lib/auth.ts](src/lib/auth.ts)). 익명 공개 작성은 신원·CAPTCHA·스팸 방어를 새로 도입해야 하므로 범위가 커진다. 작성 주체를 관리자로 한정해 기존 `auth()` + `hasRole`([src/lib/authGuard.ts](src/lib/authGuard.ts)) + 미들웨어 보호를 그대로 재사용한다.
- 별점과 댓글은 **분리**(별점 1클릭 / 댓글 별도)하여 집계·작성 흐름을 단순화. 별점은 `@@unique([solutionId, adminUserId])`로 **관리자 1인 1평점**.
- 댓글 본문은 **plain text**(`whitespace-pre-wrap` 렌더)로 XSS 표면 최소화 — MarkdownRenderer 미사용.

### 주요 변경

| 항목 | 내용 |
|---|---|
| 데이터 모델 | `SolutionRating`(adminUser Cascade, `@@unique`), `SolutionComment`(adminUser SetNull). 마이그레이션 `add_comment_rating` |
| API (모두 `/api/solutions/[slug]/` 하위) | `GET/POST/DELETE …/ratings`, `GET/POST …/comments`, `DELETE …/comments/[commentId]` |
| 인증 | 신규 미들웨어 변경 **없음** — `/api/solutions/*`의 GET=공개, POST/DELETE=관리자 JWT+rate limit를 그대로 활용. 핸들러에서 `auth()`+`hasRole` 이중 검증 |
| 권한 | 작성: SUPERADMIN/ADMIN/EDITOR. 댓글 삭제: ADMIN/SUPERADMIN 전체 + 작성자 본인 |
| 컴포넌트 | `StarRating`(hover/키보드/읽기전용), `SolutionRatingPanel`, `CommentSection` (client) |
| UI | 상세 페이지 상단 컴팩트 평균 + 하단 "평가"·"댓글" 섹션, 카드 평균 별점(`SolutionCard`) |
| validator | `comment.ts`(content ≤1000), `rating.ts`(score 1~5) |

### 후속 보강 (Amendments)

- **댓글 페이징**: 상세 화면 한 번에 `COMMENTS_PAGE_SIZE`(=10, `src/lib/comments.ts`)건 표시 + "더 보기"(최상위 댓글 기준). 카드/상단에 댓글 수 표시.
- **댓글 삭제 확인**: `window.confirm` → shadcn `Dialog` 기반 스타일 확인 모달.
- **1단계 답글(대댓글)**: `SolutionComment.parentId` 자기참조(onDelete Cascade) 추가(migration `add_comment_replies`). `POST …/comments`가 `parentId` 수용(부모는 동일 솔루션의 최상위 댓글만 — 답글에 답글 금지). `GET …/comments`는 최상위 댓글만 페이지네이션하고 각 댓글에 `replies`(오래된순) 중첩 반환. 작성/삭제 권한은 댓글과 동일. 섹션 제목의 "댓글 (N)"은 답글 포함 전체 수, 페이징은 최상위 수 기준.

### 한계 / 되돌릴 조건

- 작성자가 관리자라 "평점"은 사실상 내부 평가다. 추후 공개 사용자 참여가 필요하면 OAuth/게스트 신원 + 스팸 방어를 별도 ADR로 도입하고 본 ADR을 확장/대체한다.
- 별점 위젯은 정수 1~5(반별 없음). 평균은 소수 1자리로 표시.
- 답글은 **1단계만**(답글의 답글 불가). 깊은 트리가 필요하면 별도 ADR로 재설계.

---

## ADR-0021 — 솔루션 첨부파일 (임의 파일 업로드·다운로드)

- **일자**: 2026-06-08
- **상태**: Accepted
- **참여**: Backend/Frontend (구현), Security (업로드 정책 공동 소유)
- **결정**: 솔루션에 **다운로드 가능한 첨부파일**(PDF, Office docx/xlsx/pptx, ZIP, 이미지)을 등록·표시한다. 업로드는 **관리자 편집 화면에서만**(스크린샷과 동일, 업로드에 solution id 필요), 표시·다운로드는 **v2 상세 페이지**에서 제공한다.

### 보안 정책 (SECURITY_NOTES §5 준수)

- **화이트리스트 + magic bytes**: 허용 MIME = `application/pdf`, OOXML(docx/xlsx/pptx), `application/zip`, `image/png|jpeg|webp`. `file-type`로 magic bytes 검증(확장자 스푸핑 차단). office가 zip으로 감지돼도 허용(zip이 허용 집합 — 다운로드명은 DB 원본명 사용).
- **크기 50MB**, UUID 파일명, jail check, rate limit(20/시간, 핸들러 내), 감사 로그. 실행 확장자 절대 차단(화이트리스트 방식).

### 주요 변경

| 항목 | 내용 |
|---|---|
| 모델 | `SolutionAttachment`(url, key, filename, mime, size, sortOrder; onDelete Cascade). 마이그레이션 `add_solution_attachments` |
| 원시 업로드 | `POST /api/attachments` — `/api/uploads` 패턴 복제(미들웨어 제외, 핸들러 내 auth+rate limit), `{url,key,mime,size}` 반환 |
| DB CRUD | `GET/POST /api/solutions/[slug]/attachments`, `PATCH(sortOrder)/DELETE …/[attachmentId]` — assets 패턴 미러링 |
| 다운로드 | `GET …/[attachmentId]/download` — `storage.read(key)` → `Content-Disposition: attachment; filename*=UTF-8''<원본명>`. 공개 솔루션은 누구나, 비공개는 관리자만 |
| 저장소 | `ImageStorage.read(key)` 추가, `KEY_REGEX`·`uploadCleanup` 정규식에 `pdf\|zip\|docx\|xlsx\|pptx` 추가 |
| 공유 상수 | `src/lib/attachments.ts`(MIME/EXT/ACCEPT/MAX), validator `solutionAttachment.ts` |
| 관리자 UI | `AttachmentManagerV2`(파일 아이콘+원본명+크기+정렬+삭제), 편집 페이지(v1·v2)에 `AssetManagerV2`와 나란히 주입 |
| v2 상세 | 사이드바 "첨부파일" 카드(아이콘+원본명+크기+다운로드) |

### 한계 / 되돌릴 조건

- 원본 파일명은 보존하되 저장은 UUID. 삭제 시 `deleteUploadFile`로 파일 정리.
- 로컬 디스크 저장 — 대용량 누적 시 ADR-0015의 S3/R2 전환 권장. Turbopack NFT 경고(로컬 fs 추적)는 비치명적이며 S3 전환 시 해소.
- TXT/CSV는 고유 magic bytes 부재로 제외. 필요 시 별도 완화 정책으로 확장.
