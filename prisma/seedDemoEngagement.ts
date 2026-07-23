// prisma/seedDemoEngagement.ts (일회성 데모 데이터)
// 프로젝트별로 임의의 평점·댓글을 생성한다.
// - 평점: 무작위 관리자 표본 × 점수(3~5 가중). (solutionId, adminUserId) 유니크 → skipDuplicates
// - 댓글: 무작위 관리자 작성, 한국어 코멘트 풀에서 선택 (최상위 댓글)
// 실행: npx dotenv -e .env.local -- tsx prisma/seedDemoEngagement.ts
// 주의: 댓글은 누적 생성(재실행 시 더 추가됨). 평점은 중복 방지.
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

// 점수 가중 풀 (평균 ~4)
const SCORE_POOL = [2, 3, 3, 4, 4, 4, 4, 5, 5, 5];

// 댓글 풀 (해커톤 맥락)
const COMMENTS = [
  "아이디어가 신선하네요. 실무 적용이 기대됩니다.",
  "데모 완성도가 높습니다 👍",
  "확장 가능성이 좋아 보입니다.",
  "업무 자동화 효과가 클 것 같아요.",
  "UI가 깔끔하고 직관적이라 좋네요.",
  "발표 잘 들었습니다. 인상적이었어요.",
  "폐쇄망 환경을 고려한 설계가 돋보입니다.",
  "데이터 분석 관점이 탄탄합니다.",
  "실제 도입 시 ROI가 기대됩니다.",
  "코드 품질까지 신경 쓰신 게 보이네요.",
  "사용 시나리오가 명확해서 이해가 쉬웠습니다.",
  "현업에서 바로 써보고 싶은 솔루션입니다.",
  "문제 정의가 정확하고 해결 방식이 설득력 있어요.",
  "시연 흐름이 매끄러웠습니다. 수고하셨어요!",
  "보안·운영 측면 고려가 인상적입니다.",
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function main() {
  const solutions = await prisma.solution.findMany({ select: { id: true, slug: true } });
  const admins = await prisma.adminUser.findMany({ select: { id: true } });
  const adminIds = admins.map((a) => a.id);

  let ratingTotal = 0;
  let commentTotal = 0;

  for (const sol of solutions) {
    // 평점 — 무작위 관리자 표본
    const ratingCount = Math.min(randInt(15, 45), adminIds.length);
    const raters = shuffle(adminIds).slice(0, ratingCount);
    const r = await prisma.solutionRating.createMany({
      data: raters.map((adminUserId) => ({
        solutionId: sol.id,
        adminUserId,
        score: pick(SCORE_POOL),
      })),
      skipDuplicates: true, // (solutionId, adminUserId) 유니크
    });
    ratingTotal += r.count;

    // 댓글 — 무작위 관리자 작성 (최상위)
    const commentCount = randInt(5, 12);
    const commenters = shuffle(adminIds).slice(0, commentCount);
    const c = await prisma.solutionComment.createMany({
      data: commenters.map((adminUserId) => ({
        solutionId: sol.id,
        adminUserId,
        content: pick(COMMENTS),
      })),
    });
    commentTotal += c.count;

    console.log(`  ${sol.slug}: 평점 +${r.count}, 댓글 +${c.count}`);
  }

  console.log(
    `데모 데이터 생성 완료 — 프로젝트 ${solutions.length}개 / 평점 +${ratingTotal} · 댓글 +${commentTotal}`
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
