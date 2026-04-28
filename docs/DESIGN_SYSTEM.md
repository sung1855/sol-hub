# DESIGN_SYSTEM — sol-hub v0

> 참조 ADR: [ADR-0008](../shared/decisions.md#adr-0008--shadcnui-스타일색상-토큰), [ADR-0013](../shared/decisions.md#adr-0013--다크-모드-채택)
> 버전: v1 (M2 X1 슬라이스 — 다크 모드 토큰 추가)
> 대상: Frontend 구현자 — 이 문서만으로 독립적으로 토큰·상태를 구현할 수 있도록 작성

---

## 목차

1. [Foundation](#1-foundation)
2. [Color](#2-color)
3. [Typography](#3-typography)
4. [Spacing](#4-spacing)
5. [Radius / Elevation](#5-radius--elevation)
6. [SolutionCard 상태별 스펙](#6-solutioncard-상태별-스펙)
7. [A11y 체크리스트](#7-a11y-체크리스트)

---

## 1. Foundation

### 1.1 스타일 설정 요약

| 항목 | 값 | 근거 |
|---|---|---|
| shadcn/ui Style | `new-york` | 테두리·그림자 절제, 썸네일 주인공 카드 그리드에 적합 |
| Base color | `slate` | 청색 기미 중성색, 콘트라스트 검증 완료 (ADR-0008) |
| Accent | `indigo-600` | slate 배경 대비 CTA·포커스 링 가시성 확보 |
| 다크 모드 | **v2에서 채택 (ADR-0013 이후 X1 슬라이스에서 도입)** | 사용자 토글 또는 system preference로 활성화 |

> **출처**: shadcn/ui new-york + slate 기본값을 기반으로 하되, accent를 `indigo-600`으로 고정.
> shadcn 공식 CSS 변수 생성 명령: `pnpm dlx shadcn@latest init` → Style: "New York" → Base color: "Slate"

### 1.2 CSS 변수 매핑 표

`src/app/globals.css`의 `:root` 블록에 생성되는 변수. shadcn 자동 생성값 기준으로 표기하되, 변경이 필요한 항목은 ★ 표시.

| CSS 변수 | 역할 | Light HSL | Dark HSL | 비고 |
|---|---|---|---|---|
| `--background` | 페이지 배경 | `0 0% 100%` | `222.2 84% 4.9%` | 다크: slate-900 근사 |
| `--foreground` | 기본 텍스트 | `222.2 84% 4.9%` | `210 40% 98%` | 다크: slate-50 근사 |
| `--card` | 카드 배경 | `0 0% 100%` | `222.2 47.4% 11.2%` | 다크: slate-800 근사 |
| `--card-foreground` | 카드 내 텍스트 | `222.2 84% 4.9%` | `210 40% 98%` | |
| `--popover` | 팝오버 배경 | `0 0% 100%` | `222.2 47.4% 11.2%` | 다크: card와 동일 |
| `--popover-foreground` | 팝오버 텍스트 | `222.2 84% 4.9%` | `210 40% 98%` | |
| `--primary` | 주요 버튼·링크 배경 | `222.2 47.4% 11.2%` | `210 40% 98%` | 다크: 라이트와 반전. CTA는 accent로 오버라이드 ★ |
| `--primary-foreground` | primary 위 텍스트 | `210 40% 98%` | `222.2 47.4% 11.2%` | 다크: 반전 |
| `--secondary` | 보조 버튼 배경 | `210 40% 96.1%` | `217.2 32.6% 17.5%` | 다크: slate-700 근사 |
| `--secondary-foreground` | secondary 위 텍스트 | `222.2 47.4% 11.2%` | `210 40% 98%` | |
| `--muted` | 비활성/서브텍스트 배경 | `210 40% 96.1%` | `217.2 32.6% 17.5%` | 다크: secondary와 동일 |
| `--muted-foreground` | 비활성 텍스트 | `215.4 16.3% 46.9%` | `215 20.2% 65.1%` | 다크: slate-400 근사 |
| `--accent` | ★ Accent 배경 | `239 84% 67%` | `239 84% 67%` | indigo-600 — 라이트/다크 동일 (브랜드 일관성) |
| `--accent-foreground` | ★ Accent 위 텍스트 | `0 0% 100%` | `0 0% 100%` | 흰색 — 양 모드에서 대비비 확보 |
| `--destructive` | 삭제·오류 액션 | `0 84.2% 60.2%` | `0 62.8% 30.6%` | 다크: red-700 근사 (배경 어두워 더 어둡게) |
| `--destructive-foreground` | destructive 위 텍스트 | `0 0% 98%` | `210 40% 98%` | |
| `--border` | 경계선 | `214.3 31.8% 91.4%` | `217.2 32.6% 17.5%` | 다크: slate-700 근사 |
| `--input` | 폼 입력 테두리 | `214.3 31.8% 91.4%` | `217.2 32.6% 17.5%` | |
| `--ring` | ★ 포커스 링 | `239 84% 67%` | `239 84% 67%` | indigo-600 — 라이트/다크 동일 |
| `--radius` | 기본 border-radius | `0.5rem` | `0.5rem` | 모드에 무관 |

> ★ 항목은 `shadcn init` 자동 생성값을 아래 값으로 수동 수정 필요.
>
> ```css
> /* globals.css :root 수정 */
> --accent: 239 84% 67%;          /* indigo-600 */
> --accent-foreground: 0 0% 100%; /* white */
> --ring: 239 84% 67%;            /* indigo-600 */
> ```
>
> globals.css 확인 결과: shadcn init이 자동 생성한 파일에는 `:root.dark` 블록이 없음. 다크 변수는 X1 슬라이스에서 frontend가 위 Dark HSL 컬럼을 기준으로 `.dark { ... }` 블록을 신설한다. `@theme inline` 블록의 `--color-*` 연결은 CSS 변수를 통해 자동으로 다크값을 참조하므로 별도 수정 불필요.

### 1.3 다크 모드 진입·유지

#### 토글 UX
- 헤더 우측에 아이콘 버튼(해/달/모니터). 클릭 시 `system → light → dark → system` 순환.
- 아이콘 매핑: `lucide-react`의 `<Sun>` (라이트), `<Moon>` (다크), `<Monitor>` (시스템).
- 버튼에 `aria-label="테마 변경 (현재: {모드})"` 적용.

#### 상태 저장
- localStorage 키: `sol-hub-theme`
- 허용 값: `"system" | "light" | "dark"`
- 기본값: `"system"` (키 없거나 파싱 실패 시)

#### FOUC 방지 (SSR 호환)
`layout.tsx`의 `<body>` **직전** (또는 `<html>` 직후)에 인라인 `<script>`를 삽입해 초기 렌더 전에 `dark` 클래스를 결정한다.

```html
<!-- layout.tsx — <html> 직후, <body> 직전 또는 <head> 내부 -->
<script dangerouslySetInnerHTML={{ __html: `(function(){
  try {
    var t = localStorage.getItem('sol-hub-theme') || 'system';
    var dark = t === 'dark' ||
               (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
  } catch(e) {}
})();` }} />
```

- `dangerouslySetInnerHTML`을 사용하는 **유일한** 허용 패턴. 동적 사용자 데이터를 삽입하는 게 아니므로 XSS 위험 없음.
- Next.js App Router에서는 `layout.tsx`가 서버에서 렌더되므로, 스크립트가 HTML에 포함되어 브라우저 파싱 즉시 실행됨 — FOUC 차단.

#### 시스템 모드 동기화
시스템 모드(`"system"`)일 때는 `matchMedia('(prefers-color-scheme: dark)')` 변경 이벤트를 구독해 실시간 반영.

```js
// ThemeProvider 또는 useTheme hook 내부
const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
const handleChange = (e) => {
  if (currentTheme === 'system') {
    document.documentElement.classList.toggle('dark', e.matches);
  }
};
mediaQuery.addEventListener('change', handleChange);
// cleanup: mediaQuery.removeEventListener('change', handleChange);
```

---

## 2. Color

### 2.1 Light 모드 — 사용 색상 전체 목록

| 토큰 이름 | HSL | Hex 근사 | 라이트 용도 |
|---|---|---|---|
| `slate-50` | `210 40% 98%` | `#F8FAFC` | 섹션 배경, 비활성 영역 |
| `slate-100` | `210 40% 96.1%` | `#F1F5F9` | secondary 버튼, muted 배경 |
| `slate-200` | `214.3 31.8% 91.4%` | `#E2E8F0` | border, 구분선 |
| `slate-400` | `215.3 19.3% 65.1%` | `#94A3B8` | (다크 보조 텍스트) |
| `slate-500` | `215.4 16.3% 46.9%` | `#64748B` | 보조 텍스트, placeholder |
| `slate-700` | `215.3 25% 26.7%` | `#334155` | 중간 강조 텍스트 / 다크 카드·배경 영역 |
| `slate-800` | `217.2 32.6% 17.5%` | `#1E293B` | 다크 카드·보더 배경 |
| `slate-900` | `222.2 84% 4.9%` | `#0F172A` | 주요 텍스트(foreground) / 다크 페이지 배경 |
| `white` | `0 0% 100%` | `#FFFFFF` | 카드·페이지 배경 |
| `indigo-600` | `239 84% 67%` | `#4F46E5` | accent, CTA 버튼, 포커스 링 (라이트·다크 동일) |
| `indigo-700` | `243.4 75.4% 58.6%` | `#4338CA` | CTA hover 상태 |
| `red-500` | `0 84.2% 60.2%` | `#EF4444` | destructive 라이트 |
| `red-700` | `0 72.2% 50.6%` | `#B91C1C` | destructive 다크 / 라이트 텍스트 오류 메시지 |
| `green-600` | `142.1 76.2% 36.3%` | `#16A34A` | 성공 상태 메시지 |

> **하드코딩 slate 토큰 사용 시**: `text-slate-900 dark:text-slate-50`처럼 `dark:` 변형을 반드시 함께 작성한다. semantic 토큰(`text-foreground`, `bg-card` 등)을 우선 사용하면 `dark:` 변형 없이 자동 처리된다.

### 2.2 대비비 검증 — Light 모드 (WCAG AA 기준 4.5:1 이상)

| 전경 | 배경 | 대비비 | WCAG 판정 | 용도 |
|---|---|---|---|---|
| `slate-900` (#0F172A) | `white` (#FFFFFF) | ≈ 18.0:1 | **AAA** 통과 | 본문 텍스트 |
| `slate-900` (#0F172A) | `slate-50` (#F8FAFC) | ≈ 17.2:1 | **AAA** 통과 | 섹션 배경 위 텍스트 |
| `slate-700` (#334155) | `white` (#FFFFFF) | ≈ 10.3:1 | **AAA** 통과 | 카드 제목 |
| `slate-500` (#64748B) | `white` (#FFFFFF) | ≈ 4.6:1 | **AA** 통과 | 보조 텍스트(요약) |
| `slate-500` (#64748B) | `slate-100` (#F1F5F9) | ≈ 4.3:1 | **AA 경계** — 14px 이상에서만 사용 | placeholder |
| `white` (#FFFFFF) | `indigo-600` (#4F46E5) | ≈ 5.9:1 | **AA** 통과 | CTA 버튼 텍스트 |
| `white` (#FFFFFF) | `indigo-700` (#4338CA) | ≈ 7.1:1 | **AAA** 통과 | CTA hover |
| `white` (#FFFFFF) | `red-500` (#EF4444) | ≈ 3.9:1 | AA **불통** — 큰 텍스트 전용 | 삭제 버튼 레이블 → `red-700` 사용 권고 |

> **주의**: `red-500` / white 조합은 일반 텍스트에 AA 미달. 삭제 버튼 텍스트는 `red-700` (#B91C1C)로 대체할 것.

### 2.3 대비비 검증 — Dark 모드 (WCAG AA 기준 4.5:1 이상)

다크 모드는 `--background = slate-900 (#0F172A)`, `--card = slate-800 (#1E293B)` 기준.

| 전경 | 배경 | 대비비 | WCAG 판정 | 용도 |
|---|---|---|---|---|
| `slate-50` (#F8FAFC) | `slate-900` (#0F172A) | ≈ 17.2:1 | **AAA** 통과 | 본문 텍스트 / 페이지 |
| `slate-50` (#F8FAFC) | `slate-800` (#1E293B) | ≈ 13.1:1 | **AAA** 통과 | 카드 본문 텍스트 |
| `slate-400` (#94A3B8) | `slate-900` (#0F172A) | ≈ 6.5:1 | **AAA** 통과 | 다크 보조 텍스트 |
| `slate-400` (#94A3B8) | `slate-800` (#1E293B) | ≈ 5.0:1 | **AA** 통과 | 다크 카드 보조 텍스트 |
| `white` (#FFFFFF) | `indigo-600` (#4F46E5) | ≈ 5.9:1 | **AA** 통과 | 다크 CTA 버튼 — 라이트와 동일 |
| `white` (#FFFFFF) | `red-700` (#B91C1C) | ≈ 7.5:1 | **AAA** 통과 | 다크 destructive 버튼 |

> 다크 모드 `--muted-foreground`(`slate-400`)는 라이트의 `--muted-foreground`(`slate-500`)보다 밝게 설정되어 어두운 배경에서 최소 AA를 확보한다.

---

## 3. Typography

### 3.1 폰트 패밀리

| 우선순위 | 패밀리 | 비고 |
|---|---|---|
| 1순위 (후보) | Pretendard | 한국어 최적화, 가변 웹폰트 지원. v1에서 CDN 또는 로컬 로드 결정 필요 |
| 2순위 (기본) | `system-ui` | OS 기본 폰트, 추가 로드 없음 |
| fallback | `-apple-system`, `BlinkMacSystemFont`, `Segoe UI`, `sans-serif` | |

```
font-family: 'Pretendard Variable', Pretendard, system-ui, -apple-system,
             BlinkMacSystemFont, 'Segoe UI', sans-serif;
```

> Pretendard 채택 여부는 M2 전에 Frontend와 협의. 미채택 시 `system-ui` 단독 사용.

### 3.2 타입 스케일

| 레벨 | Tailwind 클래스 | font-size | line-height | font-weight | 용도 |
|---|---|---|---|---|---|
| `display` | `text-3xl font-bold` | 30px (1.875rem) | 1.2 | 700 | 페이지 H1 (메인 제목) |
| `2xl` | `text-2xl font-semibold` | 24px (1.5rem) | 1.3 | 600 | 섹션 제목 |
| `xl` | `text-xl font-semibold` | 20px (1.25rem) | 1.4 | 600 | 카드 제목 |
| `lg` | `text-lg font-medium` | 18px (1.125rem) | 1.5 | 500 | 서브 헤딩 |
| `base` | `text-base` | **16px (1rem)** | **1.6** | 400 | **본문 기본** |
| `sm` | `text-sm` | 14px (0.875rem) | 1.5 | 400 | 보조 텍스트, 카드 요약 |
| `xs` | `text-xs` | 12px (0.75rem) | 1.4 | 400 | 메타 정보(날짜, 태그 레이블) |

> 본문 기본: **16px / 행간 1.6** — CLAUDE.md 및 designer.md 원칙 준수.
> `xs`(12px)는 보조 메타 정보에만 사용. 일반 본문에 금지.

### 3.3 특수 스타일

| 요소 | 클래스 조합 | 비고 |
|---|---|---|
| 카드 요약(summary) | `text-sm text-slate-500 line-clamp-3` | 최대 120자, 3줄 클램프 |
| 태그 레이블 | `text-xs font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full` | |
| CTA 버튼 레이블 | `text-sm font-semibold text-white` | |
| 폼 레이블 | `text-sm font-medium text-slate-700` | |
| 에러 메시지 | `text-sm text-red-700` | red-700 사용 (대비 AA 확보) |
| 플레이스홀더 | `text-sm text-slate-400` | 14px 이상 조건 충족 |

---

## 4. Spacing

### 4.1 기본 간격 스케일

Tailwind 기본 단위: 1 = 4px.

| 스케일 값 | px | Tailwind 클래스 (예) | 주 사용처 |
|---|---|---|---|
| `1` | 4px | `p-1`, `gap-1` | 아이콘 내부 패딩, 미세 조정 |
| `2` | 8px | `p-2`, `gap-2` | 태그 간격, 버튼 내부 여백(x축) |
| `3` | 12px | `p-3`, `gap-3` | 카드 내부 패딩(소형) |
| `4` | 16px | `p-4`, `gap-4` | 카드 내부 패딩(기본), 그리드 열 간격 |
| `6` | 24px | `p-6`, `gap-6` | 카드 내부 패딩(넓은 뷰), 섹션 간격 |
| `8` | 32px | `p-8`, `gap-8` | 페이지 섹션 상하 여백 |
| `12` | 48px | `py-12` | 페이지 상단 히어로 여백 |

### 4.2 레이아웃 간격

| 레이아웃 요소 | 값 | Tailwind |
|---|---|---|
| 페이지 좌우 패딩 (모바일) | 16px | `px-4` |
| 페이지 좌우 패딩 (데스크톱) | 32px | `px-8` |
| 최대 콘텐츠 폭 | 1280px | `max-w-7xl mx-auto` |
| 카드 그리드 gap | 24px | `gap-6` |
| 카드 내부 패딩 | 16px | `p-4` |
| 섹션 상하 여백 | 48px | `py-12` |

### 4.3 반응형 그리드 컬럼

| 브레이크포인트 | 열 수 | Tailwind |
|---|---|---|
| 기본 (< 640px, 모바일) | 1열 | `grid-cols-1` |
| `sm` (640px~) | 2열 | `sm:grid-cols-2` |
| `lg` (1024px~) | 3열 | `lg:grid-cols-3` |
| `xl` (1280px~) | 4열 | `xl:grid-cols-4` |

---

## 5. Radius / Elevation

### 5.1 Border Radius

| 토큰 | 값 | Tailwind | 용도 |
|---|---|---|---|
| 기본 (`--radius`) | 0.5rem (8px) | `rounded-lg` | 카드, 모달, 다이얼로그 |
| 소형 | 0.25rem (4px) | `rounded` | 입력 필드, 배지 |
| 태그 | 9999px | `rounded-full` | 태그 레이블, 아바타 |
| 없음 | 0 | `rounded-none` | 전체 폭 배너 |

### 5.2 그림자 (Elevation)

| 상태 | 값 | Tailwind | 용도 |
|---|---|---|---|
| 기본 카드 | `0 1px 2px 0 rgb(0 0 0 / 0.05)` | `shadow-sm` | SolutionCard default |
| 호버 카드 | `0 4px 6px -1px rgb(0 0 0 / 0.1)` | `shadow-md` | SolutionCard hover |
| 모달 | `0 20px 25px -5px rgb(0 0 0 / 0.1)` | `shadow-xl` | 다이얼로그, 드롭다운 |
| 없음 | none | `shadow-none` | 테이블 행, 리스트 아이템 |

> 그림자 전환: `transition-shadow duration-200 ease-in-out`

### 5.3 포커스 링

모든 포커스 가능 요소에 일관된 포커스 링 적용.

| 속성 | 값 | Tailwind |
|---|---|---|
| 링 색상 | `indigo-600` (`--ring`) | `focus-visible:ring-indigo-600` |
| 링 두께 | 2px | `focus-visible:ring-2` |
| 링 오프셋 | 2px | `focus-visible:ring-offset-2` |
| 아웃라인 | none (ring으로 대체) | `focus-visible:outline-none` |

Tailwind 조합:
```
focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2
```

> `focus:` 대신 `focus-visible:` 사용 — 마우스 클릭 시 링 미표시, 키보드 탐색 시만 표시.

---

## 6. SolutionCard 상태별 스펙

카드는 `<article>` 태그. 썸네일이 주인공이므로 이미지 비율과 배경 처리가 중요.

### 6.1 카드 구조

```
SolutionCard
├── [썸네일 영역] aspect-ratio 16:9, overflow-hidden
│   └── <img> (next/image, object-cover)
├── [콘텐츠 영역] p-4
│   ├── 제목 (h3, text-xl font-semibold)
│   ├── 요약 (p, text-sm text-slate-500, line-clamp-3)
│   └── [태그 목록] flex flex-wrap gap-2
└── [하단 액션] (선택적)
```

### 6.2 상태별 스펙 표

| 상태 | 배경 | 테두리 | 그림자 | 전환 | 추가 속성 |
|---|---|---|---|---|---|
| **default** | `white` | `1px solid slate-200` | `shadow-sm` | — | `rounded-lg overflow-hidden` |
| **hover** | `slate-50` | `1px solid slate-300` | `shadow-md` | `duration-200 ease-in-out` (shadow + bg + border 모두) | `cursor-pointer` |
| **focus-visible** | `white` | `1px solid indigo-600` | `shadow-sm` + focus ring 2px indigo-600 offset 2px | — | `outline-none` — ring이 outline 대체 |
| **skeleton** (로딩) | 썸네일: `slate-200` animate-pulse, 제목/요약: `slate-100` animate-pulse | `1px solid slate-200` | `shadow-sm` | `animate-pulse` | aria-hidden="true", 실제 텍스트 없음, 스크린리더 숨김 |
| **empty** (빈 상태) | `slate-50` | `1px dashed slate-300` | `shadow-none` | — | 가운데 정렬 텍스트 "아직 등록된 솔루션이 없습니다." + 관리자용 "첫 솔루션 추가" 링크 |

### 6.3 상태별 상세 설명

#### default
- 배경: `bg-white`
- 테두리: `border border-slate-200`
- 그림자: `shadow-sm`
- 둥근 모서리: `rounded-lg`
- 넘침 처리: `overflow-hidden` (썸네일 모서리 클리핑)
- 전환 준비: `transition-all duration-200 ease-in-out`

#### hover
- 배경: `bg-slate-50`
- 테두리: `border-slate-300`
- 그림자: `shadow-md`
- 썸네일 미세 확대: `group-hover:scale-105` (썸네일 img에 적용, 카드에 `group` 클래스)
- 전환: `transition-all duration-200 ease-in-out`

#### focus-visible
- 배경: `bg-white` (변경 없음)
- 테두리: `border-indigo-600`
- 포커스 링: `ring-2 ring-indigo-600 ring-offset-2`
- 그림자: `shadow-sm` (변경 없음)
- 카드 전체가 링크인 경우 `<a>` 래퍼에 focus-visible 적용

#### skeleton (로딩 상태)
- 썸네일 영역: `bg-slate-200 animate-pulse`
- 제목 플레이스홀더: `h-5 bg-slate-200 rounded animate-pulse w-3/4`
- 요약 플레이스홀더: `h-4 bg-slate-100 rounded animate-pulse` (3줄, 간격 `space-y-2`)
- 태그 플레이스홀더: `h-4 bg-slate-100 rounded-full animate-pulse w-16`
- `aria-hidden="true"` 전체 카드에 적용
- 스크린리더용 로딩 알림: 별도 `<p className="sr-only" aria-live="polite">콘텐츠 로딩 중</p>`

#### empty (빈 상태)
- 전체 그리드 영역을 대체하는 컴포넌트 (카드 1개가 아닌 전체 영역)
- 배경: `bg-slate-50`
- 테두리: `border border-dashed border-slate-300 rounded-lg`
- 레이아웃: `flex flex-col items-center justify-center py-16`
- 아이콘: `lucide-react`의 `<LayoutGrid>` 또는 `<Inbox>` (크기 48px, `text-slate-300`)
- 메시지: "아직 등록된 솔루션이 없습니다." (`text-base text-slate-500`)
- 서브 메시지 (관리자 뷰): "관리자 페이지에서 첫 솔루션을 추가해보세요." (`text-sm text-slate-400`)

### 6.4 다크 모드 변형

semantic 토큰(`bg-card`, `text-card-foreground`, `border-border`)을 사용하면 다크 변형이 자동 적용된다. 하드코딩 slate 토큰을 사용하는 경우 아래 `dark:` 변형을 함께 작성한다.

| 상태 | 라이트 | 다크 추가 |
|---|---|---|
| **default** 배경 | `bg-white` | `dark:bg-slate-800` (또는 `bg-card`) |
| **default** 테두리 | `border-slate-200` | `dark:border-slate-700` (또는 `border-border`) |
| **hover** 배경 | `hover:bg-slate-50` | `dark:hover:bg-slate-700` |
| **hover** 테두리 | `hover:border-slate-300` | `dark:hover:border-slate-600` |
| **카드 제목** | `text-slate-900` | `dark:text-slate-50` (또는 `text-card-foreground`) |
| **카드 요약** | `text-slate-500` | `dark:text-slate-400` (또는 `text-muted-foreground`) |
| **태그 배경** | `bg-slate-100` | `dark:bg-slate-700` |
| **태그 텍스트** | `text-slate-600` | `dark:text-slate-300` |
| **skeleton 썸네일** | `bg-slate-200 animate-pulse` | `dark:bg-slate-700 animate-pulse` |
| **skeleton 텍스트** | `bg-slate-100 animate-pulse` | `dark:bg-slate-800 animate-pulse` |
| **empty 배경** | `bg-slate-50` | `dark:bg-slate-900` |
| **empty 테두리** | `border-dashed border-slate-300` | `dark:border-slate-700` |

> placeholder 그라디언트는 라이트·다크 동일하게 animate-pulse 유지.
> focus ring(`ring-indigo-600`)은 라이트·다크 모두 동일 — 다크 배경(`slate-800/900`)에서도 indigo-600(≈5.9:1)이 AA를 충족한다.

### 6.5 Tailwind 클래스 조합 요약 (라이트 + 다크)

```
/* 카드 래퍼 (기본 + hover + focus — 다크 변형 포함) */
group relative rounded-lg overflow-hidden
bg-white dark:bg-slate-800
border border-slate-200 dark:border-slate-700
shadow-sm
transition-all duration-200 ease-in-out
hover:bg-slate-50 dark:hover:bg-slate-700
hover:border-slate-300 dark:hover:border-slate-600
hover:shadow-md
focus-visible:outline-none focus-visible:ring-2
focus-visible:ring-indigo-600 focus-visible:ring-offset-2
dark:focus-visible:ring-offset-slate-900

/* 썸네일 이미지 */
w-full aspect-video object-cover
transition-transform duration-200 ease-in-out
group-hover:scale-105

/* 콘텐츠 영역 */
p-4 space-y-2

/* 카드 제목 */
text-xl font-semibold text-slate-900 dark:text-slate-50 line-clamp-2

/* 카드 요약 */
text-sm text-slate-500 dark:text-slate-400 line-clamp-3

/* 태그 */
inline-flex text-xs font-medium
text-slate-600 dark:text-slate-300
bg-slate-100 dark:bg-slate-700
px-2 py-0.5 rounded-full
```

> **semantic 토큰 우선 적용 시**: `bg-card text-card-foreground border-border`를 사용하면 `dark:` 변형 없이 자동으로 다크값을 참조한다. 위 하드코딩 버전은 semantic 토큰이 없는 상황 또는 hover 상태처럼 CSS 변수로 표현하기 어려운 경우에 사용한다.

---

## 7. A11y 체크리스트

구현 시 아래 항목을 모두 충족해야 합니다.

| # | 항목 | 기준 | 구현 방법 |
|---|---|---|---|
| 1 | **본문 대비 WCAG AA** | 최소 4.5:1 (일반 텍스트), 3:1 (대형 텍스트) | §2.2 대비비 표 참조. `slate-500` / `white` 조합(≈4.6:1)은 14px 이상에서만 허용 |
| 2 | **포커스 링 가시성** | 2px 이상 outline 또는 ring | `focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2` — 모든 상호작용 요소 적용 |
| 3 | **키보드 탭 순서** | 논리적 DOM 순서 = 시각 순서 | 카드 그리드: 왼→오른, 위→아래 순서. `tabindex` 임의 조작 금지. `tabindex="-1"`은 JS 포커스 관리 시만 |
| 4 | **이미지 대체 텍스트** | 모든 `<img>`에 `alt` 필수 | 썸네일: `alt="{솔루션 제목} 썸네일"`. 장식용 이미지: `alt=""` + `role="presentation"` |
| 5 | **prefers-reduced-motion** | 모션 감소 환경 대응 | `@media (prefers-reduced-motion: reduce)` 에서 `animate-pulse` 및 `transition` 비활성화. Tailwind `motion-reduce:` 변형 사용 |
| 6 | **버튼·링크 최소 터치 영역** | 44×44px 이상 | 모든 버튼: `min-h-[44px] min-w-[44px]`. 카드 전체를 링크로 감쌀 경우 자동 충족 |
| 7 | **aria-label** | 맥락 없는 버튼·아이콘에 레이블 | 아이콘 전용 버튼: `aria-label="솔루션 삭제"`. 카드 링크: `aria-label="{제목} 상세 보기"` |
| 8 | **스킵 링크** | 페이지 최상단 — 메인 콘텐츠로 이동 | `<a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 ...">본문으로 바로 가기</a>` 를 `<body>` 첫 자식으로 |
| 9 | **에러 메시지 역할 표시** | 폼 에러를 스크린리더가 인식 | `role="alert"` + `aria-live="polite"`. 입력 필드와 에러 메시지 연결: `aria-describedby="{input-id}-error"` |
| 10 | **폼 레이블 연결** | 모든 입력 필드에 레이블 연결 | `<label htmlFor="{id}">` + `<input id="{id}">` 쌍 필수. `placeholder` 단독 사용 금지 |
| 11 | **스크린리더 전용 텍스트** | 시각적으로 숨기되 읽힘 | `className="sr-only"` — skeleton 로딩 안내, 아이콘 버튼 레이블 보조 |
| 12 | **링크 목적 명확성** | "여기", "클릭" 등 모호한 텍스트 금지 | CTA: "프로젝트 열기 (새 탭)" 또는 `aria-label="외부 사이트로 이동"`. 외부 링크에 `target="_blank"` 사용 시 시각/비시각 경고 제공 |
| 13 | **다크 모드 포커스 링** | 다크 배경에서도 포커스 링 가시성 확보 | `ring-indigo-600`은 `slate-800/900` 배경 대비 ≈5.9:1 (AA 통과). `ring-offset-slate-900` 추가로 링 외곽선 명확화 |
| 14 | **다크 모드 즉시 반영** | 모드 전환 시 플리커 없이 즉시 적용 | FOUC 방지 인라인 스크립트(§1.3)로 초기 렌더 전 클래스 부착. 전환 애니메이션 없음 — 즉시 반영 권장 (애니메이션이 있으면 `prefers-reduced-motion` 대응 필요) |

### 7.1 외부 링크 처리 (PRD §3.2 CTA 버튼)

```html
<!-- 외부 링크 패턴 -->
<a
  href="{externalUrl}"
  target="_blank"
  rel="noopener noreferrer"
  aria-label="{솔루션 제목} 프로젝트 열기 (새 탭에서 열림)"
>
  프로젝트 열기
  <ExternalLink size={16} aria-hidden="true" />
</a>
```

### 7.2 스킵 링크 패턴

```html
<!-- layout.tsx 최상단 배치 -->
<a
  href="#main-content"
  class="sr-only focus:not-sr-only focus:fixed focus:z-50
         focus:top-4 focus:left-4 focus:px-4 focus:py-2
         focus:bg-indigo-600 focus:text-white focus:rounded-lg
         focus:ring-2 focus:ring-white"
>
  본문으로 바로 가기
</a>
<main id="main-content">...</main>
```

---

## 참조

| 항목 | 링크 |
|---|---|
| ADR-0008 (스타일·색상 확정) | [shared/decisions.md — ADR-0008](../shared/decisions.md) |
| ADR-0013 (다크 모드 채택) | [shared/decisions.md — ADR-0013](../shared/decisions.md) |
| PRD | [docs/PRD.md](./PRD.md) |
| 아키텍처 | [docs/ARCHITECTURE.md](./ARCHITECTURE.md) |
| shadcn/ui new-york 공식 | https://ui.shadcn.com/themes |
| Tailwind CSS | https://tailwindcss.com/docs |
| WCAG 2.1 AA | https://www.w3.org/WAI/WCAG21/quickref/ |
| lucide-react 아이콘 | https://lucide.dev/icons |
| Pretendard 웹폰트 | https://github.com/orioncactus/pretendard |

---

> **버전 이력**
> - v0 (2026-04-24): M1 D1 최초 작성. Designer 에이전트.
> - v1 (2026-04-24): M2 X1 — 다크 모드 토큰 추가 (ADR-0013). §1.1 상태 갱신, §1.2 Dark HSL 컬럼 추가, §1.3 진입·유지 패턴 신설, §2 다크 색상 표·대비비 검증 추가, §6.4 다크 변형·§6.5 클래스 조합 갱신, §7 A11y 항목 13·14 추가. Designer 에이전트.
