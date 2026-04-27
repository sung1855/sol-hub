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
  const solutions = [
    {
      slug: "3d-planner",
      title: "3D Planner",
      summary: "웹 브라우저에서 바로 실행되는 3D 공간 배치 계획 도구입니다.",
      description:
        "**3D Planner**는 Three.js 기반의 인터랙티브 3D 공간 배치 도구입니다. 가구·장비를 드래그 앤 드롭으로 배치하고 실시간 3D 뷰로 결과를 확인할 수 있습니다.",
      externalUrl: "https://github.com/example/3d-planner",
      tags: ["3d", "threejs", "planner", "interactive"],
      published: true,
    },
    {
      slug: "kanban-lite",
      title: "Kanban Lite",
      summary: "가볍고 빠른 칸반 보드. 드래그 앤 드롭으로 태스크를 관리하세요.",
      description:
        "**Kanban Lite**는 불필요한 기능을 걷어낸 미니멀 칸반 보드입니다. React DnD로 구현된 매끄러운 드래그 앤 드롭과 로컬스토리지 자동 저장을 지원합니다.",
      externalUrl: "https://github.com/example/kanban-lite",
      tags: ["kanban", "react", "dnd", "productivity"],
      published: true,
    },
    {
      slug: "diagram-studio",
      title: "Diagram Studio",
      summary: "플로우차트·ERD·시퀀스 다이어그램을 코드로 그리는 온라인 에디터.",
      description:
        "**Diagram Studio**는 Mermaid.js를 기반으로 텍스트 코드를 실시간으로 다이어그램으로 변환해주는 웹 에디터입니다. ERD, 플로우차트, 시퀀스 다이어그램을 지원합니다.",
      externalUrl: "https://github.com/example/diagram-studio",
      tags: ["diagram", "mermaid", "erd", "flowchart"],
      published: true,
    },
  ];

  for (const sol of solutions) {
    const result = await prisma.solution.upsert({
      where: { slug: sol.slug },
      update: {},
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
