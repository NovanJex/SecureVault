// kdbxImport.ts — KeePass KDBX 导入解析器
// Rust 端 import_kdbx 已解密并解析 KDBX 文件，这里负责类型推断与 VaultItem 转换

import { VaultItem, ItemType } from "../types";
import { ImportResult } from "./browserImport";
import { calculateStrength } from "../hooks/useSecurityAudit";
import { extractOtpSecret } from "./otp";
import { t, tf } from "../i18n";

// ============================================================
// Rust 端返回的原始条目结构
// ============================================================

export interface KdbxRawItem {
  title: string;
  username: string;
  password: string;
  url: string;
  notes: string;
  folder: string;
  favorite: boolean;
  /** 到期日期 YYYY-MM-DD（来自 KeePass ExpiryTime） */
  expiresAt?: string;
  /** 自定义字段（排除 Title/UserName/Password/URL/Notes/SecureVaultFavorite） */
  custom: Record<string, string>;
  /** 密码历史（来自 KDBX history，最新在前） */
  passwordHistory?: Array<{ password: string; changedAt: string }>;
  /** 最近使用时间（来自 KeePass LastAccessTime） */
  lastUsedAt?: string;
}

export interface KdbxImportPayload {
  items: KdbxRawItem[];
  folders: string[];
}

// ============================================================
// 类型推断
// ============================================================

/** 卡号特征：13-19 位纯数字（可含空格） */
const CARD_NUMBER_RE = /^[\d ]{13,19}$/;

const VALID_TYPES: ItemType[] = ["login", "card", "note", "identity"];

function isItemType(value?: string): value is ItemType {
  return !!value && (VALID_TYPES as string[]).includes(value);
}

function inferType(raw: KdbxRawItem): ItemType {
  const custom = raw.custom;
  const hasCardField = !!(custom["CVV"] || custom["有效期"] || custom["卡号"] || custom["Expires"] || custom["CC Expiry"]);
  const username = raw.username || "";

  // 1. 有卡字段或卡号特征 → 虚拟卡券
  if (hasCardField || (CARD_NUMBER_RE.test(username.replace(/\s/g, "")) && raw.password)) {
    return "card";
  }
  // 2. 无任何凭据 → 安全备忘
  if (!username && !raw.password && !raw.url) {
    return "note";
  }
  // 3. 其余 → 登录账号（含仅有 URL 的空凭据条目）
  return "login";
}

// ============================================================
// 主转换入口
// ============================================================

function randId(): string {
  return `kdbx-${crypto.randomUUID()}`;
}

/** 将 Rust 解析结果转换为可预览导入的 ImportResult */
export function convertKdbxPayload(payload: KdbxImportPayload): ImportResult {
  const items: VaultItem[] = [];
  const folderSet = new Set<string>();

  for (const raw of payload.items) {
    // 完全空条目跳过
    if (!raw.title && !raw.username && !raw.password && !raw.url && !raw.notes) continue;

    // 优先采用 SecureVault 导出时写入的条目类型；外部 KDBX 仍按字段特征推断
    const declaredType = raw.custom["SecureVaultType"];
    const type = isItemType(declaredType) ? declaredType : inferType(raw);
    const folder = raw.folder || t("KeePass 导入");
    folderSet.add(folder);

    const cardCustom = type === "card"
      ? {
          // 持卡人优先取导出时写入的「持卡人」字段，回退到条目标题
          cardName: raw.custom["持卡人"] || raw.title,
          // 卡号优先取 卡号 字段（SecureVault 导出、KeePassXC 惯例），回退到 UserName
          cardNumber: raw.custom["卡号"] || raw.username,
          cardExpiry: raw.custom["有效期"] || raw.custom["Expires"] || raw.custom["CC Expiry"] || "",
          cardCvv: raw.custom["CVV"] || "",
        }
      : {};

    const identityCustom = type === "identity"
      ? {
          identityName: raw.custom["姓名"] || "",
          identityEmail: raw.custom["邮箱"] || "",
          identityPhone: raw.custom["电话"] || "",
          identityAddress: raw.custom["地址"] || "",
        }
      : {};

    // TOTP：解析 KeePass 生态 otp 字段（otpauth:// 格式）提取 Base32 密钥
    const otpRaw = raw.custom["otp"] || raw.custom["TOTP"] || "";
    const otpSecret = extractOtpSecret(otpRaw);
    // otp 字段解析失败时**不丢弃**——保留进 customFields，避免静默数据丢失
    const OTP_KEYS = ["otp", "TOTP"];
    const CARD_KEYS = ["持卡人", "卡号", "有效期", "CVV", "Expires", "CC Expiry"];
    // 已映射为结构化属性 / 内部标记的字段不再重复保留在自定义字段中（仅按对应类型消费）
    const CONSUMED_KEYS = new Set(["SecureVaultType"]);
    if (type === "card") {
      CARD_KEYS.forEach((k) => CONSUMED_KEYS.add(k));
    }
    if (type === "identity") {
      ["姓名", "邮箱", "电话", "地址"].forEach((k) => CONSUMED_KEYS.add(k));
    }
    const customFields = Object.fromEntries(
      Object.entries(raw.custom).filter(([k]) => {
        if (CONSUMED_KEYS.has(k)) return false;
        // otp/TOTP 字段仅在成功解析为密钥时才移除（已映射到 otpSecret）
        if (OTP_KEYS.includes(k)) return !otpSecret;
        return true;
      })
    );

    items.push({
      id: randId(),
      type,
      title: raw.title || t("未命名条目"),
      folder,
      username: raw.username,
      password: raw.password,
      url: raw.url,
      notes: raw.notes
        ? tf.kdbxNote(raw.notes)
        : tf.kdbxNoteEmpty(),
      strength: raw.password ? calculateStrength(raw.password) : (type === "login" ? "weak" : "strong"),
      updatedAt: new Date().toISOString(),
      isFavorite: raw.favorite,
      ignoreSecurityWarning: false,
      customFields: Object.keys(customFields).length > 0 ? customFields : undefined,
      otpSecret,
      expiresAt: raw.expiresAt || undefined,
      passwordHistory: raw.passwordHistory && raw.passwordHistory.length > 0 ? raw.passwordHistory.slice(0, 5) : undefined,
      lastUsedAt: raw.lastUsedAt || undefined,
      ...cardCustom,
      ...identityCustom,
    });
  }

  return {
    items,
    total: payload.items.length,
    skipped: payload.items.length - items.length,
    browserType: "kdbx",
    folderNames: [...folderSet],
  };
}
