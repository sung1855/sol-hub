// src/lib/basePath.ts
// 서브패스 배포 지원 — NEXT_PUBLIC_BASE_PATH (예: "/sol-hub")
// Next.js basePath 설정과 동일 값을 코드 측에서 참조하기 위한 헬퍼.
// Link/router.push/redirect()는 Next.js가 자동 prefix하지만,
// fetch("/api/...")와 NextResponse.redirect 등 일부 경로는 수동 prefix 필요.

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

// 절대경로(/로 시작)에만 prefix 추가. 빈값일 땐 원본 반환 (로컬 dev 호환).
export function withBase(path: string): string {
  if (!path.startsWith("/")) return path;
  return `${BASE_PATH}${path}`;
}
