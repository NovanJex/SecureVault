// otp.ts — TOTP 密钥解析与归一化（粘贴输入、KDBX 导入共用）

/**
 * 从任意输入提取 Base32 密钥：
 * - otpauth://totp/... URI → 取 secret= 参数（若带 encoder=steam 则保留 steam:// 前缀）
 * - steam://<secret> URI → 保留 steam:// 前缀并归一化密钥
 * - 纯密钥文本 → 归一化返回
 * - 含 :// 但无法识别的 URI（如 otpauth://hotp/...）→ undefined
 */
export function extractOtpSecret(raw: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();

  if (/^steam:\/\//i.test(trimmed)) {
    const norm = normalizeOtpSecret(trimmed.slice(8));
    return norm ? `steam://${norm}` : undefined;
  }

  if (/^otpauth:\/\//i.test(trimmed)) {
    if (/^otpauth:\/\/hotp\//i.test(trimmed)) return undefined; // 暂仅支持 TOTP
    const m = trimmed.match(/[?&]secret=([^&]+)/i);
    if (!m) return undefined; // URI 无 secret 参数 → 不存
    let value = m[1];
    try { value = decodeURIComponent(value); } catch { /* 非编码字符原样使用 */ }
    const norm = normalizeOtpSecret(value);
    if (!norm) return undefined;
    const isSteam = /[?&]encoder=steam(?:&|$)/i.test(trimmed);
    return isSteam ? `steam://${norm}` : norm;
  }

  if (trimmed.includes("://")) return undefined; // 其他协议 URI 不作为密钥
  return normalizeOtpSecret(trimmed) || undefined;
}

/**
 * Base32 密钥归一化：去空格/连字符/padding、转大写（兼容各站点展示格式）
 * 与 Rust 端 normalize_totp_secret 保持一致
 */
export function normalizeOtpSecret(secret: string): string {
  return (secret || "").trim().toUpperCase().replace(/[\s-]/g, "").replace(/=+$/, "");
}
