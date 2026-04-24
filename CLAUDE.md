# CLAUDE.md

이 파일은 Claude Code가 본 저장소에서 작업할 때 참고하는 **최상위 지침서**입니다.
**팀메이트(`.claude/agents/*`)를 포함한 모든 에이전트가 자동으로 이 파일을 읽습니다.**
충돌 시 우선순위: **CLAUDE.md > shared/decisions.md(ADR) > docs/PRD.md·ARCHITECTURE.md > 역할별 agents 파일**.

## 프로젝트 개요

- 이름: **sol-hub**
- 목적: 다양한 웹 프로젝트 솔루션을 카드 형태로 소개하는 통합 플랫폼 (상세 페이지 + 외부 프로젝트 이동 버튼, 관리자 CRUD 포함).
- 현재 상태: **설계 단계**. 소스 코드는 아직 없음.
- 기술 스택 (ADR-0001): Next.js 14 (App Router) + TypeScript + Prisma + PostgreSQL + Tailwind + shadcn/ui + NextAuth.
- 팀 실행 방식 (ADR-0004): Claude Code **공식 Agent Teams 기능**(실험적) 사용. `.claude/agents/`의 subagent 정의가 팀메이트로 스폰됨.
- 팀메이트 디스플레이 (ADR-0005): **`in-process`** — 하나의 터미널에서 `Shift+Down`으로 팀메이트 순회.
- 활동 로그 (ADR-0006): 훅 기반 자동 기록 → `logs/team.jsonl` + `logs/<agent>.log`. 실시간 관찰은 `scripts/watch-team-split.ps1` (6분할) 또는 `scripts/watch-team.ps1` (단일창).

## 커뮤니케이션 규칙

- 모든 답변은 **한국어**로 작성합니다.
- 코드 **주석은 한국어**, **식별자(변수/함수/클래스/파일명 등)는 영어**로 작성합니다.
- 보고는 간결하게. 불필요한 요약·서술 생략.

## 저장소 구조

```
sol-hub/
├── CLAUDE.md                     # (이 파일) 최상위 지침 (모든 팀메이트 자동 로드)
├── .gitignore
├── .claude/
│   ├── settings.json             # 실험 플래그 + teammateMode + 훅 6종
│   ├── settings.local.json       # 로컬 개인 허용 목록 (git ignored)
│   ├── agents/                   # 팀메이트 subagent 정의 (프론트매터 포함)
│   │   ├── orchestrator.md
│   │   ├── frontend.md
│   │   ├── backend.md
│   │   ├── designer.md
│   │   ├── tester.md
│   │   └── security.md
│   └── worktrees/                # 워크트리(git ignored, --worktree 사용 시 자동 생성)
├── docs/                         # 제품·아키텍처 문서
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   └── DATA_MODEL.md
├── shared/
│   └── decisions.md              # ADR 로그 (프로젝트 결정 이력)
├── scripts/
│   ├── hooks/
│   │   └── log-event.ps1         # 훅 핸들러 (팀 이벤트 → logs/)
│   ├── watch-team.ps1            # 단일창 실시간 팀 로그 뷰어
│   ├── watch-team-split.ps1      # Windows Terminal 6분할 로그 뷰어
│   ├── db.sh                     # Postgres/Prisma 헬퍼 (bash)
│   └── db.ps1                    # Postgres/Prisma 헬퍼 (PowerShell)
├── logs/                         # 팀 활동 로그 (git ignored)
│   ├── .gitkeep
│   ├── team.jsonl                # 구조화된 이벤트 원본
│   └── <agent>.log               # 에이전트별 사람이 읽기 쉬운 요약
└── (이후 Next.js 스캐폴딩 시: src/, prisma/, public/, package.json, ...)
```

## 팀 구성

공식 Agent Teams가 아래 subagent 정의를 사용해 팀메이트를 스폰합니다.

| 역할 | 파일 | 주 담당 |
|---|---|---|
| Orchestrator (팀장) | [.claude/agents/orchestrator.md](.claude/agents/orchestrator.md) | 사용자 창구, 작업 배분, ADR 기록, 구현 위임 |
| Frontend | [.claude/agents/frontend.md](.claude/agents/frontend.md) | UI 구현 (App Router + Tailwind + shadcn/ui) |
| Backend | [.claude/agents/backend.md](.claude/agents/backend.md) | API·DB·인증 실행 (Prisma/NextAuth) |
| Designer | [.claude/agents/designer.md](.claude/agents/designer.md) | 디자인 시스템·와이어프레임·A11y |
| Tester (QA) | [.claude/agents/tester.md](.claude/agents/tester.md) | Vitest/Playwright, 회귀 방지 |
| Security | [.claude/agents/security.md](.claude/agents/security.md) | 보안 리뷰·정책 (구현 최소화) |

## 공통 규칙 (모든 팀메이트 적용)

### 작업 시작 시 루틴
1. **이 CLAUDE.md** 및 자신의 역할 파일(`.claude/agents/<role>.md`)을 읽음
2. 프로젝트 컨텍스트 문서 확인: [docs/PRD.md](docs/PRD.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DATA_MODEL.md](docs/DATA_MODEL.md), [shared/decisions.md](shared/decisions.md)
3. 공식 내장 **태스크 리스트**에서 자신에게 할당된 작업 확인 (`Ctrl+T`로 토글)
4. 작업 수행 → 완료 시 태스크 상태 업데이트
5. 차단 요소 발생 시 관련 팀메이트에게 **내장 메시징**으로 문의

### 자기 영역 존중
- 각 팀메이트는 자신의 "담당 영역"(역할 파일에 명시)만 수정.
- 경계를 넘는 변경은 해당 영역 담당 팀메이트에게 **메시지로 요청**.
- 공동 소유 파일(예: `src/middleware.ts` — backend + security)은 변경 전 상대에게 알림.

### 금지 사항
- 커밋/문서/공유 메시지에 **자격증명·시크릿 포함 금지**.
- 파괴적 조작(파일/브랜치 삭제, force-push, DB drop 등)은 사전 공지 없이 금지.
- 다른 팀메이트가 작업 중인 파일 동시 수정 금지 (공식 권고: "두 팀메이트가 같은 파일 편집 시 덮어쓰기 발생").
- 작은 단위 커밋. 하나의 논리적 변경 = 하나의 커밋.
- **`.claude/settings.json` 편집·커밋 금지** — 팀 전체가 공유하는 권한·훅·실험 플래그 파일. Claude Code 런타임이 허용된 명령을 자동으로 append 할 수 있으나, 그 변경은 **커밋에 포함하지 말 것**. 개인·일회성 허용 항목은 `.claude/settings.local.json`(git-ignored)에 기재. 커밋 전 `git status`에 `.claude/settings.json`이 Modified 상태로 나타나면 `git restore .claude/settings.json`으로 되돌리고 추가된 항목만 `settings.local.json`에 이동한 뒤 커밋할 것. 공유 권한 변경이 진짜로 필요하면 팀장(orchestrator)에게 ADR로 승격 요청.

### 오케스트레이터 우선
- 팀메이트는 **Orchestrator(리드)의 지시를 우선**한다. 우선순위 충돌 시 Orchestrator가 조정.
- 사용자와의 직접 대화는 기본적으로 Orchestrator가 담당. 다른 팀메이트는 리드 또는 내장 메시징을 경유.

### 중대 결정은 ADR로
- 아키텍처·기술·프로세스 레벨 결정은 [shared/decisions.md](shared/decisions.md)에 **새 ADR** 로 추가.
- 기존 ADR을 뒤집을 때: 원문 유지 + 상단 Status를 `Superseded by ADR-XXXX`로 변경.

## 팀 운영 방법

### 최초 기동 (Git for Windows + Claude CLI 설치 후)
```powershell
# PowerShell에서
cd C:\dev\sol-hub
claude
```

Claude가 열리면 자연어로:
```
sol-hub 팀을 만들어줘. 서브에이전트 타입 orchestrator, frontend, backend, designer, tester, security 를 각각 팀메이트로 스폰하고, 나는 orchestrator와 주로 대화할 거야. 우선 현재 상태를 파악하고 M1 마일스톤부터 시작해.
```

### 팀메이트 순회 조작
- `Shift+Down`: 팀메이트 순회 (리드 ↔ 팀메이트들 ↔ 다음 팀메이트)
- `Enter` (팀메이트 선택 상태): 해당 세션 진입
- `Esc`: 팀메이트 현재 턴 중단 / 세션에서 빠져나옴
- `Ctrl+T`: 태스크 리스트 토글
- `Ctrl+O`: 확장 사고(verbose) 토글

### 실시간 팀 활동 모니터 (ADR-0006)
팀을 기동하기 전 또는 직후에 모니터 창을 띄우면 모든 에이전트의 작업을 실시간으로 볼 수 있음:
```powershell
# 추천: Windows Terminal 6분할 — 각 패널이 에이전트 하나의 로그를 tail
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\watch-team-split.ps1

# 대체: 단일 창에 모든 이벤트를 색상 코드로 스트리밍
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\watch-team.ps1
```
훅이 자동으로 `TaskCreated`/`TaskCompleted`/`TeammateIdle`/`Notification`/`PostToolUse(Edit,Write,Bash)`/`Stop` 이벤트를 `logs/` 에 기록하므로 에이전트는 별도 로그 작성이 불필요.

### 팀 종료
```
Clean up the team
```
→ **리드(Orchestrator)에게만** 지시. 팀메이트가 cleanup 실행하면 상태 불일치 가능(공식 경고).

## 제약·주의 (공식 Agent Teams 한계)
- **실험 기능**: `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` 활성 필요 (이미 `.claude/settings.json`에 설정됨).
- **세션 복원 불가**: `/resume`·`/rewind`로 in-process 팀메이트 복원 안 됨. 필요 시 팀 재생성.
- **단일 팀/세션**: 한 번에 하나의 팀만 관리 가능.
- **Nested 팀 금지**: 팀메이트는 또 다른 팀을 만들 수 없음.
- **Lead 고정**: 팀을 만든 세션이 lead. 승격·이전 불가.
- **권한**: 모든 팀메이트는 리드의 권한 모드로 시작.
- **토큰 비용**: 팀메이트 수에 선형 증가. 3~5명 권장.

## 문서 유지 보수
- **CLAUDE.md** (이 파일): 팀 구조·우선순위 수준 변경만. 일상 스프린트 기록 금지.
- **docs/**: 기술·제품 문서. 변경 시 관련 ADR 번호 각주.
- **shared/decisions.md**: Accepted ADR은 수정 대신 Supersede.
- **`.claude/agents/*.md`**: 역할 프론트매터(`description`, `tools`, `model`) + 본문(역할 시스템 프롬프트에 append 됨).
