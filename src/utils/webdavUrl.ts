// webdavUrl.ts — WebDAV 地址规范化（与 Rust normalize_webdav_url 逻辑保持一致）
// 用户只填目录时自动补全 vault.enc，保证多端指向同一个同步文件。

/**
 * 规范化 WebDAV 地址：
 * - `.../SecureVault/` → `.../SecureVault/vault.enc`
 * - `.../SecureVault`（最后一段不含 `.`）→ `.../SecureVault/vault.enc`
 * - `https://host`（纯域名）→ `https://host/vault.enc`
 * - `.../vault.enc` → 原样返回
 */
export function normalizeWebdavUrl(url: string): string {
  const u = url.trim();
  if (!u) return "";
  if (u.endsWith("/")) return `${u}vault.enc`;
  const afterScheme = u.includes("://") ? u.split("://").slice(1).join("://") : u;
  const idx = afterScheme.indexOf("/");
  const lastSegment =
    idx === -1
      ? ""
      : (afterScheme.slice(idx).replace(/\/+$/, "").split("/").pop() || "");
  if (!lastSegment || !lastSegment.includes(".")) return `${u}/vault.enc`;
  return u;
}
