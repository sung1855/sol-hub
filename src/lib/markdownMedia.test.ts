// src/lib/markdownMedia.test.ts
// YouTube/영상 감지 헬퍼 단위 테스트
import { describe, it, expect } from "vitest";
import {
  getYouTubeId,
  youTubeEmbedUrl,
  youTubeWatchUrl,
  isVideoUrl,
  isAcceptedMediaFile,
  maxBytesForFile,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
} from "./markdownMedia";

describe("getYouTubeId", () => {
  it("watch?v= 형식에서 id 추출", () => {
    expect(getYouTubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ"
    );
  });

  it("추가 쿼리 파라미터가 있어도 추출", () => {
    expect(
      getYouTubeId("https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s")
    ).toBe("dQw4w9WgXcQ");
  });

  it("youtu.be 단축 URL", () => {
    expect(getYouTubeId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("embed / shorts / nocookie 형식", () => {
    expect(getYouTubeId("https://www.youtube.com/embed/dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ"
    );
    expect(getYouTubeId("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ"
    );
    expect(
      getYouTubeId("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ")
    ).toBe("dQw4w9WgXcQ");
  });

  it("YouTube 가 아니거나 잘못된 URL 은 null", () => {
    expect(getYouTubeId("https://vimeo.com/12345")).toBeNull();
    expect(getYouTubeId("not a url")).toBeNull();
    expect(getYouTubeId("https://www.youtube.com/watch?v=short")).toBeNull();
    // javascript: 등 비-http 프로토콜 차단
    expect(getYouTubeId("javascript:alert(1)//youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
  });
});

describe("youTubeEmbedUrl / youTubeWatchUrl", () => {
  it("nocookie 임베드 URL 생성", () => {
    expect(youTubeEmbedUrl("dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
    );
  });
  it("watch URL 정규화", () => {
    expect(youTubeWatchUrl("dQw4w9WgXcQ")).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    );
  });
});

describe("isVideoUrl", () => {
  it("영상 확장자 감지", () => {
    expect(isVideoUrl("/uploads/abc.mp4")).toBe(true);
    expect(isVideoUrl("/uploads/abc.webm")).toBe(true);
    expect(isVideoUrl("https://x.com/v.mov?token=1")).toBe(true);
  });
  it("이미지/기타는 false", () => {
    expect(isVideoUrl("/uploads/abc.png")).toBe(false);
    expect(isVideoUrl("https://youtube.com/watch?v=x")).toBe(false);
  });
});

describe("isAcceptedMediaFile / maxBytesForFile", () => {
  function f(type: string) {
    return new File(["x"], "n", { type });
  }
  it("이미지/영상만 허용", () => {
    expect(isAcceptedMediaFile(f("image/png"))).toBe(true);
    expect(isAcceptedMediaFile(f("video/mp4"))).toBe(true);
    expect(isAcceptedMediaFile(f("application/pdf"))).toBe(false);
  });
  it("종류별 크기 상한", () => {
    expect(maxBytesForFile(f("image/webp"))).toBe(MAX_IMAGE_BYTES);
    expect(maxBytesForFile(f("video/webm"))).toBe(MAX_VIDEO_BYTES);
    expect(maxBytesForFile(f("text/plain"))).toBe(0);
  });
});
