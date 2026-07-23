// src/lib/formatBytes.ts
// 바이트 크기를 사람이 읽기 쉬운 문자열로 (ADR-0021)
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, i);
  // B는 정수, 그 외는 소수 1자리(정수면 소수 생략)
  const str = i === 0 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, "");
  return `${str} ${units[i]}`;
}
