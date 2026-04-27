/**
 * 문자열을 지정한 최대 길이로 잘라내고 말줄임표를 붙인다.
 * max가 0 이하이면 빈 문자열 반환.
 */
export function truncate(str: string, max: number): string {
  if (max <= 0) return "";
  if (str.length <= max) return str;
  return str.slice(0, max) + "…";
}

/**
 * 슬러그 후보 문자열을 소문자 + 하이픈 형식으로 변환한다.
 * 예: "Hello World" → "hello-world"
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/[^\w-]/g, "")
    .replace(/--+/g, "-");
}
