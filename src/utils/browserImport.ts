// browserImport.ts — 浏览器密码导入解析器
// 支持 Chrome / Edge / Firefox / 1Password / LastPass / Bitwarden / Safari 格式

import { VaultItem, ItemType } from "../types";
import { calculateStrength } from "../hooks/useSecurityAudit";
import { extractOtpSecret } from "./otp";
import { t, tf } from "../i18n";

// ============================================================
// 类型定义
// ============================================================

export type BrowserType =
  | "chrome" | "firefox"
  | "1password" | "lastpass"
  | "bitwarden-csv" | "bitwarden-json"
  | "safari" | "kdbx" | "unknown";

export interface ImportResult {
  items: VaultItem[];
  total: number;
  skipped: number;
  browserType: BrowserType;
  folderNames: string[];  // 本次导入涉及的所有文件夹名
}

// ============================================================
// CSV 解析
// ============================================================

/** 简易 CSV 解析器，处理引号包裹的字段和 UTF-8 BOM */
function parseCsv(text: string): string[][] {
  const content = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"' && currentField.length === 0) {
        inQuotes = true;
      } else if (ch === ",") {
        currentRow.push(currentField);
        currentField = "";
      } else if (ch === "\n" || (ch === "\r" && next === "\n")) {
        currentRow.push(currentField);
        if (currentRow.some(f => f.trim())) rows.push(currentRow);
        currentRow = []; currentField = "";
        if (ch === "\r") i++;
      } else if (ch === "\r") {
        currentRow.push(currentField);
        if (currentRow.some(f => f.trim())) rows.push(currentRow);
        currentRow = []; currentField = "";
      } else {
        currentField += ch;
      }
    }
  }

  currentRow.push(currentField);
  if (currentRow.some(f => f.trim())) rows.push(currentRow);

  return rows;
}

// ============================================================
// 工具函数
// ============================================================

function getDomain(url: string): string {
  const trimmed = (url || "").trim();
  if (!trimmed) return "";
  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : "https://" + trimmed;
    return new URL(candidate).hostname.replace(/^www\./i, "");
  } catch {
    return trimmed;
  }
}

function domainFromUrl(url: string): string {
  return getDomain(url) || t("未知网站");
}

function randId(): string {
  return `import-${crypto.randomUUID()}`;
}

/** 行内 field getter（preserveSpace=true 时保留密码/备注首尾空格） */
function makeGetter(row: string[], headers: string[]) {
  return (name: string, preserveSpace = false): string => {
    const idx = headers.findIndex(h => h.toLowerCase() === name.toLowerCase());
    if (idx < 0) return "";
    const val = row[idx] ?? "";
    return preserveSpace ? val : val.trim();
  };
}

// ============================================================
// 类型检测（按特异性从高到低）
// ============================================================

function detectBrowserType(headers: string[]): BrowserType {
  const lower = headers.map(h => h.toLowerCase());

  // 1. Bitwarden CSV: login_uri + login_username + login_password
  if (lower.includes("login_uri") && lower.includes("login_username") && lower.includes("login_password")) {
    return "bitwarden-csv";
  }
  // 2. Firefox: httprealm
  if (lower.includes("url") && lower.includes("username") && lower.includes("password") && lower.includes("httprealm")) {
    return "firefox";
  }
  // 3. LastPass: extra + grouping（必须在 Chrome 之前，LastPass 也有 name 列）
  if (lower.includes("url") && lower.includes("username") && lower.includes("password") && lower.includes("extra") && lower.includes("grouping")) {
    return "lastpass";
  }
  // 4. Chrome/Edge: name + url + username + password（无 extra/grouping）
  if (lower.includes("url") && lower.includes("username") && lower.includes("password") && lower.includes("name")) {
    return "chrome";
  }
  // 5. 1Password / Safari: title + url + username + password（无 name）
  if (lower.includes("url") && lower.includes("username") && lower.includes("password") && lower.includes("title") && !lower.includes("name")) {
    // Safari 导出的 CSV 表头通常是首字母大写（Title/URL/Username/Password）
    const hasSafariCase = headers.some(h => h === "Title" || h === "URL" || h === "Username" || h === "Password");
    return hasSafariCase ? "safari" : "1password";
  }
  // 6. 通用兜底
  if (lower.includes("url") && lower.includes("username") && lower.includes("password")) {
    const hasSafariCase = headers.some(h => h === "Title" || h === "URL" || h === "Username" || h === "Password");
    return hasSafariCase ? "safari" : "1password";
  }

  return "unknown";
}

// ============================================================
// 字段映射
// ============================================================

function mapChromeRow(row: string[], headers: string[]): VaultItem | null {
  const get = makeGetter(row, headers);
  const url = get("url"), username = get("username"), password = get("password", true);
  const title = get("name") || domainFromUrl(url);
  if (!url && !username && !password) return null;
  const csvNote = get("note", true);
  return {
    id: randId(), type: "login", title: title || domainFromUrl(url),
    folder: t("浏览器导入"), url, username, password,
    notes: csvNote ? tf.importFrom("Chrome/Edge", csvNote) : tf.importFrom("Chrome/Edge"),
    strength: calculateStrength(password),
    updatedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
    isFavorite: false, ignoreSecurityWarning: false,
  };
}

function mapFirefoxRow(row: string[], headers: string[]): VaultItem | null {
  const get = makeGetter(row, headers);
  const url = get("url"), username = get("username"), password = get("password", true);
  if (!url && !username && !password) return null;
  return {
    id: randId(), type: "login", title: domainFromUrl(url),
    folder: t("浏览器导入"), url, username, password,
    notes: tf.importFrom("Firefox"),
    strength: calculateStrength(password),
    updatedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
    isFavorite: false, ignoreSecurityWarning: false,
  };
}

function map1PasswordRow(row: string[], headers: string[]): VaultItem | null {
  const get = makeGetter(row, headers);
  const url = get("url"), username = get("username"), password = get("password", true);
  const title = get("title") || domainFromUrl(url);
  if (!url && !username && !password) return null;
  const csvNote = get("notes", true);
  return {
    id: randId(), type: "login", title,
    folder: t("1Password 导入"), url, username, password,
    notes: csvNote ? tf.importFrom("1Password", csvNote) : tf.importFrom("1Password"),
    strength: calculateStrength(password),
    updatedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
    isFavorite: false, ignoreSecurityWarning: false,
  };
}

function mapSafariRow(row: string[], headers: string[]): VaultItem | null {
  const get = makeGetter(row, headers);
  const url = get("url"), username = get("username"), password = get("password", true);
  const title = get("title") || domainFromUrl(url);
  if (!url && !username && !password) return null;
  const csvNote = get("notes", true);
  const otpSecret = extractOtpSecret(get("otpauth"));
  return {
    id: randId(), type: "login", title,
    folder: t("Safari 导入"), url, username, password,
    notes: csvNote ? tf.importFrom("Safari", csvNote) : tf.importFrom("Safari"),
    strength: calculateStrength(password),
    updatedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
    isFavorite: false, ignoreSecurityWarning: false,
    ...(otpSecret ? { otpSecret } : {}),
  };
}

function mapLastPassRow(row: string[], headers: string[]): VaultItem | null {
  const get = makeGetter(row, headers);
  const url = get("url"), username = get("username"), password = get("password", true);
  const title = get("name") || get("title") || domainFromUrl(url);
  if (!url && !username && !password) return null;
  const extra = get("extra", true);
  const grouping = get("grouping");
  const folder = grouping || t("LastPass 导入");
  return {
    id: randId(), type: "login", title,
    folder, url, username, password,
    notes: extra ? tf.lastPassNote(extra) : tf.importFrom("LastPass"),
    strength: calculateStrength(password),
    updatedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
    isFavorite: get("fav") === "1" || get("fav") === "true",
    ignoreSecurityWarning: false,
  };
}

function mapBitwardenCsvRow(row: string[], headers: string[]): VaultItem | null {
  const get = makeGetter(row, headers);
  const bwType = get("type").toLowerCase();
  const typeMap: Record<string, ItemType> = { note: "note", card: "card", identity: "identity" };
  const itemType: ItemType = typeMap[bwType] || "login";

  const url = get("login_uri"), username = get("login_username"), password = get("login_password", true);
  const name = get("name");
  const bwNotes = get("notes", true);
  const title = name || domainFromUrl(url);

  // 登录类要求至少有 url/username/password 之一；非登录类（备忘/卡券/身份）只要有名称或备注即保留
  if (itemType === "login") {
    if (!url && !username && !password) return null;
  } else {
    if (!name && !bwNotes) return null;
  }

  const folder = get("folder") || t("Bitwarden 导入");
  const isFavorite = get("favorite") === "1" || get("favorite") === "true";
  const otpSecret = extractOtpSecret(get("login_totp"));

  return {
    id: randId(), type: itemType, title,
    folder, url, username, password,
    notes: bwNotes ? tf.importFrom("Bitwarden", bwNotes) : tf.importFrom("Bitwarden"),
    strength: calculateStrength(password),
    updatedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
    isFavorite, ignoreSecurityWarning: false,
    ...(otpSecret ? { otpSecret } : {}),
    ...(itemType === "card" ? { cardName: name } : {}),
    ...(itemType === "identity" ? { identityName: name } : {}),
  };
}

// ============================================================
// Bitwarden JSON 解析
// ============================================================

function importBitwardenJson(jsonText: string): ImportResult {
  let data: any;
  try { data = JSON.parse(jsonText); } catch { return { items: [], total: 0, skipped: 0, browserType: "unknown", folderNames: [] }; }

  if (data?.encrypted === true) {
    throw new Error(t("暂不支持加密版 Bitwarden JSON，请在 Bitwarden 中选择导出未加密的 .json 文件"));
  }

  const rawItems: any[] = data?.items || data?.data?.items || [];
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { items: [], total: 0, skipped: 0, browserType: "bitwarden-json", folderNames: [] };
  }

  // 解析 Bitwarden 顶层 folders 映射（folderId -> folderName）
  const rawFolders: any[] = data?.folders || data?.data?.folders || [];
  const folderIdMap = new Map<string, string>();
  if (Array.isArray(rawFolders)) {
    for (const f of rawFolders) {
      if (f?.id && f?.name) folderIdMap.set(String(f.id), String(f.name));
    }
  }

  const typeMap: Record<number, ItemType> = { 1: "login", 2: "note", 3: "card", 4: "identity" };
  const items: VaultItem[] = [];
  const folderSet = new Set<string>();

  for (const item of rawItems) {
    const itemType: ItemType = typeMap[item.type] || "login";
    const login = item.login || {};
    const card = item.card || {};
    const identity = item.identity || {};
    const url = login.uris?.[0]?.uri || item.login_uri || "";
    const username = login.username || item.login_username || "";
    const password = login.password || item.login_password || "";
    const title = item.name || domainFromUrl(url);

    if (itemType === "login") {
      if (!url && !username && !password) continue;
    } else if (itemType === "card") {
      if (!item.name && !card.number && !item.notes) continue;
    } else if (itemType === "identity") {
      if (!item.name && !identity.email && !identity.firstName && !item.notes) continue;
    } else {
      if (!item.name && !item.notes) continue;
    }

    const mappedFolder = item.folderId ? folderIdMap.get(String(item.folderId)) : undefined;
    const folder = mappedFolder || item.folder || item.folderName || t("Bitwarden 导入");
    folderSet.add(folder);

    // TOTP：Bitwarden 的 login.totp（可能是 otpauth:// URI 或裸 Base32 密钥）
    const otpSecret = extractOtpSecret(login.totp || "");

    const cardExpiry = [card.expMonth, card.expYear].filter(Boolean).join("/");
    const identityFullName = [identity.firstName, identity.middleName, identity.lastName].filter(Boolean).join(" ") || item.name || "";
    const identityAddr = [identity.address1, identity.address2, identity.city, identity.state, identity.postalCode, identity.country].filter(Boolean).join(", ");

    items.push({
      id: randId(), type: itemType, title,
      folder, url, username, password,
      notes: item.notes ? tf.importFrom("Bitwarden", item.notes) : tf.importFrom("Bitwarden"),
      strength: calculateStrength(password),
      updatedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
      isFavorite: !!item.favorite,
      ignoreSecurityWarning: false,
      ...(otpSecret ? { otpSecret } : {}),
      ...(itemType === "card" ? {
        cardName: card.cardholderName || item.name || "",
        cardNumber: card.number || "",
        cardExpiry,
        cardCvv: card.code || "",
      } : {}),
      ...(itemType === "identity" ? {
        identityName: identityFullName,
        identityEmail: identity.email || "",
        identityPhone: identity.phone || "",
        identityAddress: identityAddr,
      } : {}),
    });
  }

  return { items, total: rawItems.length, skipped: rawItems.length - items.length, browserType: "bitwarden-json", folderNames: [...folderSet] };
}

// ============================================================
// 主入口
// ============================================================

/** 导入任意格式的浏览器密码文件（自动判断 JSON / CSV） */
export function importBrowserFile(content: string): ImportResult {
  const trimmed = content.trim();
  // Bitwarden JSON: 文件以 { 开头
  if (trimmed.startsWith("{")) {
    return importBitwardenJson(trimmed);
  }
  return importBrowserCsv(trimmed);
}

/** 解析 CSV，返回 VaultItem 数组 */
export function importBrowserCsv(csvText: string): ImportResult {
  const rows = parseCsv(csvText);
  if (rows.length < 2) {
    return { items: [], total: 0, skipped: 0, browserType: "unknown", folderNames: [] };
  }

  const headers = rows[0].map(h => h.trim());
  const browserType = detectBrowserType(headers);
  if (browserType === "unknown") {
    return { items: [], total: 0, skipped: 0, browserType: "unknown", folderNames: [] };
  }

  const mapperMap: Record<string, (row: string[], h: string[]) => VaultItem | null> = {
    chrome: mapChromeRow,
    firefox: mapFirefoxRow,
    "1password": map1PasswordRow,
    safari: mapSafariRow,
    lastpass: mapLastPassRow,
    "bitwarden-csv": mapBitwardenCsvRow,
  };

  const mapper = mapperMap[browserType] || mapChromeRow;

  const items: VaultItem[] = [];
  const folderSet = new Set<string>();
  let skipped = 0;

  for (let i = 1; i < rows.length; i++) {
    const item = mapper(rows[i], headers);
    if (item) {
      items.push(item);
      folderSet.add(item.folder);
    } else {
      skipped++;
    }
  }

  return { items, total: rows.length - 1, skipped, browserType, folderNames: [...folderSet] };
}

/** 与已有 vault 数据对比，标记重复项（同域名 + 同用户名 = 重复） */
export function checkDuplicates(
  imported: VaultItem[],
  existing: VaultItem[]
): { items: VaultItem[]; duplicates: number } {
  const existingKeys = new Set(
    existing.map(i => `${getDomain(i.url || "")}|${(i.username || "").toLowerCase()}`)
  );
  let duplicates = 0;
  const items = imported.map(item => {
    const key = `${getDomain(item.url || "")}|${(item.username || "").toLowerCase()}`;
    if (existingKeys.has(key) && key !== "|") {
      duplicates++;
      return { ...item, title: item.title + t(" (重复)") };
    }
    return item;
  });
  return { items, duplicates };
}
