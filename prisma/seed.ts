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
  const passwordHash = await bcrypt.hash("change-me", 12);
  const admin = await prisma.adminUser.upsert({
    where: { email: "admin@example.com" },
    // 재시드 시 항상 최신 해시(cost 12)로 갱신되도록 update에도 passwordHash 포함
    update: { passwordHash },
    create: {
      email: "admin@example.com",
      passwordHash,
    },
  });
  console.log(`관리자 upsert: ${admin.email}`);

  // 샘플 솔루션 3건 upsert (slug 기준)
  // 썸네일은 picsum.photos seed URL — 16:9 비율, slug별 안정(같은 seed = 같은 이미지)
  // 본문은 Markdown 렌더 데모용으로 H2/리스트/코드/링크/인용을 골고루 포함
  const solutions = [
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
      thumbnailUrl: "https://picsum.photos/seed/3d-planner/800/450",
      externalUrl: "https://github.com/example/3d-planner",
      tags: ["3d", "threejs", "planner", "interactive"],
      published: true,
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
      thumbnailUrl: "https://picsum.photos/seed/kanban-lite/800/450",
      externalUrl: "https://github.com/example/kanban-lite",
      tags: ["kanban", "react", "dnd", "productivity"],
      published: true,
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
      thumbnailUrl: "https://picsum.photos/seed/diagram-studio/800/450",
      externalUrl: "https://github.com/example/diagram-studio",
      tags: ["diagram", "mermaid", "erd", "flowchart"],
      published: true,
    },
  ];

  for (const sol of solutions) {
    // 재시드 시 썸네일·설명·태그 변경이 즉시 반영되도록 update에도 모든 필드 포함
    const { slug, ...updatable } = sol;
    const result = await prisma.solution.upsert({
      where: { slug },
      update: updatable,
      create: sol,
    });
    console.log(`솔루션 upsert: ${result.slug} (${result.id})`);
  }

  console.log("시드 완료: 관리자 1명, 솔루션 3건");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
