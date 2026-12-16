// useWebDavSync.ts — WebDAV 同步状态与服务（v1.8.1）
// 从 WebDavCard 中提升出来，供设置页卡片与全局自动同步共用：
// - 配置/凭据管理（主密钥加密）
// - 手动操作：测试连接 / 保存 / 立即同步 / 断开
// - 事件驱动自动同步：解锁后静默检查、本地保存后防抖 2s 上传
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { t, localizeError } from "../i18n";
import type { VaultItem, VaultFolder } from "../types";
import { normalizeWebdavUrl } from "../utils/webdavUrl";
import { decideWebDavSyncAction } from "../utils/webdavSyncLogic";
import {
  webdavTest, webdavStat, webdavUpload, webdavDownload,
  getWebdavConfig, saveWebdavConfig, clearWebdavConfig,
  encryptVault, decryptVault,
  loadSecureVaultFile, saveSecureVaultFile, computeSha256,
} from "../utils/tauriBridge";

export type ConflictChoice = "upload" | "download";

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
  // 冲突
  conflict: boolean;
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
  isLocked: boolean;
  vaultItems: VaultItem[];
  folders: VaultFolder[];
  /** 同步前强制将防抖编辑落盘，避免上传旧密文或下载 reload 丢失未落盘修改 */
  flushSave?: () => Promise<void>;
  /** 轻提示（可选，用于自动同步失败的温和提醒） */
  showToast?: (msg: string, type?: "success" | "warning" | "error") => void;
}

export function useWebDavSync({
  masterKey,
  isLocked,
  vaultItems,
  folders,
  flushSave,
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

  /** 防止自动同步和手动操作并发 */
  const inFlightRef = useRef(false);
  /** 防止保存防抖在解锁后的初始数据加载时误触发上传 */
  const readyRef = useRef(false);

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

  /** 下载服务器数据 → 主密钥验证 → 替换本地并重新加载 */
  const applyDownload = useCallback(async (content: string, serverKey: string) => {
    const colonIdx = content.indexOf(":");
    if (colonIdx === -1) throw new Error(t("服务器文件格式无效"));
    const remoteSalt = content.substring(0, colonIdx);
    const ciphertext = content.substring(colonIdx + 1);
    if (!masterKey) throw new Error(t("保险箱未解锁，无法验证下载数据"));
    try {
      await decryptVault(ciphertext, masterKey);
    } catch (err) {
      const localRaw = await loadSecureVaultFile().catch(() => "");
      const localColon = localRaw.indexOf(":");
      const localSalt = localColon !== -1 ? localRaw.substring(0, localColon) : "";
      if (localSalt && remoteSalt && localSalt !== remoteSalt) {
        throw new Error(t("远端保险箱使用了不同的密钥盐（可能在其他设备重置或修改过主密码），无法直接解密，请通过备份对齐主密码"));
      }
      throw err;
    }
    await saveSecureVaultFile(content);
    const hash = await computeSha256(content);
    writeSnapshot({ serverKey, localHash: hash, syncedAt: new Date().toISOString() });
    showToast?.(t("已从服务器下载最新数据，正在重新加载…"));
    setTimeout(() => window.location.reload(), 1200);
  }, [masterKey, showToast]);

  /** 上传本地数据并更新快照 */
  const uploadLocal = useCallback(async (url: string, username: string, password: string, localHash: string) => {
    const stat = await webdavUpload(url, username, password);
    const serverKey = stat.etag || stat.last_modified || "";
    const now = new Date().toISOString();
    writeSnapshot({ serverKey, localHash, syncedAt: now });
    setLastSyncedAt(now);
    showToast?.(t("已上传到服务器"));
  }, [showToast]);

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
        await uploadLocal(url, username, password, localHash);
        return;
      }
      if (decision === "download") {
        const dl = await webdavDownload(url, username, password);
        await applyDownload(dl.content, dl.stat.etag || dl.stat.last_modified || serverKey);
        return;
      }
      setConflict(true);
    } catch (e) {
      showToast?.(t("同步失败: ") + localizeError(e), "error");
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }, [form, hasSavedPassword, flushSave, resolvePassword, uploadLocal, applyDownload, showToast]);

  const resolveConflict = useCallback(async (choice: ConflictChoice) => {
    setConflict(false);
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    try {
      await flushSave?.();
      const password = await resolvePassword();
      const { url, username } = form;
      if (choice === "upload") {
        const localRaw = await loadSecureVaultFile();
        if (!localRaw) throw new Error(t("本地保险箱文件不存在"));
        const localHash = await computeSha256(localRaw);
        await uploadLocal(url, username, password, localHash);
      } else {
        const dl = await webdavDownload(url, username, password);
        await applyDownload(dl.content, dl.stat.etag || dl.stat.last_modified || "");
      }
    } catch (e) {
      showToast?.(t("同步失败: ") + localizeError(e), "error");
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }, [form, flushSave, resolvePassword, uploadLocal, applyDownload, showToast]);

  const handleDisconnect = useCallback(async () => {
    if (!window.confirm(t("确定要断开 WebDAV 同步吗？已保存的服务器地址与凭据将被删除。"))) return;
    setBusy(true);
    try {
      await clearWebdavConfig();
      try {
        localStorage.removeItem(SNAPSHOT_KEY);
      } catch {
        /* ignore */
      }
      setForm({ url: "", username: "", password: "" });
      setSavedConfig(null);
      setHasSavedPassword(false);
      setLastSyncedAt("");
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

  /** 仅使用已保存的凭据解密密码（供后台自动同步调用，避免受表单编辑态干扰） */
  const resolveSavedPassword = useCallback(async (): Promise<string> => {
    if (!masterKey) throw new Error(t("保险箱未解锁，无法读取同步凭据"));
    const cfg = await getWebdavConfig();
    if (!cfg?.passwordEnc) throw new Error(t("请填写服务器地址、用户名和密码"));
    return await decryptVault(cfg.passwordEnc, masterKey);
  }, [masterKey]);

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

        if (decision === "upload" && !server.exists) {
          await uploadLocal(url, username, password, localHash);
        } else if (decision === "conflict") {
          setConflict(true); // 双端变更或远端无版本号 → 交给用户选择
        } else if (decision === "download") {
          const dl = await webdavDownload(url, username, password);
          await applyDownload(dl.content, dl.stat.etag || dl.stat.last_modified || serverKey);
        }
        readyRef.current = true;
      } catch {
        /* 解锁自动同步失败：静默，不打扰用户 */
      } finally {
        inFlightRef.current = false;
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [isLocked, masterKey, autoSync, hasSavedPassword, savedConfig, flushSave, resolveSavedPassword, uploadLocal, applyDownload]);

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
          setConflict(true); // 服务器也变了或无法确认远端未变 → 冲突
          return;
        }
        if (decision === "upload") {
          await uploadLocal(url, username, password, localHash);
        }
      } catch (e) {
        // 自动上传失败：轻量提示，不阻塞本地保存
        showToast?.(t("自动同步上传失败: ") + localizeError(e), "error");
      } finally {
        inFlightRef.current = false;
      }
    }, 2000);
    return () => clearTimeout(timer);
  }, [vaultItems, folders, isLocked, masterKey, autoSync, hasSavedPassword, savedConfig, flushSave, resolveSavedPassword, uploadLocal, showToast]);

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
    resolveConflict,
    dismissConflict: () => setConflict(false),
  }), [
    loading, hasSavedPassword, configured, form, autoSync, toggleAutoSync,
    lastSyncedAt, busy, handleTest, handleSave, handleSync, handleDisconnect,
    conflict, resolveConflict,
  ]);
}
