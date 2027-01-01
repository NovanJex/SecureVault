// useVault — 保险箱核心 Hook（加解密 / 文件存储 / CRUD / 自动保存）


import React, { useState, useEffect, useRef, useCallback } from "react";
import type { VaultItem, VaultFolder } from "../types";
import {
  createVault as createVaultFile,
  unlockVault as unlockVaultFile,
  saveVault,
  loadVaultRaw,
  clearVault,
  type VaultPayload,
} from "../utils/vaultStorage";
import { encryptVault, decryptVault, computeSha256, getWebdavConfig, saveWebdavConfig, clearVaultBaseFile } from "../utils/tauriBridge";
import { normalizeFolderName } from "../utils/vaultStorage";
import { platformGetVersion as getVersion } from '../utils/platformBridge';
import { t, localizeError } from '../i18n';

const KDF_STORAGE_KEY = "sv-kdf";

function readSavedKdf(): "argon2id" | "pbkdf2" {
  try {
    const v = localStorage.getItem(KDF_STORAGE_KEY);
    return v === "pbkdf2" ? "pbkdf2" : "argon2id";
  } catch {
    return "argon2id";
  }
}

const EMPTY_VAULT: VaultPayload = {
  items: [],
  folders: [],
  autoLockTimeout: 15,
};

const KNOWN_ROOT_KEYS = new Set(["items", "folders", "autoLockTimeout", "tombstones"]);

function extractExtraRootFields(data: Record<string, unknown>): Record<string, unknown> {
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (!KNOWN_ROOT_KEYS.has(k)) {
      extra[k] = v;
    }
  }
  return extra;
}

export interface UseVaultReturn {
  // 状态
  isLocked: boolean;
  vaultLoaded: boolean;
  isFirstTime: boolean;
  isDeriving: boolean;
  derivationProgress: string;
  unlockError: string;
  vaultItems: VaultItem[];
  folders: VaultFolder[];
  autoLockTimeout: number;
  tombstones: Record<string, string>;
  selectedKdf: "argon2id" | "pbkdf2";
  setSelectedKdf: React.Dispatch<React.SetStateAction<"argon2id" | "pbkdf2">>;

  // 保险箱生命周期
  createMasterPassword: (password: string) => Promise<boolean>;
  unlockVault: (password: string) => Promise<boolean>;
  lockVault: () => Promise<void>;
  flushSave: () => Promise<void>;
  forceResetVault: () => Promise<void>;
  changeMasterPassword: (oldPass: string, newPass: string, newKdf?: "argon2id" | "pbkdf2") => Promise<void>;

  // 数据操作
  setVaultItems: React.Dispatch<React.SetStateAction<VaultItem[]>>;
  setFolders: React.Dispatch<React.SetStateAction<VaultFolder[]>>;
  setAutoLockTimeout: React.Dispatch<React.SetStateAction<number>>;
  setUnlockError: React.Dispatch<React.SetStateAction<string>>;
  recordTombstones: (ids: string[]) => void;
  applyMergedVaultPayload: (payloadJson: string, newCiphertext?: string) => void;

  // 导入导出
  masterKey: string | null;
  vaultSalt: string;
  exportData: () => Promise<string | null>;
  importData: (jsonStr: string, strategy: "merge" | "overwrite") => Promise<void>;
}

export function useVault(): UseVaultReturn {
  // ===== 状态 =====
  const [isLocked, setIsLocked] = useState(true);
  const [vaultLoaded, setVaultLoaded] = useState(false);
  const [isFirstTime, setIsFirstTime] = useState(false);
  const [isDeriving, setIsDeriving] = useState(false);
  const [derivationProgress, setDerivationProgress] = useState("");
  const [unlockError, setUnlockError] = useState("");

  const [masterKey, setMasterKey] = useState<string | null>(null);
  const [vaultSalt, setVaultSalt] = useState("");
  const [storedCiphertext, setStoredCiphertext] = useState("");

  const [vaultItems, setVaultItems] = useState<VaultItem[]>([]);
  const [folders, setFolders] = useState<VaultFolder[]>([]);
  const [autoLockTimeout, setAutoLockTimeout] = useState(15);
  const [tombstones, setTombstones] = useState<Record<string, string>>({});
  const [selectedKdf, setSelectedKdf] = useState<"argon2id" | "pbkdf2">(() => readSavedKdf());
  /** 保留未知顶层键（如移动端 standaloneTotps），自动保存 / 改密时原样写回 */
  const extraRootFieldsRef = useRef<Record<string, unknown>>({});

  useEffect(() => {
    try {
      localStorage.setItem(KDF_STORAGE_KEY, selectedKdf);
    } catch {
      /* ignore */
    }
  }, [selectedKdf]);

  const pendingSaveRef = useRef<Promise<void> | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);
  const skipNextAutoSaveRef = useRef(false);
  const latestSaveArgsRef = useRef<{
    masterKey: string;
    salt: string;
    payload: VaultPayload;
  } | null>(null);

  /** 立即将未落盘的防抖变更写入磁盘，并同步最新密文状态 */
  const flushSave = useCallback(async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (pendingSaveRef.current) {
      try { await pendingSaveRef.current; } catch { /* 忽略已记录的错误 */ }
    }
    if (!dirtyRef.current || !latestSaveArgsRef.current) return;

    const args = latestSaveArgsRef.current;
    dirtyRef.current = false;

    const savePromise = (async () => {
      try {
        const newCiphertext = await saveVault(args.masterKey, args.salt, args.payload);
        setStoredCiphertext(newCiphertext);
      } catch (err) {
        dirtyRef.current = true;
        console.error("自动保存保险箱失败:", err);
      }
    })();
    pendingSaveRef.current = savePromise;
    await savePromise;
    pendingSaveRef.current = null;
  }, []);

  // ===== 启动加载 =====
  useEffect(() => {
    (async () => {
      try {
        const raw = await loadVaultRaw();
        if (!raw) {
          setIsFirstTime(true);
        } else {
          setVaultSalt(raw.salt);
          setStoredCiphertext(raw.ciphertext);
        }
      } catch (err) {
        console.error("加载保险箱文件失败:", err);
        // 切勿在读取/解析异常时切到 isFirstTime，否则会诱导用户新建并覆盖原有 vault.enc
        setUnlockError(localizeError(err));
      } finally {
        setVaultLoaded(true);
      }
    })();
  }, []);

  // ===== 自动保存（debounce 500ms，锁定前可强制 flush） =====
  useEffect(() => {
    if (!masterKey || isLocked || !vaultSalt) return;
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }

    dirtyRef.current = true;
    const payload: VaultPayload = {
      ...extraRootFieldsRef.current,
      items: vaultItems,
      folders,
      autoLockTimeout,
      ...(Object.keys(tombstones).length > 0 ? { tombstones } : {}),
    };
    latestSaveArgsRef.current = {
      masterKey,
      salt: vaultSalt,
      payload,
    };

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      void flushSave();
    }, 500);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [vaultItems, folders, autoLockTimeout, tombstones, masterKey, vaultSalt, isLocked, flushSave]);

  // ===== 保险箱生命周期 =====

  /** 创建主密码并初始化加密保险箱 */
  const createMasterPassword = useCallback(async (password: string) => {
    if (!password.trim() || password.length < 8) {
      setUnlockError(t("主密码长度至少需要 8 位"));
      return false;
    }

    setIsDeriving(true);
    setUnlockError("");

    try {
      setDerivationProgress(t("🔐 正在初始化加密环境…"));
      await delay(100);

      setDerivationProgress(t("⚙️ 正在生成安全随机数…"));
      await delay(100);

      setDerivationProgress(selectedKdf === "argon2id"
        ? t("🔐 正在创建保险箱（Argon2id，请稍候）…")
        : t("🔐 正在创建保险箱（PBKDF2，请稍候）…"));
      const { salt, masterKey: key, ciphertext } = await createVaultFile(password, EMPTY_VAULT, selectedKdf);

      setDerivationProgress(t("🛡️ 正在加密数据…"));
      await delay(100);

      setDerivationProgress(t("🔒 正在保护内存中的密钥…"));
      await delay(100);

      setDerivationProgress(t("✅ 保险箱创建成功！"));
      await delay(100);

      skipNextAutoSaveRef.current = true;
      setMasterKey(key);
      setVaultSalt(salt);
      setStoredCiphertext(ciphertext);
      setIsDeriving(false);
      setIsLocked(false);
      setIsFirstTime(false);
      setDerivationProgress("");
      return true;
    } catch (err) {
      console.error("创建保险箱失败:", err);
      setUnlockError(t("创建保险箱失败，请重试"));
      setIsDeriving(false);
      throw err;
    }
  }, [selectedKdf]);

  /** 解锁保险箱 — PBKDF2 派生 + AES-256-GCM 解密 */
  const unlock = useCallback(async (password: string) => {
    if (!password.trim()) {
      setUnlockError(t("主密码不能为空！"));
      return false;
    }

    setIsDeriving(true);
    setUnlockError("");

    try {
      setDerivationProgress(t("🔓 正在读取本地保险箱…"));
      // 始终从磁盘读取最新 vault.enc，避免解锁时误用内存中的旧密文导致数据回滚
      const latestRaw = await loadVaultRaw();
      const activeSalt = latestRaw?.salt || vaultSalt;
      const activeCiphertext = latestRaw?.ciphertext || storedCiphertext;
      if (!activeSalt || !activeCiphertext) {
        throw new Error("ERR_STORAGE_EMPTY");
      }
      if (latestRaw) {
        setVaultSalt(latestRaw.salt);
        setStoredCiphertext(latestRaw.ciphertext);
      }
      await delay(50);

      setDerivationProgress(selectedKdf === "argon2id"
        ? t("🔐 正在验证主密码（Argon2id，请稍候）…")
        : t("🔐 正在验证主密码（PBKDF2，请稍候）…"));
      const { masterKey: key, data } = await unlockVaultFile(password, activeSalt, activeCiphertext, selectedKdf);

      setDerivationProgress(t("🔑 主密码正确"));
      await delay(50);

      setDerivationProgress(t("📂 正在加载保险箱数据…"));
      await delay(50);

      skipNextAutoSaveRef.current = true;
      extraRootFieldsRef.current = extractExtraRootFields(data);
      setMasterKey(key);
      setVaultItems((data.items || []).map((i) => ({ ...i, folder: normalizeFolderName(i.folder) })));
      setFolders(data.folders || []);
      setAutoLockTimeout(data.autoLockTimeout ?? 15);
      setTombstones(data.tombstones && typeof data.tombstones === "object" ? data.tombstones : {});
      setIsDeriving(false);
      setIsLocked(false);
      setDerivationProgress("");
      return true;
    } catch (err) {
      console.error("解锁失败:", err);
      setUnlockError(t("主密码错误或保险箱数据损坏，无法解锁！"));
      setIsDeriving(false);
      throw err;
    }
  }, [vaultSalt, storedCiphertext, selectedKdf]);

  /** 锁定保险箱 — 先强制落盘所有待保存变更，再清除内存中的敏感数据 */
  const lockVault = useCallback(async () => {
    await flushSave();
    latestSaveArgsRef.current = null;
    dirtyRef.current = false;
    extraRootFieldsRef.current = {};
    setIsLocked(true);
    setMasterKey(null);
    setVaultItems([]);
    setFolders([]);
    setTombstones({});
  }, [flushSave]);

  /** 强制重置 — 清除加密文件并重置所有状态 */
  const forceResetVault = useCallback(async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    dirtyRef.current = false;
    latestSaveArgsRef.current = null;
    extraRootFieldsRef.current = {};
    await clearVault();
    await clearVaultBaseFile().catch(() => {});
    setVaultItems([]);
    setFolders([]);
    setTombstones({});
    setMasterKey(null);
    setVaultSalt("");
    setStoredCiphertext("");
    setIsFirstTime(true);
    setIsLocked(true);
  }, []);

  /** 修改主密码：旧密码验证 → 新密码重新加密 → 更新 salt/密钥 */
  const changeMasterPassword = useCallback(async (
    oldPass: string,
    newPass: string,
    newKdf?: "argon2id" | "pbkdf2"
  ) => {
    await flushSave();
    const latestRaw = await loadVaultRaw();
    const activeSalt = latestRaw?.salt || vaultSalt;
    const activeCiphertext = latestRaw?.ciphertext || storedCiphertext;
    if (!activeSalt || !activeCiphertext) {
      throw new Error(t("保险箱未初始化，无法修改主密码"));
    }
    if (!newPass.trim() || newPass.length < 8) {
      throw new Error(t("新主密码长度至少需要 8 位"));
    }

    const kdf = newKdf || selectedKdf;

    // 1. 用旧密码验证身份（尝试解密 vault，失败则抛异常）
    await unlockVaultFile(oldPass, activeSalt, activeCiphertext, selectedKdf);

    // 2. 用新密码 + 新 salt 重新加密并保存
    const oldKey = masterKey;
    const currentData: VaultPayload = {
      ...extraRootFieldsRef.current,
      items: vaultItems,
      folders,
      autoLockTimeout,
      ...(Object.keys(tombstones).length > 0 ? { tombstones } : {}),
    };
    const { salt: newSalt, masterKey: newKey, ciphertext: newCiphertext } = await createVaultFile(newPass, currentData, kdf);

    // 2.5 若已配置 WebDAV 凭据，用新主密钥重新加密 passwordEnc，避免改密后同步失效
    if (oldKey) {
      try {
        const wdCfg = await getWebdavConfig();
        if (wdCfg?.passwordEnc && wdCfg.url) {
          const wdPass = await decryptVault(wdCfg.passwordEnc, oldKey);
          const reEncrypted = await encryptVault(wdPass, newKey);
          await saveWebdavConfig(wdCfg.url, wdCfg.username, reEncrypted);
        }
      } catch (err) {
        console.error("修改主密码后重新加密 WebDAV 凭据失败:", err);
      }
    }

    // 2.6 清理旧密钥加密的合并基准文件，避免换密后三方合并解密失败
    await clearVaultBaseFile().catch(() => {});

    // 3. 原子性更新所有相关状态
    skipNextAutoSaveRef.current = true;
    setMasterKey(newKey);
    setVaultSalt(newSalt);
    setStoredCiphertext(newCiphertext);
    if (newKdf) setSelectedKdf(newKdf);
  }, [flushSave, masterKey, vaultSalt, storedCiphertext, selectedKdf, vaultItems, folders, autoLockTimeout, tombstones]);

  /** 记录永久删除墓碑（防止多端 WebDAV 合并时被旧端复活） */
  const recordTombstones = useCallback((ids: string[]) => {
    if (!ids.length) return;
    const now = new Date().toISOString();
    setTombstones((prev) => {
      const next = { ...prev };
      for (const id of ids) {
        if (id) next[id] = now;
      }
      return next;
    });
  }, []);

  /** 将 WebDAV 合并/下载后的明文 JSON 同步到内存状态（已落盘，不触发冗余自动保存） */
  const applyMergedVaultPayload = useCallback((payloadJson: string, newCiphertext?: string) => {
    const data = JSON.parse(payloadJson) as VaultPayload;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    dirtyRef.current = false;
    skipNextAutoSaveRef.current = true;
    extraRootFieldsRef.current = extractExtraRootFields(data);
    setVaultItems((data.items || []).map((i) => ({ ...i, folder: normalizeFolderName(i.folder) })));
    setFolders(data.folders || []);
    setAutoLockTimeout(data.autoLockTimeout ?? 15);
    setTombstones(data.tombstones && typeof data.tombstones === "object" ? data.tombstones : {});
    if (newCiphertext) {
      setStoredCiphertext(newCiphertext);
    }
  }, []);

  // ===== 导入导出 =====

  /** 导出加密备份（含 SHA-256 完整性校验） */
  const exportData = useCallback(async (): Promise<string | null> => {
    if (!masterKey) return null;

    const appVersion = await getVersion();

    const plainPayload = JSON.stringify({
      version: appVersion,
      exportedAt: new Date().toISOString(),
      folders,
      vaultItems,
    });

    const checksum = await computeSha256(plainPayload);
    const encryptedPayload = await encryptVault(plainPayload, masterKey);
    return JSON.stringify({
      isEncrypted: true,
      version: appVersion,
      kdf: selectedKdf,
      salt: vaultSalt,
      checksum,
      encryptedPayload,
      hint: t("SecureVault 加密备份 — 受主密码保护，含 SHA-256 完整性校验。"),
    }, null, 2);
  }, [masterKey, vaultSalt, folders, vaultItems, selectedKdf]);

  /** 导入备份数据（自动验证 SHA-256 完整性） */
  const importData = useCallback(async (jsonStr: string, strategy: "merge" | "overwrite") => {
    const data = JSON.parse(jsonStr);

    let payload: any = data;
    if (data.isEncrypted && data.encryptedPayload && data.salt) {
      if (!masterKey) throw new Error(t("保险箱未解锁，无法解锁导入文件"));
      const decrypted = await decryptVault(data.encryptedPayload, masterKey);

      // 验证 SHA-256 完整性校验
      if (data.checksum) {
        const actualChecksum = await computeSha256(decrypted);
        if (actualChecksum !== data.checksum) {
          throw new Error(t("备份文件完整性校验失败：数据可能已损坏或被篡改"));
        }
      }

      payload = JSON.parse(decrypted);
    }

    const importedItems: VaultItem[] = (Array.isArray(payload.vaultItems) ? payload.vaultItems : [])
      .map((i: VaultItem) => ({ ...i, folder: normalizeFolderName(i.folder) }));
    const importedFolders: VaultFolder[] = (Array.isArray(payload.folders) ? payload.folders : [])
      .filter((f: VaultFolder) => !!f?.name)
      .map((f: VaultFolder) => ({ ...f, name: normalizeFolderName(f.name) }));

    if (strategy === "overwrite") {
      setVaultItems(importedItems);
      setFolders(importedFolders);
      setTombstones({});
    } else {
      // 合并导入（不覆盖现有凭证）：仅追加本地不存在的条目 ID
      const existingIds = new Set(vaultItems.map(i => i.id));
      const mergedItems = [...vaultItems];
      for (const item of importedItems) {
        if (!item?.id || existingIds.has(item.id)) continue;
        existingIds.add(item.id);
        mergedItems.push(item);
      }

      const existingNames = new Set(folders.map(f => normalizeFolderName(f.name)));
      const mergedFolders = [...folders];
      for (const f of importedFolders) {
        if (f?.name && !existingNames.has(f.name)) {
          existingNames.add(f.name);
          mergedFolders.push(f);
        }
      }

      setVaultItems(mergedItems);
      setFolders(mergedFolders);
    }
  }, [masterKey, vaultItems, folders]);

  return {
    isLocked, vaultLoaded, isFirstTime,
    isDeriving, derivationProgress, unlockError,
    vaultItems, folders, autoLockTimeout, tombstones,
    selectedKdf, setSelectedKdf,
    createMasterPassword,
    unlockVault: unlock,
    lockVault,
    flushSave,
    forceResetVault,
    changeMasterPassword,
    setVaultItems, setFolders, setAutoLockTimeout, setUnlockError,
    recordTombstones, applyMergedVaultPayload,
    masterKey, vaultSalt,
    exportData, importData,
  };
}

/** 微小延迟工具（用于 UX 过渡动画） */
function delay(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}
