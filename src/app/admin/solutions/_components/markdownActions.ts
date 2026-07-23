// src/app/admin/solutions/_components/markdownActions.ts
// Markdown 에디터 툴바·단축키용 순수 텍스트 변형 헬퍼.
// textarea 의 (value, selectionStart, selectionEnd) 를 입력받아
// 변형된 value 와 새 selection 범위를 반환한다. DOM 의존 없음 → 단위 테스트 용이.

// 텍스트 변형 결과 — 새 value 와 적용할 selection 범위
export interface EditResult {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

/**
 * 선택 영역을 마커로 감싼다 (굵게 **, 기울임 *, 인라인코드 `, 취소선 ~~).
 * - 선택이 없으면 placeholder 를 삽입하고 그 부분을 다시 선택 상태로 반환 → 바로 덮어쓰기 가능.
 * - 선택이 있으면 감싼 텍스트 내부 전체를 선택 상태로 반환.
 */
export function wrapSelection(
  value: string,
  start: number,
  end: number,
  marker: string,
  placeholder = "텍스트"
): EditResult {
  const selected = value.slice(start, end);
  const inner = selected || placeholder;
  const next = value.slice(0, start) + marker + inner + marker + value.slice(end);
  // 내부 텍스트(마커 사이) 를 선택 상태로
  const innerStart = start + marker.length;
  return {
    value: next,
    selectionStart: innerStart,
    selectionEnd: innerStart + inner.length,
  };
}

/**
 * 선택 영역에 걸친 각 줄 맨 앞에 prefix 를 삽입한다
 * (제목 "## ", 인용 "> ", 목록 "- ", 순서목록 "1. ", 체크리스트 "- [ ] ").
 * - prefix 가 함수면 줄 번호(0-base)를 받아 동적 생성 (순서목록 1./2./3...).
 * - 선택이 없으면 커서가 위치한 한 줄에 적용.
 */
export function prefixLines(
  value: string,
  start: number,
  end: number,
  prefix: string | ((lineIndex: number) => string)
): EditResult {
  // 선택 영역을 포함하는 줄들의 시작/끝 인덱스로 확장
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  let lineEnd = value.indexOf("\n", end);
  if (lineEnd === -1) lineEnd = value.length;

  const block = value.slice(lineStart, lineEnd);
  const lines = block.split("\n");
  const prefixed = lines
    .map((line, i) => (typeof prefix === "function" ? prefix(i) : prefix) + line)
    .join("\n");

  const next = value.slice(0, lineStart) + prefixed + value.slice(lineEnd);
  return {
    value: next,
    selectionStart: lineStart,
    selectionEnd: lineStart + prefixed.length,
  };
}

/**
 * 커서 위치(또는 선택 영역)를 before/after 로 감싸 블록을 삽입한다.
 * 코드블록("```\n", "\n```"), 구분선 등 범용 삽입에 사용.
 * - 선택이 없고 placeholder 가 있으면 placeholder 를 채우고 그 부분을 선택.
 * - 선택이 있으면 감싼 내부를 선택.
 */
export function insertBlock(
  value: string,
  start: number,
  end: number,
  before: string,
  after = "",
  placeholder = ""
): EditResult {
  const selected = value.slice(start, end);
  const inner = selected || placeholder;
  const next = value.slice(0, start) + before + inner + after + value.slice(end);
  const innerStart = start + before.length;
  return {
    value: next,
    selectionStart: innerStart,
    selectionEnd: innerStart + inner.length,
  };
}

/**
 * 링크 삽입 — [텍스트](url).
 * - 선택 텍스트가 있으면 링크 라벨로 쓰고 커서를 url 자리에 둔다.
 * - 선택이 없으면 "텍스트" placeholder 를 라벨로 넣고 url 자리를 선택.
 */
export function insertLink(value: string, start: number, end: number): EditResult {
  const selected = value.slice(start, end);
  const label = selected || "텍스트";
  const urlPlaceholder = "https://";
  const token = `[${label}](${urlPlaceholder})`;
  const next = value.slice(0, start) + token + value.slice(end);
  // url placeholder 를 선택 상태로 → 바로 URL 입력 가능
  const urlStart = start + 1 + label.length + 2; // "[" + label + "]("
  return {
    value: next,
    selectionStart: urlStart,
    selectionEnd: urlStart + urlPlaceholder.length,
  };
}

/**
 * 표 템플릿 삽입 — 커서 위치에 GFM 표 골격을 넣는다.
 * 앞에 빈 줄이 없으면 줄바꿈을 보장해 표가 정상 렌더되도록 한다.
 */
export function insertTable(value: string, start: number, end: number): EditResult {
  const template =
    "| 제목1 | 제목2 |\n| --- | --- |\n| 내용1 | 내용2 |\n";
  // 직전 문자가 줄바꿈/문서시작이 아니면 개행 추가
  const needsLeadingNewline = start > 0 && value[start - 1] !== "\n";
  const before = needsLeadingNewline ? "\n" + template : template;
  const next = value.slice(0, start) + before + value.slice(end);
  const pos = start + before.length;
  return { value: next, selectionStart: pos, selectionEnd: pos };
}

/**
 * 이미지 Markdown 토큰을 커서 위치에 삽입한다 (업로드 완료 후 호출).
 * 커서는 삽입된 토큰 끝으로 이동.
 */
export function insertImage(
  value: string,
  start: number,
  end: number,
  url: string
): EditResult {
  const token = `![](${url})`;
  const next = value.slice(0, start) + token + value.slice(end);
  const pos = start + token.length;
  return { value: next, selectionStart: pos, selectionEnd: pos };
}
