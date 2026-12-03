// dateUtils.ts — 到期日期语义统一（列表徽标 / 详情徽标 / 审计统计共用）

import { formatDateLocalized } from "../i18n";

/** 严格解析 YYYY-MM-DD 的当天 23:59:59.999 本地时间戳（拒绝如 2026-02-30 的静默滚月） */
function parseExpiryEndMs(expiresAt?: string): number {
  if (!expiresAt) return NaN;
  const m = expiresAt.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return NaN;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const dt = new Date(year, month - 1, day, 23, 59, 59, 999);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return NaN;
  }
  return dt.getTime();
}

/** 到期判定：到期日当天 23:59:59.999 之前视为未过期 */
export function isExpired(expiresAt?: string): boolean {
  const t = parseExpiryEndMs(expiresAt);
  return Number.isFinite(t) && t < Date.now();
}

/**
 * 距到期天数：
 * - 已过期（含当天已过完）→ 负数或 0 以下
 * - 未来 N 天 → 1..N
 * 用 floor 语义避免 -0：过期后立即返回负值
 */
export function daysUntilExpiry(expiresAt: string): number {
  const end = parseExpiryEndMs(expiresAt);
  if (!Number.isFinite(end)) return Infinity;
  const diff = end - Date.now();
  // 已过期（或正好到期瞬间）→ 用 floor 保证返回负值而非 -0
  if (diff <= 0) return Math.floor(diff / 86400000);
  return Math.ceil(diff / 86400000);
}

/** 展示格式（跟随语言）：2026-08-27 → 2026年8月27日 / Aug 27, 2026 */
export function formatDateCn(dateStr: string): string {
  return formatDateLocalized(dateStr);
}
