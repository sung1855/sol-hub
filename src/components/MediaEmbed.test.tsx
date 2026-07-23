// src/components/MediaEmbed.test.tsx
// YouTubeEmbed / VideoEmbed 렌더 단위 테스트
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { YouTubeEmbed, VideoEmbed } from "./MediaEmbed";

describe("YouTubeEmbed", () => {
  it("nocookie 임베드 iframe 을 렌더한다", () => {
    const { container } = render(<YouTubeEmbed id="dQw4w9WgXcQ" />);
    const iframe = container.querySelector("iframe");
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute("src")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
    );
    // 무효 중첩(div in p) 방지를 위해 래퍼는 span 이어야 한다
    expect(container.querySelector("span")).not.toBeNull();
    expect(container.querySelector("div")).toBeNull();
  });
});

describe("VideoEmbed", () => {
  it("controls 가 있는 video 를 렌더한다", () => {
    const { container } = render(<VideoEmbed src="/uploads/clip.mp4" />);
    const video = container.querySelector("video");
    expect(video).not.toBeNull();
    expect(video?.hasAttribute("controls")).toBe(true);
    expect(video?.getAttribute("src")).toContain("/uploads/clip.mp4");
  });
});
