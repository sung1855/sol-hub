// src/lib/uploadCleanup.ts
// 업로드 파일 정리 유틸리티 — Solution 삭제 또는 썸네일 교체 시 로컬 파일 삭제
// ADR-0015: 직접 fs.unlink 대신 getImageStorage().delete(key) 사용
import { getImageStorage } from "@/lib/storage";
import { audit, logger } from "@/lib/logger";

// /uploads/<uuid>.<ext> 패턴만 허용 — 외부 URL, 잘못된 경로 차단
// 이미지 + 영상 + 첨부파일(pdf/zip/docx/xlsx/pptx) 확장자 허용 (ADR-0021)
const UPLOAD_PATH_REGEX =
  /^\/uploads\/([a-f0-9-]{36})\.(png|jpg|jpeg|webp|mp4|webm|pdf|zip|docx|xlsx|pptx)$/i;

/**
 * 업로드된 이미지를 URL로부터 안전하게 삭제한다.
 *
 * - null / undefined / 빈 문자열 → 즉시 return (삭제 없음)
 * - 외부 URL 또는 패턴 불일치 → return (삭제 없음)
 * - /uploads/ prefix 제거 후 key 추출 → getImageStorage().delete(key) 위임
 * - ENOENT는 정상 케이스로 처리 (이미 없는 파일)
 * - 다른 에러는 console.error 후 return — 호출부 흐름 유지
 *
 * @param url - Solution.thumbnailUrl 값 (예: /uploads/<uuid>.png)
 */
export async function deleteUploadFile(
  url: string | null | undefined
): Promise<void> {
  // null/undefined/빈 문자열은 삭제 대상 없음
  if (!url) return;

  // 정규식으로 /uploads/<uuid>.<ext> 형식 검증
  const match = UPLOAD_PATH_REGEX.exec(url);
  if (!match) return;

  // URL에서 /uploads/ prefix 제거하여 key 추출 (예: "<uuid>.ext")
  // 정규식이 통과했으므로 /uploads/ prefix가 반드시 존재함
  const key = url.slice("/uploads/".length);

  try {
    // ADR-0015: 어댑터에 삭제 위임 — 어댑터가 jail check + unlink 담당
    await getImageStorage().delete(key);
    // 감사 로그 — 삭제 성공 (ENOENT는 어댑터가 throw 없이 무시)
    audit("upload.cleanup", { url, key, result: "ok" });
  } catch (err: unknown) {
    const nodeErr = err as NodeJS.ErrnoException;
    if (nodeErr.code === "ENOENT") {
      // 파일이 이미 없는 경우 — 정상 처리
      // (LocalDiskStorage.delete는 ENOENT를 throw하지 않고 무시하지만 방어적 처리)
      audit("upload.cleanup", { url, key, result: "missing" });
    } else {
      // 기타 에러 — 호출부 흐름 깨지지 않도록 로그만 남김
      logger.error(
        { err, op: "upload.cleanup", url, key, result: "error", code: nodeErr.code ?? "unknown" },
        "업로드 파일 정리 실패"
      );
    }
  }
}
