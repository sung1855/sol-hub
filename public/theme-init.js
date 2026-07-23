// FOUC 방지 테마 초기화 — 파싱 즉시 실행하여 <html>.dark 클래스를 선결정 (DESIGN_SYSTEM §1.3, ADR-0013).
// React 19는 컴포넌트 트리의 인라인 <script>(dangerouslySetInnerHTML)를 클라이언트 렌더 시
// 실행하지 못한다고 경고하므로, 외부 동일 출처 스크립트로 분리한다(<head>에서 render-blocking 실행).
(function () {
  try {
    var t = localStorage.getItem("sol-hub-theme") || "system";
    var d =
      t === "dark" ||
      (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", d);
  } catch {
    // localStorage 접근 불가 등 — 무시 (기본 라이트)
  }
})();
