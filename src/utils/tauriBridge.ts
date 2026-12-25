// Tauri Bridge — 封装 Rust 后端的密码学与存储命令
// 纯 Tauri 桌面应用，无 Web 回退逻辑
// Tauri v2 自动将 Rust 的 snake_case 参数转换为 camelCase 传递给 JS

import { platformInvoke as invoke } from './platformBridge';

// ============================================================
// 核心密码学命令
// ============================================================

/** 密钥派生：支持 Argon2id (默认推荐) 和 PBKDF2-SHA256 */
export const deriveMasterKey = (password: string, saltB64: string, kdf?: "argon2id" | "pbkdf2"): Promise<string> => {
  return invoke<string>('derive_master_key', { password, saltB64, kdf });
};

/** AES-256-GCM 加密：使用派生密钥加密明文，返回 Base64(随机Nonce + 密文) */
export const encryptVault = (plaintext: string, keyB64: string): Promise<string> => {
  return invoke<string>('encrypt_vault', { plaintext, keyB64 });
};

/** AES-256-GCM 解密：使用派生密钥解密密文 */
export const decryptVault = (ciphertextB64: string, keyB64: string): Promise<string> => {
  return invoke<string>('decrypt_vault', { ciphertextB64, keyB64 });
};

// ============================================================
// 安全文件存储命令
// ============================================================

/** 将加密密文保存到系统应用数据目录 (Windows: %APPDATA%/SecureVault/vault.enc) */
export const saveSecureVaultFile = (ciphertextB64: string): Promise<void> => {
  return invoke<void>('save_vault_file', { ciphertextB64 });
};

/** 从系统应用数据目录读取加密密文，文件不存在时返回空字符串 */
export const loadSecureVaultFile = (): Promise<string> => {
  return invoke<string>('load_vault_file');
};

/** 保存 WebDAV 合并基线密文（vault.base.enc，与 vault.enc 同格式，零明文） */
export const saveVaultBaseFile = (ciphertextB64: string): Promise<void> => {
  return invoke<void>('save_vault_base_file', { ciphertextB64 });
};

/** 读取 WebDAV 合并基线密文，不存在时返回空字符串 */
export const loadVaultBaseFile = (): Promise<string> => {
  return invoke<string>('load_vault_base_file');
};

/** 清除 WebDAV 合并基线文件（断开同步时调用） */
export const clearVaultBaseFile = (): Promise<void> => {
  return invoke<void>('clear_vault_base_file');
};

// ============================================================
// WebDAV 条目级智能合并（v1.10.0）
// ============================================================

export type ConflictKind =
  | 'both_modified'
  | 'local_deleted_remote_modified'
  | 'remote_deleted_local_modified';

export interface MergeConflict {
  id: string;
  kind: ConflictKind;
  local: Record<string, unknown> | null;
  remote: Record<string, unknown> | null;
  changedFields: string[];
}

export interface MergeStats {
  autoAddedFromRemote: number;
  autoUpdatedFromRemote: number;
  autoDeletedFromRemote: number;
  localOnlyKept: number;
  conflictCount: number;
}

export interface MergeResult {
  mergedJson: string;
  conflicts: MergeConflict[];
  stats: MergeStats;
}

export interface ApplyResolutionsResult {
  finalJson: string;
}

export const mergeVaults = (
  localJson: string,
  remoteJson: string,
  baseJson?: string | null,
  nowIso?: string | null
): Promise<MergeResult> => {
  return invoke<MergeResult>('merge_vaults', {
    localJson,
    remoteJson,
    baseJson: baseJson ?? null,
    nowIso: nowIso ?? null,
  });
};

export const applyMergeResolutions = (
  mergedJson: string,
  conflicts: MergeConflict[],
  choices: Record<string, 'local' | 'remote'>,
  nowIso?: string | null
): Promise<ApplyResolutionsResult> => {
  return invoke<ApplyResolutionsResult>('apply_merge_resolutions', {
    mergedJson,
    conflicts,
    choices,
    nowIso: nowIso ?? null,
  });
};

// ============================================================
// 本地备份轮转（v1.8.0）
// ============================================================

export interface VaultBackupInfo {
  name: string;
  size: number;
  /** 修改时间（Unix 秒字符串） */
  modified: string | null;
}

export const listVaultBackups = (): Promise<VaultBackupInfo[]> =>
  invoke<VaultBackupInfo[]>('list_vault_backups');

export const restoreVaultBackup = (name: string): Promise<void> =>
  invoke<void>('restore_vault_backup', { name });

// ============================================================
// WebDAV 应用内同步（v1.8.0）
// ============================================================

export interface WebDavStat {
  exists: boolean;
  size: number;
  last_modified: string | null;
  etag: string | null;
}

export interface WebDavDownload {
  content: string;
  stat: WebDavStat;
}

export interface WebDavConfig {
  url: string;
  username: string;
  /** 用主密钥加密后的密码密文（base64） */
  passwordEnc: string;
}

export const webdavTest = (url: string, username: string, password: string): Promise<string> =>
  invoke<string>('webdav_test', { url, username, password });

export const webdavStat = (url: string, username: string, password: string): Promise<WebDavStat> =>
  invoke<WebDavStat>('webdav_stat', { url, username, password });

export const webdavUpload = (url: string, username: string, password: string): Promise<WebDavStat> =>
  invoke<WebDavStat>('webdav_upload', { url, username, password });

export const webdavDownload = (url: string, username: string, password: string): Promise<WebDavDownload> =>
  invoke<WebDavDownload>('webdav_download', { url, username, password });

export const getWebdavConfig = (): Promise<WebDavConfig | null> =>
  invoke<WebDavConfig | null>('get_webdav_config');

export const saveWebdavConfig = (url: string, username: string, passwordEnc: string): Promise<void> =>
  invoke<void>('save_webdav_config', { url, username, passwordEnc });

export const clearWebdavConfig = (): Promise<void> =>
  invoke<void>('clear_webdav_config');

// ============================================================
// 辅助命令
// ============================================================

/** 计算字符串的 SHA-256 哈希（用于导出文件完整性校验） */
export const computeSha256 = (content: string): Promise<string> => {
  return invoke<string>('compute_sha256', { content });
};

// ============================================================
// KeePass KDBX 互操作命令
// ============================================================

/** 导出 KeePass KDBX 数据库（KDBX4 + Argon2id + AES-256-CBC），password 为 KDBX 独立密码 */
export const exportKdbx = (path: string, itemsJson: string, password: string): Promise<void> => {
  return invoke<void>('export_kdbx', { path, itemsJson, password });
};

/** 导入 KeePass KDBX 数据库，返回 JSON 字符串 { items: KdbxRawItem[], folders: string[] } */
export const importKdbx = (path: string, password: string): Promise<string> => {
  return invoke<string>('import_kdbx', { path, password });
};

// ============================================================
// TOTP 两步验证码
// ============================================================

export interface TotpResult {
  code: string;
  remaining: number; // 当前周期剩余秒数
}

/** 生成 TOTP 验证码（RFC 6238，Base32 密钥，30 秒周期） */
export const generateTotp = (secret: string): Promise<TotpResult> => {
  return invoke<TotpResult>('generate_totp', { secret });
};
