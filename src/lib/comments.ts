// src/lib/comments.ts
// 댓글 관련 공유 상수 (ADR-0020).
// 서버 컴포넌트(상세 페이지)와 클라이언트 컴포넌트(CommentSection)가 함께 import 하므로
// "use client" 모듈이 아닌 일반 모듈에 둔다 — 클라이언트 모듈의 값은 서버에서
// client-reference(함수)로 직렬화되어 실제 값을 쓸 수 없기 때문.

// 상세 화면에서 한 번에 표시할 댓글 수 (초기 로드 + "더 보기" 단위)
export const COMMENTS_PAGE_SIZE = 10;
