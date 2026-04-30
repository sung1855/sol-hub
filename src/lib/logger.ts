// src/lib/logger.ts
// 구조화 로거 — pino JSON 라인 출력 (M2-8)
// pino-pretty/transport 사용 금지 — dev에서도 JSON 라인 그대로 출력 (과제 제약)
import pino from "pino";

// 환경별 로그 레벨 결정
const level =
  process.env.LOG_LEVEL ??
  (process.env.NODE_ENV === "production" ? "info" : "debug");

/**
 * 애플리케이션 기본 로거.
 * 프로덕션: JSON 라인 → PaaS 로그 수집기로 직행.
 * 개발: JSON 라인 (pino-pretty 불필요, 과제 제약).
 */
export const logger = pino({
  level,
  // ISO 형식 타임스탬프 — 검색/필터 친화적
  timestamp: pino.stdTimeFunctions.isoTime,
  // PII / 시크릿 자동 마스킹 — 비밀번호·해시·토큰 로그 노출 방지 (SECURITY_NOTES §7.2)
  redact: {
    paths: [
      "password",
      "passwordHash",
      "token",
      "secret",
      "*.password",
      "*.passwordHash",
      "*.token",
    ],
    remove: true,
  },
});

/**
 * 감사 로그 전용 헬퍼.
 * 기존 `console.log("[audit] ISO <event> k=v")` 패턴을 구조화된 JSON 필드로 통일.
 *
 * @param event  감사 이벤트 식별자 (예: "auth.login.success")
 * @param data   추가 컨텍스트 (민감 정보 제외 — redact가 방어선이지만 선제적 제외 권장)
 */
export function audit(event: string, data: Record<string, unknown> = {}): void {
  logger.info({ kind: "audit", event, ...data });
}
