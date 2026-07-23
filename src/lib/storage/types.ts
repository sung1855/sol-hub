// src/lib/storage/types.ts
// ADR-0015: 이미지 저장소 추상화 인터페이스 및 공유 타입 정의

/**
 * 저장 완료된 이미지 메타데이터
 * url: next/image src에 그대로 사용 가능한 절대/상대 URL
 * key: 저장소 내부 객체 키 — 삭제·만료에 사용
 */
export type StoredImage = {
  url: string;
  key: string;
  mime: string;
  size: number;
};

/**
 * 이미지 저장소 추상화 인터페이스 (ADR-0015)
 * LocalDiskStorage(로컬), S3Storage, R2Storage가 이 인터페이스를 구현한다.
 * 호출부는 인터페이스에만 의존 — 어댑터 교체 시 호출부 변경 불필요.
 */
export interface ImageStorage {
  /**
   * 버퍼를 저장하고 StoredImage 메타데이터를 반환한다.
   * @param input.buffer - 이미 검증된 이미지 버퍼 (어댑터는 신뢰된 입력만 받음)
   * @param input.mime   - 검증된 MIME 타입 (image/png | image/jpeg | image/webp)
   * @param input.ext    - 검증된 확장자 (png | jpg | webp)
   */
  put(input: { buffer: Buffer; mime: string; ext: string }): Promise<StoredImage>;

  /**
   * 객체 키로 파일 내용을 Buffer로 읽는다 (다운로드용, ADR-0021).
   * 키 형식 위반/경로 위반/파일 없음 시 throw.
   * @param key - StoredImage.key 값
   */
  read(key: string): Promise<Buffer>;

  /**
   * 객체 키로 파일을 삭제한다.
   * ENOENT(파일 없음)는 정상 케이스로 무시한다.
   * @param key - StoredImage.key 값
   */
  delete(key: string): Promise<void>;
}

/**
 * MIME 타입에서 허용된 확장자를 반환하는 헬퍼
 * 화이트리스트 외의 MIME이 전달되면 "png"로 기본값 반환
 * (호출부에서 MIME 검증을 완료한 후 사용해야 함)
 */
export function extFromMime(mime: string): "png" | "jpg" | "webp" {
  const map: Record<string, "png" | "jpg" | "webp"> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
  };
  return map[mime] ?? "png";
}
