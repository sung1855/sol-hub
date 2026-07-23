// src/components/StarRating.test.tsx
// StarRating 위젯 단위 테스트 (ADR-0020) — 클릭/hover/키보드/읽기전용
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { StarRating } from "./StarRating";

describe("StarRating — 인터랙티브", () => {
  it("별 5개를 radio 버튼으로 렌더한다", () => {
    render(<StarRating value={0} onChange={vi.fn()} />);
    expect(screen.getAllByRole("radio")).toHaveLength(5);
  });

  it("별 클릭 시 onChange가 해당 점수로 호출된다", () => {
    const onChange = vi.fn();
    render(<StarRating value={0} onChange={onChange} />);
    fireEvent.click(screen.getByRole("radio", { name: "3점" }));
    expect(onChange).toHaveBeenCalledWith(3);
  });

  it("hover 시 해당 별까지 채워진다(fill-amber-400)", () => {
    const { container } = render(<StarRating value={0} onChange={vi.fn()} />);
    const buttons = screen.getAllByRole("radio");
    fireEvent.mouseEnter(buttons[3]); // 4번째 별 hover
    const svgs = container.querySelectorAll("button svg");
    expect(svgs[0].getAttribute("class")).toContain("fill-amber-400");
    expect(svgs[3].getAttribute("class")).toContain("fill-amber-400");
    expect(svgs[4].getAttribute("class")).not.toContain("fill-amber-400");
  });

  it("ArrowRight 키로 점수를 올린다", () => {
    const onChange = vi.fn();
    render(<StarRating value={2} onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole("radiogroup"), { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledWith(3);
  });

  it("현재 값 별은 aria-checked=true", () => {
    render(<StarRating value={4} onChange={vi.fn()} />);
    expect(screen.getByRole("radio", { name: "4점" })).toHaveAttribute(
      "aria-checked",
      "true"
    );
  });
});

describe("StarRating — 읽기전용", () => {
  it("readOnly는 버튼이 없고 평균을 aria-label로 노출한다", () => {
    render(<StarRating value={4.5} readOnly />);
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.getByRole("img")).toHaveAttribute(
      "aria-label",
      expect.stringContaining("4.5")
    );
  });

  it("readOnly는 반올림하여 별을 채운다 (4.5 → 5칸 중 5)", () => {
    const { container } = render(<StarRating value={4.5} readOnly />);
    const svgs = container.querySelectorAll("svg");
    // 4.5 반올림 = 5 → 5개 모두 채움
    expect(
      Array.from(svgs).filter((s) =>
        s.getAttribute("class")?.includes("fill-amber-400")
      )
    ).toHaveLength(5);
  });
});
