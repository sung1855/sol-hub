// src/lib/storage/index.ts
// ADR-0015: 이미지 저장소 드라이버 팩토리 — STORAGE_DRIVER 환경 변수로 어댑터 선택
// 싱글턴 패턴: 어댑터 인스턴스는 프로세스 수명 동안 1회만 생성
import type { ImageStorage } from "./types";
import { LocalDiskStorage } from "./localDisk";

// 어댑터 싱글턴 — 초기화 이후 재사용
let _storage: ImageStorage | null = null;

/**
 * 환경 변수 STORAGE_DRIVER에 따라 적절한 ImageStorage 구현체를 반환한다.
 * - "local" (기본): LocalDiskStorage — public/uploads/ 에 저장
 * - "s3" / "r2": ADR-0015 §어댑터 — 운영 PaaS 결정 후 구현 예정 (현재 미구현)
 *
 * 싱글턴이므로 어댑터는 1회만 생성된다.
 * 테스트에서 어댑터를 교체해야 하는 경우: _storage를 직접 주입하거나 vi.mock 사용.
 */
export function getImageStorage(): ImageStorage {
  if (_storage) return _storage;

  const driver = process.env.STORAGE_DRIVER ?? "local";

  switch (driver) {
    case "local":
      _storage = new LocalDiskStorage();
      return _storage;

    case "s3":
    case "r2":
      // 운영 PaaS 결정 후 구현 예정 (ADR-0015 §어댑터)
      throw new Error(
        `STORAGE_DRIVER=${driver} not yet implemented (ADR-0015 §어댑터)`
      );

    default:
      throw new Error(`unknown STORAGE_DRIVER: ${driver}`);
  }
}

// 타입 및 인터페이스 re-export — 어댑터 구현체 작성 시 사용
export type { ImageStorage, StoredImage } from "./types";
export { extFromMime } from "./types";
export { LocalDiskStorage } from "./localDisk";
