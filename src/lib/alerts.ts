// src/lib/alerts.ts
// 알림 채널 추상화 — 로그인 실패 임계 초과 등 보안 이벤트 알림 (M2-8)
// 현재 구현: ConsoleAlertChannel (기본) + SlackWebhookChannel (env 설정 시 활성)
import { logger } from "./logger";

/** 알림 메시지 형식 */
export interface AlertMessage {
  title: string;
  body: string;
  level: "info" | "warn" | "error";
}

/** 알림 채널 인터페이스 — 외부 채널(Slack/이메일 등) 확장 기반 */
export interface AlertChannel {
  send(message: AlertMessage): Promise<void>;
}

/** 기본 콘솔 알림 채널 — pino warn 레벨로 출력 */
class ConsoleAlertChannel implements AlertChannel {
  async send(msg: AlertMessage): Promise<void> {
    logger.warn({ kind: "alert", ...msg });
  }
}

/**
 * Slack incoming webhook 채널.
 * `SLACK_WEBHOOK_URL` 환경변수가 설정된 경우에만 인스턴스 생성됨.
 */
class SlackWebhookChannel implements AlertChannel {
  constructor(private readonly webhookUrl: string) {}

  async send(msg: AlertMessage): Promise<void> {
    try {
      await fetch(this.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: `*[${msg.level.toUpperCase()}] ${msg.title}*\n${msg.body}`,
        }),
      });
    } catch (err) {
      // Slack 전송 실패는 앱 흐름에 영향 없음 — 로그만 남김
      logger.error({ err, op: "alert.slack" }, "Slack 알림 전송 실패");
    }
  }
}

/**
 * 다중 채널 fan-out 채널.
 * 모든 채널에 병렬로 전송하며, 일부 실패해도 다른 채널에 영향 없음.
 */
class MultiChannel implements AlertChannel {
  constructor(private readonly channels: AlertChannel[]) {}

  async send(msg: AlertMessage): Promise<void> {
    await Promise.allSettled(this.channels.map((c) => c.send(msg)));
  }
}

// 싱글턴 인스턴스 (process 재시작 시까지 채널 구성 고정)
let _alerts: AlertChannel | null = null;

/**
 * 현재 환경에 맞는 알림 채널을 반환한다.
 * - 항상 ConsoleAlertChannel 포함.
 * - SLACK_WEBHOOK_URL 환경변수가 있으면 SlackWebhookChannel 추가.
 */
export function getAlertChannel(): AlertChannel {
  if (_alerts) return _alerts;

  const channels: AlertChannel[] = [new ConsoleAlertChannel()];

  if (process.env.SLACK_WEBHOOK_URL) {
    channels.push(new SlackWebhookChannel(process.env.SLACK_WEBHOOK_URL));
  }

  _alerts = channels.length > 1 ? new MultiChannel(channels) : channels[0];
  return _alerts;
}

/**
 * 테스트 목적으로 싱글턴 채널을 리셋하는 헬퍼.
 * 프로덕션 코드에서는 호출 금지.
 */
export function _resetAlertChannel(): void {
  _alerts = null;
}
