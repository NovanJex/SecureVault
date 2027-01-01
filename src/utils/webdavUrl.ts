// webdavUrl.ts — WebDAV 地址规范化（与 Rust normalize_webdav_url 逻辑保持一致）
// 用户只填目录时自动补全 vault.enc，保证多端指向同一个同步文件。

/**
 * 规范化 WebDAV 地址：
 * - `.../SecureVault/` → `.../SecureVault/vault.enc`
 * - `.../SecureVault`（最后一段不含 `.`）→ `.../SecureVault/vault.enc`
 * - `https://host`（纯域名）→ `https://host/vault.enc`
 * - `.../vault.enc` → 原样返回
 */
export function isValidWebdavUrl(url: string): boolean {
  const u = url.trim();
  if (!u) return false;
  try {
    const parsed = new URL(u);
    if (parsed.protocol === "https:" && Boolean(parsed.hostname)) return true;
    if (parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function normalizeWebdavUrl(url: string): string {
  const u = url.trim();
  if (!u) return "";
  try {
    const parsed = new URL(u);
    const path = parsed.pathname;
    if (!path || path === "/") {
      parsed.pathname = "/vault.enc";
      return parsed.toString();
    }
    if (path.endsWith("/")) {
      parsed.pathname = `${path}vault.enc`;
      return parsed.toString();
    }
    const lastSegment = path.split("/").pop() || "";
    if (!lastSegment || !lastSegment.includes(".") || lastSegment.includes("@")) {
      parsed.pathname = `${path}/vault.enc`;
    }
    return parsed.toString();
  } catch {
    return u;
  }
}
