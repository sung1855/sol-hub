// src/lib/storage/localDisk.ts
// ADR-0015: LocalDiskStorage — public/uploads/ 에 저장하는 로컬 어댑터
// 기존 /api/uploads/route.ts 및 uploadCleanup.ts 의 동작을 그대로 유지
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs/promises";

import type { ImageStorage, StoredImage } from "./types";

// 삭제/읽기 시 key 유효성 검증 정규식 — UUID.ext 형식만 허용 (path traversal 방어)
// 이미지(png/jpg/jpeg/webp) + 영상(mp4/webm) + 첨부파일(pdf/zip/docx/xlsx/pptx) 확장자 허용
const KEY_REGEX = /^[a-f0-9-]{36}\.(png|jpg|jpeg|webp|mp4|webm|pdf|zip|docx|xlsx|pptx)$/i;

interface LocalDiskStorageOptions {
  /** 파일을 실제로 저장할 절대 디렉터리 경로. 기본: <cwd>/public/uploads */
  baseDir?: string;
  /** next/image src에 사용될 URL prefix. 기본: /uploads/ */
  publicPath?: string;
}

export class LocalDiskStorage implements ImageStorage {
  private readonly baseDir: string;
  private readonly publicPath: string;

  constructor(options: LocalDiskStorageOptions = {}) {
    // 기본값: Next.js의 public/uploads/ 정적 서빙 경로
    this.baseDir = options.baseDir ?? path.join(process.cwd(), "public", "uploads");
    this.publicPath = options.publicPath ?? "/uploads/";
  }

  /**
   * 버퍼를 UUID 파일명으로 저장하고 StoredImage를 반환한다.
   * - UUID 파일명 생성 (예측 불가 정규화, SECURITY_NOTES §5)
   * - jail check: 조립된 경로가 baseDir 하위인지 검증
   * - mkdir -p 로 디렉터리 자동 생성
   */
  async put(input: { buffer: Buffer; mime: string; ext: string }): Promise<StoredImage> {
    const { buffer, mime, ext } = input;

    // UUID 파일명 생성 (SECURITY_NOTES §5 — 예측 불가 정규화 파일명)
    const filename = `${crypto.randomUUID()}.${ext}`;

    const filePath = path.join(this.baseDir, filename);

    // Jail check — 정규화 후 baseDir 하위인지 확인 (path traversal 방어)
    // UUID 파일명에서는 발생하지 않지만 방어적 코딩
    const resolvedPath = path.resolve(filePath);
    const resolvedDir = path.resolve(this.baseDir);
    if (!resolvedPath.startsWith(resolvedDir + path.sep)) {
      throw new Error(`[storage] path jail violation: ${filename}`);
    }

    // 디렉터리 없으면 자동 생성 후 파일 기록
    await fs.mkdir(this.baseDir, { recursive: true });
    await fs.writeFile(filePath, buffer);

    return {
      url: `${this.publicPath}${filename}`,
      key: filename,
      mime,
      size: buffer.length,
    };
  }

  /**
   * 객체 키(파일명)로 파일 내용을 읽어 Buffer로 반환한다 (다운로드용, ADR-0021).
   * - key 정규식 검증 + jail check (path traversal 방어)
   * - 키 형식 위반/경로 위반 시 throw
   */
  async read(key: string): Promise<Buffer> {
    if (!KEY_REGEX.test(key)) {
      throw new Error(`[storage] invalid key: ${key}`);
    }
    const filePath = path.join(this.baseDir, key);
    const resolvedFile = path.resolve(filePath);
    const resolvedDir = path.resolve(this.baseDir) + path.sep;
    if (!resolvedFile.startsWith(resolvedDir)) {
      throw new Error(`[storage] path jail violation: ${key}`);
    }
    return fs.readFile(filePath);
  }

  /**
   * 객체 키(파일명)로 파일을 삭제한다.
   * - key 정규식 검증: UUID.ext 형식만 허용
   * - jail check: baseDir 하위인지 재확인
   * - ENOENT는 정상 케이스 (이미 없는 파일) — throw 안 함
   */
  async delete(key: string): Promise<void> {
    // 정규식 검증 — 잘못된 key는 noop (외부 URL 등)
    if (!KEY_REGEX.test(key)) return;

    const filePath = path.join(this.baseDir, key);

    // Jail check — path traversal 방어
    const resolvedFile = path.resolve(filePath);
    const resolvedDir = path.resolve(this.baseDir) + path.sep;
    if (!resolvedFile.startsWith(resolvedDir)) return;

    try {
      await fs.unlink(filePath);
    } catch (err: unknown) {
      const nodeErr = err as NodeJS.ErrnoException;
      // ENOENT: 파일 없음 — 정상 케이스이므로 무시
      if (nodeErr.code === "ENOENT") return;
      // 그 외 에러는 호출부로 전파 (uploadCleanup에서 catch)
      throw err;
    }
  }
}
