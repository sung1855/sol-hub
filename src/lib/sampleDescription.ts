// src/lib/sampleDescription.ts
// 입력된 솔루션 정보(제목·요약·태그·카테고리)로 상세 설명(Markdown) 샘플 골격을 생성한다.
// 템플릿 기반 순수 함수 — 서버/클라 공용, LLM 미사용.

export interface SampleContext {
  title: string;
  summary: string;
  tags: string[];
  categoryName?: string | null;
}

// 대분류(카테고리) 이름 → 분류에 맞는 간단한 이모지. 미매칭/미지정은 기본값.
export function categoryEmoji(name?: string | null): string {
  if (!name) return "📦";
  const n = name.toLowerCase();
  if (/개발|developer|도구|tool|코드|code|api/.test(n)) return "🛠️";
  if (/그래픽|graphic|3d|디자인|design|이미지|image|아트|art/.test(n)) return "🎨";
  if (/생산|productiv|효율|업무/.test(n)) return "⚡";
  if (/협업|collab|커뮤니|communi|팀|team|메신저|chat/.test(n)) return "🤝";
  if (/데이터|data|분석|analy|차트|chart/.test(n)) return "📊";
  if (/보안|secur|인증|auth/.test(n)) return "🔒";
  if (/문서|doc|노트|note|메모|writing/.test(n)) return "📝";
  if (/ai|인공지능|머신|ml|llm/.test(n)) return "🤖";
  if (/교육|education|learn|학습/.test(n)) return "📚";
  if (/마케팅|marketing|광고|seo/.test(n)) return "📣";
  return "📦";
}

export function buildSampleDescription(ctx: SampleContext): string {
  const title = ctx.title.trim() || "이 프로젝트";
  const summary = ctx.summary.trim();
  const tags = (ctx.tags ?? []).map((t) => t.trim()).filter(Boolean);
  const category = ctx.categoryName?.trim();

  // 대분류에 맞는 이모지 — 개요·카테고리 라인에 사용
  const emoji = categoryEmoji(category);

  // 개요 문단 — 요약/카테고리가 있으면 반영, 없으면 안내 placeholder
  const overview = summary
    ? `**${emoji} ${title}**은(는) ${summary}`
    : `**${emoji} ${title}**은(는) (이 프로젝트가 무엇이고 어떤 문제를 해결하는지 한두 문장으로 설명하세요.)`;
  const categoryLine = category
    ? `\n\n> ${emoji} 카테고리: **${category}**`
    : "";

  const tagSection = tags.length
    ? `\n\n---\n\n## 🏷️ 관련 태그\n\n${tags.map((t) => `\`#${t}\``).join(" ")}`
    : "";

  // 상단 H1 제목/요약 중복 라인은 넣지 않는다(요약은 개요에 반영). 섹션 사이는 --- 구분선.
  return `## 📋 개요

${overview}${categoryLine}

---

## ✨ 주요 기능

- 핵심 기능 1 — 설명을 입력하세요.
- 핵심 기능 2 — 설명을 입력하세요.
- 핵심 기능 3 — 설명을 입력하세요.

---

## 🚀 사용 방법

1. 첫 번째 단계를 설명하세요.
2. 두 번째 단계를 설명하세요.
3. 세 번째 단계를 설명하세요.

---

## 💡 활용 예시

\`\`\`text
여기에 예시 코드나 사용 시나리오를 작성하세요.
\`\`\`${tagSection}
`;
}
