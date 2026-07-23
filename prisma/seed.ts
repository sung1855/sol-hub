// prisma/seed.ts
// 관리자 1명 + 샘플 Solution 3건 시드 (멱등 upsert)
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});
const prisma = new PrismaClient({ adapter });

async function main() {
  // 관리자 계정 upsert (email 기준)
  // SECURITY_NOTES §1.1 — bcrypt cost factor 12 이상
  // 시드 admin은 항상 SUPERADMIN — 재시드 시에도 강등되지 않도록 update에도 포함
  const passwordHash = await bcrypt.hash("change-me", 12);
  const admin = await prisma.adminUser.upsert({
    where: { email: "admin@example.com" },
    // 재시드 시 항상 최신 해시(cost 12) + SUPERADMIN 역할 유지
    update: { passwordHash, role: "SUPERADMIN" },
    create: {
      email: "admin@example.com",
      passwordHash,
      role: "SUPERADMIN",
    },
  });
  console.log(`관리자 upsert: ${admin.email}`);

  // 카테고리 upsert (slug 기준) — flat structure (D2)
  const categoryDefs = [
    { slug: "developer-tools", name: "개발자 도구", sortOrder: 10 },
    { slug: "graphics-3d", name: "그래픽·3D", sortOrder: 20 },
    { slug: "productivity", name: "생산성", sortOrder: 30 },
    { slug: "collaboration", name: "협업", sortOrder: 40 },
    // 2026 솔리데오 AX 해커톤 카테고리
    { slug: "ai-automation", name: "AI업무자동화", sortOrder: 50 },
    { slug: "ai-agent", name: "AI Agent서비스", sortOrder: 60 },
    { slug: "on-prem-ai", name: "폐쇄망 AI개발", sortOrder: 70 },
    { slug: "data-insight", name: "데이터&인사이트", sortOrder: 80 },
    { slug: "free-topic", name: "자유주제", sortOrder: 90 },
  ];
  const categoryMap: Record<string, string> = {};
  for (const cat of categoryDefs) {
    const { slug: catSlug, ...updatable } = cat;
    const result = await prisma.category.upsert({
      where: { slug: catSlug },
      update: updatable,
      create: cat,
    });
    categoryMap[catSlug] = result.id;
    console.log(`카테고리 upsert: ${result.slug} (${result.id})`);
  }

  // 샘플 솔루션 3건 upsert (slug 기준)
  // 썸네일은 picsum.photos seed URL — 16:9 비율, slug별 안정(같은 seed = 같은 이미지)
  // 본문은 Markdown 렌더 데모용으로 H2/리스트/코드/링크/인용을 골고루 포함
  // 솔루션 → 카테고리 매핑 (slug 기반)
  // categoryMap은 위에서 upsert한 카테고리 id를 담고 있음
  // links 타입 정의 (시드용)
  interface SeedLink {
    label: string;
    url: string;
    sortOrder: number;
  }
  interface SeedSolution {
    slug: string;
    title: string;
    summary: string;
    description: string;
    thumbnailUrl: string | null;
    tags: string[];
    published: boolean;
    categoryId: string;
    links: SeedLink[];
  }

  const solutions: SeedSolution[] = [
    {
      slug: "3d-planner",
      title: "3D Planner",
      summary:
        "웹 브라우저에서 바로 실행되는 3D 공간 배치 도구. 가구·장비 드래그 앤 드롭, 실시간 측정, GLTF 익스포트 지원.",
      description: `**3D Planner**는 Three.js 기반의 인터랙티브 공간 배치 도구입니다. 별도 설치 없이 브라우저에서 바로 작업할 수 있습니다.

## 주요 기능

- 가구·장비 드래그 앤 드롭으로 배치
- 실시간 3D 뷰포트(Orbit / Pan / Zoom)
- 정확한 치수 측정 도구(mm 단위)
- GLTF / OBJ 모델 가져오기 / 내보내기
- 평면도(2D) ↔ 3D 동시 편집

## 사용 예시

\`\`\`ts
import { Scene } from "@example/3d-planner";

const scene = new Scene({ unit: "mm" });
scene.add({ type: "desk", w: 1400, d: 700, h: 720 });
\`\`\`

> 인테리어·사무실 레이아웃·매장 디스플레이 기획에 활용되고 있습니다.

자세한 데모는 [공식 문서](https://github.com/example/3d-planner)에서 확인하세요.`,
      thumbnailUrl: "/seed/3d-planner.svg",
      tags: ["3d", "threejs", "planner", "interactive"],
      published: true,
      categoryId: categoryMap["graphics-3d"],
      links: [
        { label: "프로젝트 열기", url: "https://github.com/example/3d-planner", sortOrder: 0 },
      ],
    },
    {
      slug: "kanban-lite",
      title: "Kanban Lite",
      summary:
        "가볍고 빠른 미니멀 칸반 보드. 드래그 앤 드롭으로 태스크 관리, 키보드 단축키, 로컬 자동 저장.",
      description: `**Kanban Lite**는 불필요한 기능을 걷어낸 미니멀 칸반 보드입니다. 번들 크기 50KB 이하, 첫 화면 표시 1초 미만을 목표로 만들어졌습니다.

## 특징

- 매끄러운 드래그 앤 드롭(React DnD)
- 키보드 단축키만으로도 전체 흐름 사용 가능
- LocalStorage 자동 저장 — 서버 없이 즉시 사용
- CSV / Markdown 내보내기

## 키보드 단축키

| 키 | 동작 |
|---|---|
| \`N\` | 새 카드 |
| \`E\` | 카드 편집 |
| \`Del\` | 카드 삭제 |
| \`←\` / \`→\` | 좌우 컬럼 이동 |

> "도구가 도구보다 먼저 보이지 말 것" — 디자인 원칙.`,
      thumbnailUrl: "/seed/kanban-lite.svg",
      tags: ["kanban", "react", "dnd", "productivity"],
      published: true,
      categoryId: categoryMap["productivity"],
      links: [
        { label: "프로젝트 열기", url: "https://github.com/example/kanban-lite", sortOrder: 0 },
      ],
    },
    {
      slug: "diagram-studio",
      title: "Diagram Studio",
      summary:
        "플로우차트·ERD·시퀀스 다이어그램을 코드로 그리는 온라인 에디터. Mermaid 호환 + 실시간 미리보기.",
      description: `**Diagram Studio**는 Mermaid 문법으로 다이어그램을 코드처럼 작성하고 실시간으로 미리보는 웹 에디터입니다. 협업·버전 관리에 친화적인 텍스트 기반 워크플로우를 제공합니다.

## 지원 다이어그램

- 플로우차트(Flowchart)
- 시퀀스 다이어그램(Sequence)
- ERD(Entity Relationship)
- 클래스 다이어그램
- Gantt / 마인드맵

## Mermaid 예시

\`\`\`mermaid
sequenceDiagram
  Client->>Server: 요청
  Server-->>Client: 응답
\`\`\`

> 코드로 그리는 다이어그램은 git diff로 변경 내역을 추적할 수 있어 팀 협업에 유리합니다.`,
      thumbnailUrl: "/seed/diagram-studio.svg",
      tags: ["diagram", "mermaid", "erd", "flowchart"],
      published: true,
      categoryId: categoryMap["developer-tools"],
      links: [
        { label: "프로젝트 열기", url: "https://github.com/example/diagram-studio", sortOrder: 0 },
      ],
    },
    {
      slug: "regex-tester",
      title: "Regex Tester",
      summary:
        "정규식 패턴을 실시간으로 테스트하고 매치를 시각화. 자주 쓰는 패턴 라이브러리·치환 미리보기 내장.",
      description: `**Regex Tester**는 정규식 패턴을 입력하면 매치 결과를 색상으로 강조해 보여주는 플레이그라운드입니다. JS / Python / Go 엔진별 차이도 한눈에 비교할 수 있습니다.

## 핵심 기능

- 매치 그룹 색상 하이라이트 + 캡처 그룹 트리 뷰
- 치환(\`replace\`) 미리보기
- 자주 쓰는 패턴 카탈로그(이메일, IP, URL, 한국 주민/사업자 번호 등)
- 정규식 → 사람이 읽는 설명(자동 분해)
- 공유 가능한 영구 URL

## 기본 패턴 예시

\`\`\`regex
/^[a-z0-9]+(?:-[a-z0-9]+)*$/   # slug
/^\\d{4}-\\d{2}-\\d{2}$/        # ISO date
\`\`\`

> 사내 코드 리뷰에서 정규식 검증 시간을 80% 이상 단축했습니다.`,
      thumbnailUrl: "/seed/regex-tester.svg",
      tags: ["regex", "developer-tools", "playground", "javascript"],
      published: true,
      categoryId: categoryMap["developer-tools"],
      links: [
        { label: "프로젝트 열기", url: "https://github.com/example/regex-tester", sortOrder: 0 },
      ],
    },
    {
      slug: "json-formatter",
      title: "JSON Formatter",
      summary:
        "JSON 포맷·검증·압축·diff. 트리 뷰와 raw 뷰를 토글하며 100MB 이상의 대용량도 끊김 없이 처리.",
      description: `**JSON Formatter**는 브라우저에서 동작하는 JSON 포맷터·검증기·diff 뷰어입니다. 모든 처리가 클라이언트에서 진행되어 민감한 페이로드도 외부로 전송되지 않습니다.

## 기능

- 들여쓰기 / 압축(minify) / 정렬(키 알파벳)
- JSON Schema 검증과 에러 위치 표시
- 두 JSON 간 시각적 diff (구조적 비교)
- 대용량(100MB+) 가상 스크롤 트리 뷰
- JSONPath / jq 표현식 검색

## API 응답 다듬기 예시

\`\`\`bash
curl -s https://api.example.com/users | json-formatter --sort
\`\`\`

| 모드 | 단축키 | 용도 |
|---|---|---|
| Format | \`Ctrl+Shift+F\` | 보기 좋게 |
| Minify | \`Ctrl+Shift+M\` | 전송용 압축 |
| Diff | \`Ctrl+D\` | 두 페이로드 비교 |

> 모든 데이터는 브라우저 안에서만 처리됩니다 — 서버로 절대 전송하지 않습니다.`,
      thumbnailUrl: "/seed/json-formatter.svg",
      tags: ["json", "developer-tools", "formatter", "diff"],
      published: true,
      categoryId: categoryMap["developer-tools"],
      links: [
        { label: "프로젝트 열기", url: "https://github.com/example/json-formatter", sortOrder: 0 },
      ],
    },
    // NSPACE 카드의 thumbnail은 자체 작성 SVG 일러스트(/seed/nspace.svg)를 사용한다.
    // 라이센스 안전 — 외부 사이트 자산 의존성 없음.
    // 만약 NSPACE 운영자로부터 실제 제품 이미지 사용 허가를 받으면 nspace.jpg 등으로
    // 교체 가능 (이전 버전: git history c800290 참조).
    {
      slug: "nspace",
      title: "NSPACE",
      summary:
        "건축 도면에 특화된 파일 기반 클라우드 협업 플랫폼. 프로젝트·이슈 기반 작업, 도면 직접 마크업, HTML5 보안과 N-스크린 지원.",
      description: `**NSPACE**(Network Space)는 건축 프로젝트의 계획부터 완성까지 전 과정을 지원하는 도면 특화 클라우드 협업 플랫폼입니다. 도면 위에 직접 의견을 남기고, 채널·프로젝트 단위 권한과 버전 관리를 통해 팀이 한 자리에서 협업할 수 있게 해줍니다.

## 핵심 기능

- 대용량 파일 저장과 프로젝트·폴더 단위 관리
- 파일 버전 관리 + 체크인 / 체크아웃
- 파일·폴더·메타데이터 통합 검색
- 다운로드 기간·횟수·비밀번호로 통제되는 파일 공유
- 실시간 알림과 채널 기반 권한 부여
- HTML5 기반 보안 + N-스크린(다중 디바이스) 지원

## 대상

건축·설계 업무를 수행하는 팀과 조직. 도면 검토 사이클이 길고 협업 인원이 흩어져 있는 프로젝트에 특히 유효합니다.

## 문의

- 전화 \`+82 (02) 6365-0201\`
- 이메일 \`nspace@nspace24.com\`

> "도면이 자료실 안에 갇히지 않고 협업의 중심이 되도록" — 서비스 핵심 가치.`,
      thumbnailUrl: "/seed/nspace.svg",
      tags: ["도면", "클라우드협업", "건축", "보안", "n-screen"],
      published: true,
      categoryId: categoryMap["collaboration"],
      // NSPACE: 공식 사이트 + 문의 두 링크 시연 (다중 링크 기능 데모)
      links: [
        { label: "공식 사이트", url: "https://nspace24.com/", sortOrder: 0 },
        { label: "문의", url: "https://nspace24.com/", sortOrder: 1 },
      ],
    },
    {
      slug: "color-palette-studio",
      title: "Color Palette Studio",
      summary:
        "이미지·키워드에서 조화로운 색상 팔레트를 추출·생성하고 CSS/Tailwind/Figma 토큰으로 내보내는 디자인 도구.",
      description: `**🎨 Color Palette Studio**는 디자이너와 개발자가 일관된 색 시스템을 빠르게 만들 수 있도록 돕는 팔레트 도구입니다.

## ✨ 주요 기능

- 이미지 업로드 시 지배 색상 자동 추출
- 명도·채도 기반 보조/강조 색 자동 제안
- WCAG 대비비(AA/AAA) 실시간 검사
- CSS 변수 / Tailwind config / Figma 토큰 내보내기

## 🚀 사용 방법

1. 기준 색 또는 이미지를 업로드합니다.
2. 생성된 팔레트에서 색을 조정합니다.
3. 원하는 형식으로 내보냅니다.

> 접근성 검사를 통과한 색 조합만 손쉽게 선별할 수 있습니다.`,
      thumbnailUrl: null,
      tags: ["color", "design", "palette", "css", "accessibility"],
      published: true,
      categoryId: categoryMap["graphics-3d"],
      links: [
        { label: "프로젝트 열기", url: "https://github.com/example/color-palette-studio", sortOrder: 0 },
      ],
    },
    {
      slug: "api-mock-server",
      title: "API Mock Server",
      summary:
        "OpenAPI 스펙만으로 즉시 가짜 REST API 서버를 띄워 프론트엔드 개발·테스트를 가속하는 목 서버.",
      description: `**🛠️ API Mock Server**는 백엔드가 준비되기 전에도 실제와 유사한 응답으로 프론트엔드를 개발할 수 있게 해주는 도구입니다.

## ✨ 주요 기능

- OpenAPI(Swagger) 스펙 import로 엔드포인트 자동 생성
- 지연·오류·랜덤 응답 시뮬레이션
- 시나리오별 응답 프리셋 저장
- CORS·인증 헤더 모킹

## 🚀 사용 방법

1. OpenAPI 스펙(yaml/json)을 불러옵니다.
2. 엔드포인트별 응답을 커스터마이즈합니다.
3. 로컬 포트로 목 서버를 실행합니다.

\`\`\`bash
npx api-mock-server --spec openapi.yaml --port 4000
\`\`\`

> 네트워크 지연·5xx 오류를 주입해 엣지 케이스를 미리 검증하세요.`,
      thumbnailUrl: null,
      tags: ["api", "mock", "openapi", "testing", "developer-tools"],
      published: true,
      categoryId: categoryMap["developer-tools"],
      links: [
        { label: "프로젝트 열기", url: "https://github.com/example/api-mock-server", sortOrder: 0 },
      ],
    },
    {
      slug: "focus-timer",
      title: "Focus Timer",
      summary:
        "포모도로 기반 집중 타이머. 작업·휴식 사이클 자동화, 방해 차단, 일별 집중 통계 제공.",
      description: `**⚡ Focus Timer**는 포모도로 기법으로 깊은 집중을 돕는 가벼운 타이머입니다.

## ✨ 주요 기능

- 작업/휴식 사이클 자동 전환
- 집중 중 알림·사이트 방해 차단
- 일별·주별 집중 시간 통계
- 작업 태그별 시간 기록

## 🚀 사용 방법

1. 집중할 작업과 사이클 길이를 설정합니다.
2. 시작을 누르고 작업에 몰입합니다.
3. 통계에서 집중 패턴을 확인합니다.

> "큰 일도 25분 단위로 쪼개면 시작이 쉬워집니다."`,
      thumbnailUrl: null,
      tags: ["pomodoro", "productivity", "timer", "focus"],
      published: true,
      categoryId: categoryMap["productivity"],
      links: [
        { label: "프로젝트 열기", url: "https://github.com/example/focus-timer", sortOrder: 0 },
      ],
    },
  ];

  for (const sol of solutions) {
    // 재시드 시 썸네일·설명·태그·createdById 변경이 즉시 반영되도록 update에도 모든 필드 포함
    // createdById: 시드 솔루션은 모두 시드 admin이 등록한 것으로 backfill
    // links: 기존 전체 삭제 후 재생성 — 멱등 보장
    const { slug, links, ...updatable } = sol;
    const result = await prisma.solution.upsert({
      where: { slug },
      update: {
        ...updatable,
        createdById: admin.id,
        links: { deleteMany: {}, create: links },
      },
      create: {
        ...updatable,
        slug,
        createdById: admin.id,
        links: { create: links },
      },
    });
    console.log(`솔루션 upsert: ${result.slug} (${result.id})`);
  }

  // SolutionAsset 시드 — nspace 솔루션에 추가 스크린샷 2건 (D3 데모용)
  // 신규 SVG를 만들지 않고 기존 시드 SVG 재사용 (BACKLOG §1.2 지침)
  const nspace = await prisma.solution.findUnique({ where: { slug: "nspace" } });
  if (nspace) {
    // 기존 asset을 모두 정리한 뒤 upsert — 재시드 멱등 보장
    await prisma.solutionAsset.deleteMany({ where: { solutionId: nspace.id } });

    const assetDefs = [
      {
        solutionId: nspace.id,
        url: "/seed/3d-planner.svg",
        caption: "도면 평면도",
        sortOrder: 0,
      },
      {
        solutionId: nspace.id,
        url: "/seed/diagram-studio.svg",
        caption: "이슈 핀 예시",
        sortOrder: 1,
      },
    ];

    for (const asset of assetDefs) {
      await prisma.solutionAsset.create({ data: asset });
      console.log(`SolutionAsset 생성: ${asset.caption} (${asset.url})`);
    }
  }

  // 별점·댓글 시드 (ADR-0020) — 시드 admin이 일부 솔루션에 작성. 멱등(삭제 후 생성).
  const ratingSeed: Record<string, number> = {
    "3d-planner": 5,
    "kanban-lite": 4,
    "diagram-studio": 5,
    "json-formatter": 4,
  };
  const commentSeed: Record<string, string[]> = {
    "3d-planner": [
      "브라우저에서 바로 3D 배치가 되는 게 인상적입니다.",
      "GLTF 익스포트 품질이 좋네요.",
    ],
    "kanban-lite": ["가볍고 빠릅니다. 단축키만으로 충분히 쓸 만해요."],
  };

  for (const [slug, score] of Object.entries(ratingSeed)) {
    const sol = await prisma.solution.findUnique({ where: { slug }, select: { id: true } });
    if (!sol) continue;
    await prisma.solutionRating.deleteMany({
      where: { solutionId: sol.id, adminUserId: admin.id },
    });
    await prisma.solutionRating.create({
      data: { solutionId: sol.id, adminUserId: admin.id, score },
    });
  }

  for (const [slug, contents] of Object.entries(commentSeed)) {
    const sol = await prisma.solution.findUnique({ where: { slug }, select: { id: true } });
    if (!sol) continue;
    // deleteMany는 답글(parentId 있는 행)도 함께 제거 — 재시드 멱등
    await prisma.solutionComment.deleteMany({
      where: { solutionId: sol.id, adminUserId: admin.id },
    });
    let firstId: string | null = null;
    for (const content of contents) {
      const created = await prisma.solutionComment.create({
        data: { solutionId: sol.id, adminUserId: admin.id, content },
        select: { id: true },
      });
      if (firstId === null) firstId = created.id;
    }
    // 3d-planner 첫 댓글에 샘플 답글 1건 (대댓글 데모)
    if (slug === "3d-planner" && firstId) {
      await prisma.solutionComment.create({
        data: {
          solutionId: sol.id,
          adminUserId: admin.id,
          content: "감사합니다! GLTF 외에 OBJ도 지원 예정입니다.",
          parentId: firstId,
        },
      });
    }
  }

  console.log(`시드 완료: 관리자 1명, 솔루션 ${solutions.length}건, asset ${nspace ? 2 : 0}건, 별점/댓글 포함`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
