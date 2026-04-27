// src/lib/uploadCleanup.ts
// 업로드 파일 정리 유틸리티 — Solution 삭제 또는 썸네일 교체 시 로컬 파일 삭제
import fs from "node:fs/promises";
import path from "node:path";

// /uploads/<uuid>.<ext> 패턴만 허용 — 외부 URL, 잘못된 경로 차단
const UPLOAD_PATH_REGEX = /^\/uploads\/([a-f0-9-]{36})\.(png|jpg|jpeg|webp)$/i;

/**
 * 로컬 uploads 디렉터리의 파일을 안전하게 삭제한다.
 *
 * - null / undefined / 빈 문자열 → 즉시 return (삭제 없음)
 * - 외부 URL 또는 패턴 불일치 → return (삭제 없음)
 * - 경로 traversal jail check 통과 후 fs.unlink 실행
 * - ENOENT는 정상 케이스로 처리 (이미 없는 파일)
 * - 다른 에러는 console.error 후 return — 호출부 흐름 유지
 */
export async function deleteUploadFile(
  url: string | null | undefined
): Promise<void> {
  // null/undefined/빈 문자열은 삭제 대상 없음
  if (!url) return;

  // 정규식으로 /uploads/<uuid>.<ext> 형식 검증
  const match = UPLOAD_PATH_REGEX.exec(url);
  if (!match) return;

  // 파일명만 추출 — 정규식이 통과했으므로 path.basename 불필요하지만 방어적으로 사용
  const filename = path.basename(url);

  // 절대 경로 조립
  const uploadsDir = path.join(process.cwd(), "public", "uploads");
  const filePath = path.join(uploadsDir, filename);

  // jail check: 조립된 경로가 uploadsDir 하위인지 재확인 (path traversal 방어)
  const resolvedFile = path.resolve(filePath);
  const resolvedDir = path.resolve(uploadsDir) + path.sep;
  if (!resolvedFile.startsWith(resolvedDir)) {
    // 경로 이탈 — 절대 삭제 금지
    return;
  }

  try {
    await fs.unlink(filePath);
    // 감사 로그 — 삭제 성공
    console.log(
      `[audit] ${new Date().toISOString()} upload.cleanup url=${url} result=ok`
    );
  } catch (err: unknown) {
    const nodeErr = err as NodeJS.ErrnoException;
    if (nodeErr.code === "ENOENT") {
      // 파일이 이미 없는 경우 — 정상 처리
      console.log(
        `[audit] ${new Date().toISOString()} upload.cleanup url=${url} result=missing`
      );
    } else {
      // 기타 에러 — 호출부 흐름 깨지지 않도록 로그만 남김
      console.error(
        `[audit] ${new Date().toISOString()} upload.cleanup url=${url} result=error code=${nodeErr.code ?? "unknown"}`
      );
    }
  }
}
