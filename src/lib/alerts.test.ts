// src/lib/alerts.test.ts
// AlertChannel 추상화 단위 테스트 (M2-8)
// ConsoleAlertChannel / SlackWebhookChannel / MultiChannel 동작 검증
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// logger mock — vi.mock 팩토리 내에서 함수를 직접 생성해 hoisting 문제 방지
vi.mock("./logger", () => ({
  logger: {
    warn: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
  audit: vi.fn(),
}));

// 싱글턴 리셋 헬퍼 + getAlertChannel import
import { getAlertChannel, _resetAlertChannel } from "./alerts";
import type { AlertMessage } from "./alerts";
import { logger } from "./logger";

// mock 함수 타입 단언
const mockLoggerWarn = logger.warn as ReturnType<typeof vi.fn>;
const mockLoggerError = logger.error as ReturnType<typeof vi.fn>;

// 테스트용 알림 메시지 fixture
const warnMessage: AlertMessage = {
  title: "테스트 알림",
  body: "테스트 본문",
  level: "warn",
};

describe("getAlertChannel — 환경변수 없을 때 (ConsoleAlertChannel)", () => {
  beforeEach(() => {
    // 싱글턴 리셋 — 각 테스트가 독립적인 채널 인스턴스를 받음
    _resetAlertChannel();
    vi.clearAllMocks();
    // SLACK_WEBHOOK_URL 미설정 상태 보장
    delete process.env.SLACK_WEBHOOK_URL;
  });

  it("ConsoleAlertChannel 이 기본으로 반환된다", () => {
    const channel = getAlertChannel();
    expect(channel).toBeDefined();
    expect(typeof channel.send).toBe("function");
  });

  it("send() 호출 시 logger.warn 이 호출된다", async () => {
    const channel = getAlertChannel();
    await channel.send(warnMessage);

    expect(mockLoggerWarn).toHaveBeenCalledTimes(1);
    // kind: "alert" 필드 포함 검증
    const callArg = mockLoggerWarn.mock.calls[0][0] as Record<string, unknown>;
    expect(callArg).toMatchObject({ kind: "alert", title: warnMessage.title });
  });

  it("getAlertChannel() 을 두 번 호출해도 같은 인스턴스를 반환한다 (싱글턴)", () => {
    const ch1 = getAlertChannel();
    const ch2 = getAlertChannel();
    expect(ch1).toBe(ch2);
  });
});

describe("getAlertChannel — SLACK_WEBHOOK_URL 설정 시 (MultiChannel)", () => {
  const FAKE_WEBHOOK = "https://hooks.slack.com/services/FAKE/FAKE/FAKE";

  beforeEach(() => {
    _resetAlertChannel();
    vi.clearAllMocks();
    process.env.SLACK_WEBHOOK_URL = FAKE_WEBHOOK;
  });

  afterEach(() => {
    delete process.env.SLACK_WEBHOOK_URL;
    vi.unstubAllGlobals();
  });

  it("SLACK_WEBHOOK_URL 이 있을 때 fetch 가 호출된다", async () => {
    // fetch global mock
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
    });
    vi.stubGlobal("fetch", mockFetch);

    const channel = getAlertChannel();
    await channel.send(warnMessage);

    // ConsoleAlertChannel(logger.warn) + SlackWebhookChannel(fetch) 모두 호출
    expect(mockLoggerWarn).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // fetch 호출 인자 검증
    const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(FAKE_WEBHOOK);
    expect(options.method).toBe("POST");
  });

  it("Slack fetch 가 throw 해도 send() 가 throw 하지 않는다 (에러 격리)", async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error("네트워크 오류"));
    vi.stubGlobal("fetch", mockFetch);

    const channel = getAlertChannel();

    // Slack 전송 실패해도 전체 send()가 throw 하면 안 됨
    await expect(channel.send(warnMessage)).resolves.toBeUndefined();

    // logger.error 로 실패 기록 여부 확인
    expect(mockLoggerError).toHaveBeenCalled();
  });
});
