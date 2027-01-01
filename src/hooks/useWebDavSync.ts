// useWebDavSync.ts — WebDAV 同步状态与服务（v1.8.1）
// 从 WebDavCard 中提升出来，供设置页卡片与全局自动同步共用：
// - 配置/凭据管理（主密钥加密）
// - 手动操作：测试连接 / 保存 / 立即同步 / 断开
// - 事件驱动自动同步：解锁后静默检查、本地保存后防抖 2s 上传
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { t, tf, localizeError } from "../i18n";
import type { VaultItem, VaultFolder } from "../types";
import { normalizeWebdavUrl } from "../utils/webdavUrl";
import { decideWebDavSyncAction } from "../utils/webdavSyncLogic";
import {
  webdavTest, webdavStat, webdavUpload, webdavDownload,
  getWebdavConfig, saveWebdavConfig, clearWebdavConfig,
  encryptVault, decryptVault,
  loadSecureVaultFile, saveSecureVaultFile, computeSha256,
  saveVaultBaseFile, loadVaultBaseFile, clearVaultBaseFile,
  mergeVaults, applyMergeResolutions,
  type MergeConflict, type MergeStats,
} from "../utils/tauriBridge";

export type ConflictChoice = "upload" | "download";

export interface PendingMergeState {
  mergedJson: string;
  conflicts: MergeConflict[];
  stats: MergeStats;
  remoteServerKey: string;
  url: string;
  username: string;
  useSavedPassword: boolean;
}

export interface WebDavSyncState {
  // 配置
  loading: boolean;
  hasSavedPassword: boolean;
  configured: boolean;
  form: { url: string; username: string; password: string };
  setForm: Dispatch<SetStateAction<{ url: string; username: string; password: string }>>;
  autoSync: boolean;
  toggleAutoSync: () => void;
  lastSyncedAt: string;
  busy: boolean;
  // 操作
  handleTest: () => Promise<void>;
  handleSave: () => Promise<void>;
  handleSync: () => Promise<void>;
  handleDisconnect: () => Promise<void>;
  // 冲突与智能合并
  conflict: boolean;
  pendingMerge: PendingMergeState | null;
  resolveItemConflicts: (choices: Record<string, "local" | "remote">) => Promise<void>;
  resolveConflict: (choice: ConflictChoice) => Promise<void>;
  dismissConflict: () => void;
}

interface SyncSnapshot {
  serverKey: string;
  localHash: string;
  syncedAt: string;
}

const SNAPSHOT_KEY = "sv-webdav-snapshot";
const AUTO_SYNC_KEY = "sv-webdav-autosync";

function readSnapshot(): SyncSnapshot | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    return raw ? (JSON.parse(raw) as SyncSnapshot) : null;
  } catch {
    return null;
  }
}

function writeSnapshot(snap: SyncSnapshot) {
  try {
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snap));
  } catch {
    /* ignore */
  }
}

function readAutoSync(): boolean {
  try {
    return localStorage.getItem(AUTO_SYNC_KEY) !== "0"; // 默认开启
  } catch {
    return true;
  }
}

interface UseWebDavSyncOptions {
  masterKey: string | null;
  vaultSalt?: string;
  isLocked: boolean;
  vaultItems: VaultItem[];
  folders: VaultFolder[];
  tombstones?: Record<string, string>;
  /** 同步前强制将防抖编辑落盘，避免上传旧密文或下载 reload 丢失未落盘修改 */
  flushSave?: () => Promise<void>;
  /** 将合并/下载后的明文 JSON 无刷新同步到内存状态 */
  applyMergedVaultPayload?: (payloadJson: string, newCiphertext?: string) => void;
  /** 轻提示（可选，用于自动同步失败的温和提醒） */
  showToast?: (msg: string, type?: "success" | "warning" | "error") => void;
}

function splitRawVault(raw: string): { salt: string; ciphertext: string } {
  const colonIdx = raw.indexOf(":");
  if (colonIdx === -1) throw new Error(t("服务器文件格式无效"));
  const salt = raw.substring(0, colonIdx);
  const ciphertext = raw.substring(colonIdx + 1);
  if (!salt || !ciphertext) throw new Error(t("服务器文件格式无效"));
  return { salt, ciphertext };
}

export function useWebDavSync({
  masterKey,
  vaultSalt,
  isLocked,
  vaultItems,
  folders,
  tombstones,
  flushSave,
  applyMergedVaultPayload,
  showToast,
}: UseWebDavSyncOptions): WebDavSyncState {
  const [loading, setLoading] = useState(true);
  const [hasSavedPassword, setHasSavedPassword] = useState(false);
  const [savedConfig, setSavedConfig] = useState<{ url: string; username: string } | null>(null);
  const [form, setForm] = useState({ url: "", username: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [autoSync, setAutoSync] = useState<boolean>(() => readAutoSync());
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("");
  const [conflict, setConflict] = useState(false);
  const [pendingMerge, setPendingMerge] = useState<PendingMergeState | null>(null);

  /** 防止自动同步和手动操作并发 */
  const inFlightRef = useRef(false);
  /** 防止保存防抖在解锁后的初始数据加载时误触发上传 */
  const readyRef = useRef(false);
  /** 追踪当前锁定态，防止异步网络/合并返回后在已锁定状态下把明文写回内存 */
  const isLockedRef = useRef(isLocked);
  isLockedRef.current = isLocked;

  // 加载配置与快照
  useEffect(() => {
    (async () => {
      try {
        const cfg = await getWebdavConfig();
        if (cfg) {
          setForm((f) => ({ ...f, url: cfg.url, username: cfg.username }));
          setSavedConfig({ url: cfg.url, username: cfg.username });
          setHasSavedPassword(!!cfg.passwordEnc);
        }
        const snap = readSnapshot();
        if (snap?.syncedAt) setLastSyncedAt(snap.syncedAt);
      } catch {
        /* 忽略配置读取失败 */
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const configured = hasSavedPassword && Boolean(savedConfig?.url);

  /** 取当前生效的密码：表单填写优先，否则解密已保存的密文 */
  const resolvePassword = useCallback(async (): Promise<string> => {
    if (form.password) return form.password;
    if (!masterKey) throw new Error(t("保险箱未解锁，无法读取同步凭据"));
    const cfg = await getWebdavConfig();
    if (!cfg?.passwordEnc) throw new Error(t("请填写服务器地址、用户名和密码"));
    return await decryptVault(cfg.passwordEnc, masterKey);
  }, [form.password, masterKey]);

  /** 验证并解密远端密文（若盐不同给出明确中文提示） */
  const decryptRemoteVault = useCallback(async (content: string, localRawHint?: string): Promise<{ salt: string; ciphertext: string; plaintext: string }> => {
    const { salt: remoteSalt, ciphertext } = splitRawVault(content);
    if (!masterKey) throw new Error(t("保险箱未解锁，无法验证下载数据"));
    try {
      const plaintext = await decryptVault(ciphertext, masterKey);
      return { salt: remoteSalt, ciphertext, plaintext };
    } catch (err) {
      const localRaw = localRawHint ?? (await loadSecureVaultFile().catch(() => ""));
      const localColon = localRaw.indexOf(":");
      const localSalt = localColon !== -1 ? localRaw.substring(0, localColon) : "";
      if (localSalt && remoteSalt && localSalt !== remoteSalt) {
        throw new Error(t("远端保险箱使用了不同的密钥盐（可能在其他设备重置或修改过主密码），无法直接解密，请通过备份对齐主密码"));
      }
      throw err;
    }
  }, [masterKey]);

  /** 下载服务器数据 → 主密钥验证 → 替换本地并更新内存状态与合并基线 */
  const applyDownload = useCallback(async (content: string, serverKey: string) => {
    const { ciphertext, plaintext } = await decryptRemoteVault(content);
    await saveSecureVaultFile(content);
    await saveVaultBaseFile(content).catch(() => {});
    const hash = await computeSha256(content);
    const now = new Date().toISOString();
    writeSnapshot({ serverKey, localHash: hash, syncedAt: now });
    setLastSyncedAt(now);
    if (applyMergedVaultPayload) {
      applyMergedVaultPayload(plaintext, ciphertext);
      showToast?.(t("已从服务器同步最新数据"));
    } else {
      showToast?.(t("已从服务器下载最新数据，正在重新加载…"));
      setTimeout(() => window.location.reload(), 1200);
    }
  }, [decryptRemoteVault, applyMergedVaultPayload, showToast]);

  /** 上传本地数据并更新快照与合并基线 */
  const uploadLocal = useCallback(async (
    url: string,
    username: string,
    password: string,
    localHash: string,
    localRaw?: string
  ) => {
    const stat = await webdavUpload(url, username, password);
    const rawToSave = localRaw ?? (await loadSecureVaultFile().catch(() => ""));
    if (rawToSave) {
      await saveVaultBaseFile(rawToSave).catch(() => {});
    }
    const serverKey = stat.etag || stat.last_modified || "";
    const now = new Date().toISOString();
    writeSnapshot({ serverKey, localHash, syncedAt: now });
    setLastSyncedAt(now);
    showToast?.(t("已上传到服务器"));
  }, [showToast]);

  /** 冲突时尝试条目级智能合并：无冲突则自动落盘上传，有冲突则弹出逐条裁决弹窗 */
  const trySmartMerge = useCallback(async (params: {
    url: string;
    username: string;
    password: string;
    localRaw: string;
    serverKey: string;
    useSavedPassword: boolean;
  }) => {
    if (!masterKey) throw new Error(t("保险箱未解锁，无法验证下载数据"));
    const { url, username, password, localRaw, serverKey, useSavedPassword } = params;

    const dl = await webdavDownload(url, username, password);
    const { plaintext: remoteJson } = await decryptRemoteVault(dl.content, localRaw);
    const { salt: localSalt, ciphertext: localCipher } = splitRawVault(localRaw);
    const localJson = await decryptVault(localCipher, masterKey);

    let baseJson: string | null = null;
    try {
      const baseRaw = await loadVaultBaseFile();
      if (baseRaw) {
        const { ciphertext: baseCipher } = splitRawVault(baseRaw);
        baseJson = await decryptVault(baseCipher, masterKey);
      }
    } catch {
      baseJson = null;
    }

    const result = await mergeVaults(localJson, remoteJson, baseJson);
    const remoteServerKey = dl.stat.etag || dl.stat.last_modified || serverKey;

    if (result.conflicts.length === 0) {
      const mergedCipher = await encryptVault(result.mergedJson, masterKey);
      const mergedRaw = `${localSalt}:${mergedCipher}`;
      await saveSecureVaultFile(mergedRaw);
      if (!isLockedRef.current) {
        applyMergedVaultPayload?.(result.mergedJson, mergedCipher);
      }
      const stat = await webdavUpload(url, username, password);
      await saveVaultBaseFile(mergedRaw).catch(() => {});
      const newHash = await computeSha256(mergedRaw);
      const newServerKey = stat.etag || stat.last_modified || "";
      const now = new Date().toISOString();
      writeSnapshot({ serverKey: newServerKey, localHash: newHash, syncedAt: now });
      setLastSyncedAt(now);
      showToast?.(
        tf.mergeAutoSuccess(
          result.stats.autoAddedFromRemote,
          result.stats.autoUpdatedFromRemote,
          result.stats.autoDeletedFromRemote
        )
      );
      return;
    }

    if (isLockedRef.current) return;
    setPendingMerge({
      mergedJson: result.mergedJson,
      conflicts: result.conflicts,
      stats: result.stats,
      remoteServerKey,
      url,
      username,
      useSavedPassword,
    });
    setConflict(true);
  }, [masterKey, decryptRemoteVault, applyMergedVaultPayload, showToast]);

  // ---------- 手动操作 ----------
  const handleTest = useCallback(async () => {
    if (!form.url.trim() || !form.username || (!form.password && !hasSavedPassword)) {
      showToast?.(t("请填写服务器地址、用户名和密码"), "warning");
      return;
    }
    setBusy(true);
    try {
      const password = await resolvePassword();
      const msg = await webdavTest(form.url, form.username, password);
      showToast?.(t("测试连接成功: ") + msg);
    } catch (e) {
      showToast?.(t("测试连接失败: ") + localizeError(e), "error");
    } finally {
      setBusy(false);
    }
  }, [form.url, form.username, form.password, hasSavedPassword, resolvePassword, showToast]);

  const handleSave = useCallback(async () => {
    if (!masterKey) {
      showToast?.(t("保险箱未解锁，无法保存同步凭据"), "error");
      return;
    }
    if (!form.url.trim() || !form.username || (!form.password && !hasSavedPassword)) {
      showToast?.(t("请填写服务器地址、用户名和密码"), "warning");
      return;
    }
    setBusy(true);
    try {
      const password = await resolvePassword();
      const enc = await encryptVault(password, masterKey);
      const normalized = normalizeWebdavUrl(form.url);
      await saveWebdavConfig(normalized, form.username, enc);
      setHasSavedPassword(true);
      setSavedConfig({ url: normalized, username: form.username });
      setForm((f) => ({ ...f, url: normalized, password: "" }));
      showToast?.(t("配置已保存"));
    } catch (e) {
      showToast?.(t("保存配置失败: ") + localizeError(e), "error");
    } finally {
      setBusy(false);
    }
  }, [masterKey, form.url, form.username, form.password, hasSavedPassword, resolvePassword, showToast]);

  const handleSync = useCallback(async () => {
    if (!form.url.trim() || !form.username || (!form.password && !hasSavedPassword)) {
      showToast?.(t("请填写服务器地址、用户名和密码"), "warning");
      return;
    }
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    try {
      await flushSave?.();
      const password = await resolvePassword();
      const { url, username } = form;

      const localRaw = await loadSecureVaultFile();
      if (!localRaw) throw new Error(t("本地保险箱文件不存在"));
      const localHash = await computeSha256(localRaw);
      const snapshot = readSnapshot();

      const server = await webdavStat(url, username, password);
      const serverKey = server.etag || server.last_modified || "";
      const decision = decideWebDavSyncAction({
        serverExists: server.exists,
        serverKey,
        localHash,
        snapshot,
      });

      if (decision === "noop") {
        showToast?.(t("已是最新，无需同步"));
        return;
      }
      if (decision === "upload") {
        await uploadLocal(url, username, password, localHash, localRaw);
        return;
      }
      if (decision === "download") {
        const dl = await webdavDownload(url, username, password);
        await applyDownload(dl.content, dl.stat.etag || dl.stat.last_modified || serverKey);
        return;
      }
      await trySmartMerge({
        url,
        username,
        password,
        localRaw,
        serverKey,
        useSavedPassword: false,
      });
    } catch (e) {
      showToast?.(t("同步失败: ") + localizeError(e), "error");
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }, [form, hasSavedPassword, flushSave, resolvePassword, uploadLocal, applyDownload, trySmartMerge, showToast]);

  /** 仅使用已保存的凭据解密密码（供后台自动同步调用，避免受表单编辑态干扰） */
  const resolveSavedPassword = useCallback(async (): Promise<string> => {
    if (!masterKey) throw new Error(t("保险箱未解锁，无法读取同步凭据"));
    const cfg = await getWebdavConfig();
    if (!cfg?.passwordEnc) throw new Error(t("请填写服务器地址、用户名和密码"));
    return await decryptVault(cfg.passwordEnc, masterKey);
  }, [masterKey]);

  const resolveItemConflicts = useCallback(async (choices: Record<string, "local" | "remote">) => {
    if (!pendingMerge || !masterKey) return;
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    try {
      const { finalJson } = await applyMergeResolutions(
        pendingMerge.mergedJson,
        pendingMerge.conflicts,
        choices
      );
      let salt = vaultSalt || "";
      if (!salt) {
        const localRaw = await loadSecureVaultFile();
        salt = splitRawVault(localRaw).salt;
      }
      const cipher = await encryptVault(finalJson, masterKey);
      const mergedRaw = `${salt}:${cipher}`;
      await saveSecureVaultFile(mergedRaw);
      if (!isLockedRef.current) {
        applyMergedVaultPayload?.(finalJson, cipher);
      }
      setPendingMerge(null);
      setConflict(false);

      const password = pendingMerge.useSavedPassword
        ? await resolveSavedPassword()
        : await resolvePassword();
      const stat = await webdavUpload(pendingMerge.url, pendingMerge.username, password);
      await saveVaultBaseFile(mergedRaw).catch(() => {});
      const newHash = await computeSha256(mergedRaw);
      const newServerKey = stat.etag || stat.last_modified || "";
      const now = new Date().toISOString();
      writeSnapshot({ serverKey: newServerKey, localHash: newHash, syncedAt: now });
      setLastSyncedAt(now);
      showToast?.(t("冲突已解决并完成同步"));
    } catch (e) {
      showToast?.(t("同步失败: ") + localizeError(e), "error");
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }, [pendingMerge, masterKey, vaultSalt, resolveSavedPassword, resolvePassword, applyMergedVaultPayload, showToast]);

  const resolveConflict = useCallback(async (choice: ConflictChoice) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    try {
      await flushSave?.();
      const targetUrl = pendingMerge?.url || form.url;
      const targetUsername = pendingMerge?.username || form.username;
      const password = pendingMerge?.useSavedPassword
        ? await resolveSavedPassword()
        : await resolvePassword();
      if (choice === "upload") {
        const localRaw = await loadSecureVaultFile();
        if (!localRaw) throw new Error(t("本地保险箱文件不存在"));
        const localHash = await computeSha256(localRaw);
        await uploadLocal(targetUrl, targetUsername, password, localHash, localRaw);
      } else {
        const dl = await webdavDownload(targetUrl, targetUsername, password);
        if (!isLockedRef.current) {
          await applyDownload(dl.content, dl.stat.etag || dl.stat.last_modified || "");
        }
      }
      setConflict(false);
      setPendingMerge(null);
    } catch (e) {
      showToast?.(t("同步失败: ") + localizeError(e), "error");
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }, [pendingMerge, form, flushSave, resolveSavedPassword, resolvePassword, uploadLocal, applyDownload, showToast]);

  const handleDisconnect = useCallback(async () => {
    if (!window.confirm(t("确定要断开 WebDAV 同步吗？已保存的服务器地址与凭据将被删除。"))) return;
    setBusy(true);
    try {
      await clearWebdavConfig();
      await clearVaultBaseFile().catch(() => {});
      try {
        localStorage.removeItem(SNAPSHOT_KEY);
      } catch {
        /* ignore */
      }
      setForm({ url: "", username: "", password: "" });
      setSavedConfig(null);
      setHasSavedPassword(false);
      setLastSyncedAt("");
      setPendingMerge(null);
      setConflict(false);
      showToast?.(t("已断开 WebDAV 同步"));
    } catch (e) {
      showToast?.(t("断开失败: ") + localizeError(e), "error");
    } finally {
      setBusy(false);
    }
  }, [showToast]);

  const toggleAutoSync = useCallback(() => {
    setAutoSync((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(AUTO_SYNC_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  // ---------- 自动同步：解锁后静默检查 ----------
  useEffect(() => {
    if (!isLocked) readyRef.current = false; // 每次解锁重新武装
  }, [isLocked]);

  useEffect(() => {
    if (isLocked || !masterKey || !autoSync || !hasSavedPassword || !savedConfig?.url) return;
    const { url, username } = savedConfig;
    const timer = setTimeout(async () => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        await flushSave?.();
        const password = await resolveSavedPassword();
        const localRaw = await loadSecureVaultFile();
        if (!localRaw) return;
        const localHash = await computeSha256(localRaw);
        const snapshot = readSnapshot();

        const server = await webdavStat(url, username, password);
        const serverKey = server.etag || server.last_modified || "";
        const decision = decideWebDavSyncAction({
          serverExists: server.exists,
          serverKey,
          localHash,
          snapshot,
        });

        if (decision === "upload") {
          await uploadLocal(url, username, password, localHash, localRaw);
        } else if (decision === "conflict") {
          await trySmartMerge({
            url,
            username,
            password,
            localRaw,
            serverKey,
            useSavedPassword: true,
          });
        } else if (decision === "download") {
          const dl = await webdavDownload(url, username, password);
          if (!isLockedRef.current) {
            await applyDownload(dl.content, dl.stat.etag || dl.stat.last_modified || serverKey);
          }
        }
      } catch {
        /* 解锁自动同步失败：静默，不打扰用户 */
      } finally {
        if (!isLockedRef.current) readyRef.current = true;
        inFlightRef.current = false;
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [isLocked, masterKey, autoSync, hasSavedPassword, savedConfig, flushSave, resolveSavedPassword, uploadLocal, applyDownload, trySmartMerge]);

  // ---------- 自动同步：本地保存后防抖 2s 上传 ----------
  useEffect(() => {
    if (isLocked || !masterKey || !autoSync || !hasSavedPassword || !savedConfig?.url) return;
    if (!readyRef.current) return; // 解锁后的初次加载不触发
    const { url, username } = savedConfig;
    const timer = setTimeout(async () => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        await flushSave?.();
        const password = await resolveSavedPassword();
        const localRaw = await loadSecureVaultFile();
        if (!localRaw) return;
        const localHash = await computeSha256(localRaw);
        const snapshot = readSnapshot();
        if (snapshot?.localHash === localHash) return; // 本地未变化

        const server = await webdavStat(url, username, password);
        const serverKey = server.etag || server.last_modified || "";
        const decision = decideWebDavSyncAction({
          serverExists: server.exists,
          serverKey,
          localHash,
          snapshot,
        });
        if (decision === "conflict") {
          await trySmartMerge({
            url,
            username,
            password,
            localRaw,
            serverKey,
            useSavedPassword: true,
          });
          return;
        }
        if (decision === "upload") {
          await uploadLocal(url, username, password, localHash, localRaw);
        }
      } catch (e) {
        // 自动上传失败：轻量提示，不阻塞本地保存
        showToast?.(t("自动同步上传失败: ") + localizeError(e), "error");
      } finally {
        inFlightRef.current = false;
      }
    }, 2000);
    return () => clearTimeout(timer);
  }, [vaultItems, folders, tombstones, isLocked, masterKey, autoSync, hasSavedPassword, savedConfig, flushSave, resolveSavedPassword, uploadLocal, trySmartMerge, showToast]);

  const dismissConflict = useCallback(() => {
    setConflict(false);
    setPendingMerge(null);
  }, []);

  return useMemo<WebDavSyncState>(() => ({
    loading,
    hasSavedPassword,
    configured,
    form,
    setForm,
    autoSync,
    toggleAutoSync,
    lastSyncedAt,
    busy,
    handleTest,
    handleSave,
    handleSync,
    handleDisconnect,
    conflict,
    pendingMerge,
    resolveItemConflicts,
    resolveConflict,
    dismissConflict,
  }), [
    loading, hasSavedPassword, configured, form, autoSync, toggleAutoSync,
    lastSyncedAt, busy, handleTest, handleSave, handleSync, handleDisconnect,
    conflict, pendingMerge, resolveItemConflicts, resolveConflict, dismissConflict,
  ]);
}
