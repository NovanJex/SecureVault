import React, { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense } from "react";
import {
  Lock,
  KeyRound,
  ShieldCheck,
  ShieldAlert,
  Folder,
  FolderPlus,
  ChevronDown,
  Plus,
  Trash2,
  Edit3,
  Copy,
  Check,
  Eye,
  EyeOff,
  Search,
  Sparkles,
  Download,
  RefreshCw,
  FileText,
  ChevronRight,
  User,
  CreditCard,
  AlertTriangle,
  XCircle,
  Clock,
  ExternalLink,
  LockKeyholeOpen,
  FileCheck2,
  RotateCcw,
  X,
  Star,
  Settings,
  Upload,
  Chrome,
  Globe,
  FileKey,
  DatabaseBackup,
  Printer
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import {
  isHarmonyOS,
  platformWriteClipboard as writeText,
  platformSaveDialog as save,
  platformOpenDialog as open,
  platformGetVersion as getVersion,
  platformCheckUpdate as check,
  platformRelaunch as relaunch,
  platformOpenUrl as shellOpen,
  platformInvoke as invoke,
} from './utils/platformBridge';
import { ItemType, VaultItem, VaultFolder } from "./types";
import { secureRandomIndex } from "./utils/vaultStorage";
import { computeSha256, decryptVault, deriveMasterKey, exportKdbx, importKdbx } from "./utils/tauriBridge";
import { DEFAULT_FOLDER_NAME, normalizeFolderName } from "./utils/vaultStorage";
import { useVault } from "./hooks/useVault";
import { usePasswordGenerator } from "./hooks/usePasswordGenerator";
import { useSecurityAudit } from "./hooks/useSecurityAudit";
import { LockScreen } from "./components/LockScreen";
import { DeleteConfirmModal } from "./components/DeleteConfirmModal";
import { ImportPasswordModal } from "./components/ImportPasswordModal";
import { SplashScreen } from "./components/SplashScreen";
import { CredentialDetail } from "./components/CredentialDetail";
import { BrowserImportPreview } from "./components/BrowserImportPreview";
import { DatePicker } from "./components/DatePicker";
import UpdateModal, { type UpdatePhase } from "./components/UpdateModal";
import UpToDateModal from "./components/UpToDateModal";
import WebDavCard from "./components/WebDavCard";
import WebDavConflictModal from "./components/WebDavConflictModal";
import LocalBackupCard from "./components/LocalBackupCard";
import AboutModal from "./components/AboutModal";
import { useWebDavSync } from "./hooks/useWebDavSync";
import { importBrowserFile, checkDuplicates, type ImportResult } from "./utils/browserImport";
import { convertKdbxPayload } from "./utils/kdbxImport";
import { extractOtpSecret } from "./utils/otp";
import { isExpired, daysUntilExpiry } from "./utils/dateUtils";
import { getModKeyLabel, isEditableTarget, isMacPlatform, resolveDesktopShortcut } from "./utils/shortcuts";
import { t, tf, localizeError, isZh } from "./i18n";

const SecurityAudit = lazy(() =>
  import("./components/SecurityAudit").then((m) => ({ default: m.SecurityAudit }))
);
const PasswordGenerator = lazy(() =>
  import("./components/PasswordGenerator").then((m) => ({ default: m.PasswordGenerator }))
);
const BrowserExtensionHub = lazy(() =>
  import("./components/BrowserExtensionHub").then((m) => ({ default: m.BrowserExtensionHub }))
);
const EmergencyKitModal = lazy(() => import("./components/EmergencyKitModal"));

/** 全局 Toast 语义类型 */
export type ToastType = "success" | "warning" | "error";

export default function App() {
  // ===== 保险箱核心 Hook =====
  const {
    isLocked, vaultLoaded, isFirstTime,
    isDeriving, derivationProgress, unlockError,
    vaultItems, folders, autoLockTimeout, tombstones,
    selectedKdf, setSelectedKdf,
    createMasterPassword, unlockVault, lockVault, flushSave, forceResetVault, changeMasterPassword,
    setVaultItems, setFolders, setAutoLockTimeout, setUnlockError,
    recordTombstones, applyMergedVaultPayload,
    masterKey, vaultSalt,
    exportData, importData,
  } = useVault();

  // ===== UI 本地状态 =====
  const [enteredPassword, setEnteredPassword] = useState<string>("");

  // 文件夹管理
  const [newFolderName, setNewFolderName] = useState<string>("");
  const [showFolderModal, setShowFolderModal] = useState<boolean>(false);
  const [folderError, setFolderError] = useState<string>("");
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState<string>("");

  const getTimeoutLabel = (minutes: number) => tf.timeout(minutes);

  // 过滤与搜索状态
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedFolder, setSelectedFolder] = useState<string>("all"); // 'all'=全部, 'favorites'=收藏, 或指定文件夹名
  const [selectedItemType, setSelectedItemType] = useState<"all" | ItemType>("all");

  // 选择与表单状态
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [formType, setFormType] = useState<ItemType>("login");
  const [deleteConfirm, setDeleteConfirm] = useState<{
    type: "item" | "folder";
    id: string;
    name: string;
    /** item 删除模式：trash=移入回收站（默认），erase=彻底删除（仅回收站内） */
    mode?: "trash" | "erase";
  } | null>(null);

  // 临时表单字段
  const [formTitle, setFormTitle] = useState("");
  const [formFolder, setFormFolder] = useState(DEFAULT_FOLDER_NAME);
  // 清空最近生成记录的二次确认
  const [clearHistoryConfirm, setClearHistoryConfirm] = useState(false);
  // 关于弹窗
  const [aboutOpen, setAboutOpen] = useState(false);
  // 离线应急恢复卡弹窗
  const [emergencyKitOpen, setEmergencyKitOpen] = useState(false);
  // 键盘方向键列表高亮索引
  const [focusedListIndex, setFocusedListIndex] = useState(-1);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const itemFormRef = useRef<HTMLFormElement | null>(null);
  const focusedCardRef = useRef<HTMLDivElement | null>(null);
  const isMac = useMemo(() => isMacPlatform(), []);
  const modKeyLabel = getModKeyLabel(isMac);
  const [isFormFolderDropdownOpen, setIsFormFolderDropdownOpen] = useState(false);
  const [formUsername, setFormUsername] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [formUrl, setFormUrl] = useState("");
  const [formCardName, setFormCardName] = useState("");
  const [formCardNumber, setFormCardNumber] = useState("");
  const [formCardExpiry, setFormCardExpiry] = useState("");
  const [formCardCvv, setFormCardCvv] = useState("");
  const [formIdentityName, setFormIdentityName] = useState("");
  const [formIdentityEmail, setFormIdentityEmail] = useState("");
  const [formIdentityPhone, setFormIdentityPhone] = useState("");
  const [formIdentityAddress, setFormIdentityAddress] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [formCustomFields, setFormCustomFields] = useState<Array<{ key: string; value: string }>>([]);
  const [formOtpSecret, setFormOtpSecret] = useState("");
  const [formExpiresAt, setFormExpiresAt] = useState("");

  // 密码明文/暗文显示映射
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});

  // ===== 密码生成器 Hook =====
  const {
    genType, setGenType,
    genConfig, setGenConfig,
    passphraseWords, setPassphraseWords,
    passphraseSeparator, setPassphraseSeparator,
    passphraseCapitalize, setPassphraseCapitalize,
    passphraseAddNumber, setPassphraseAddNumber,
    generatedPass, generatorHistory,
    generatePassword, saveGeneratedToHistory, clearGeneratorHistory,
    calculateEntropy, calculatePassphraseEntropy,
  } = usePasswordGenerator();

  const clipboardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 活跃条目（排除回收站）——统计 / 审计 / 常规视图共用
  const activeItems = useMemo(() => vaultItems.filter(i => !i.deletedAt), [vaultItems]);

  // ===== 安全审计 Hook =====
  const { isAuditScanning, hasAuditScanned, handleStartAudit, auditResult, getStrength } = useSecurityAudit(activeItems);
  // pendingSaveRef 已移入 useVault Hook

  // Toast 通知
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showForceResetConfirm, setShowForceResetConfirm] = useState<boolean>(false);

  // 导入/导出状态
  const [importStrategy, setImportStrategy] = useState<"merge" | "overwrite">("merge");
  const [jsonImportExpanded, setJsonImportExpanded] = useState(false);
  const [showImportPasswordModal, setShowImportPasswordModal] = useState<boolean>(false);
  const [importBackupData, setImportBackupData] = useState<any>(null);
  const [importPassword, setImportPassword] = useState<string>("");
  const [importPasswordError, setImportPasswordError] = useState<string>("");
  const [isImportDecrypting, setIsImportDecrypting] = useState(false);
  const [importDecryptProgress, setImportDecryptProgress] = useState("");

  // 浏览器密码导入
  const [showBrowserImport, setShowBrowserImport] = useState(false);
  const [browserImportResult, setBrowserImportResult] = useState<ImportResult | null>(null);
  const [browserImportDups, setBrowserImportDups] = useState(0);
  const [browserImportStrategy, setBrowserImportStrategy] = useState<"merge" | "skip-duplicates">("merge");

  // KeePass KDBX 导入（选择文件后需输入 KDBX 密码）
  const [showKdbxImportModal, setShowKdbxImportModal] = useState(false);
  const [pendingKdbxPath, setPendingKdbxPath] = useState<string>("");
  const [kdbxImportPassword, setKdbxImportPassword] = useState("");
  const [kdbxImportError, setKdbxImportError] = useState("");
  const [isKdbxImporting, setIsKdbxImporting] = useState(false);

  // KeePass KDBX 导出（需输入 KDBX 独立密码）
  const [showKdbxExportModal, setShowKdbxExportModal] = useState(false);
  const [kdbxExportPassword, setKdbxExportPassword] = useState("");
  const [kdbxExportConfirm, setKdbxExportConfirm] = useState("");
  const [kdbxExportError, setKdbxExportError] = useState("");
  const [isKdbxExporting, setIsKdbxExporting] = useState(false);

  // 修改主密码
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [changePwOld, setChangePwOld] = useState("");
  const [changePwNew, setChangePwNew] = useState("");
  const [changePwConfirm, setChangePwConfirm] = useState("");
  const [changePwError, setChangePwError] = useState("");
  const [changePwNewKdf, setChangePwNewKdf] = useState<"argon2id" | "pbkdf2">("argon2id");
  const [isChangingPw, setIsChangingPw] = useState(false);
  const [changePwProgress, setChangePwProgress] = useState("");
  const [showChangePwOld, setShowChangePwOld] = useState(false);
  const [showChangePwNew, setShowChangePwNew] = useState(false);
  const [showChangePwConfirm, setShowChangePwConfirm] = useState(false);
  const [autoLockOpen, setAutoLockOpen] = useState(false);

  // ===== 启动 Splash =====
  const [isInitializingApp, setIsInitializingApp] = useState(true);
  const [initialLoadingStep, setInitialLoadingStep] = useState(t("🔐 正在准备安全存储…"));

  useEffect(() => {
    const steps = [
      t("🔐 正在准备安全存储…"),
      t("⚙️ 正在加载密码保护模块…"),
      t("🛡️ 正在校验本地数据…"),
      t("✅ 准备就绪"),
    ];
    let currentStep = 0;
    let finishTimer: ReturnType<typeof setTimeout> | null = null;
    const interval = setInterval(() => {
      currentStep++;
      if (currentStep < steps.length) {
        setInitialLoadingStep(steps[currentStep]);
      } else {
        clearInterval(interval);
        finishTimer = setTimeout(() => setIsInitializingApp(false), 400);
      }
    }, 320);
    return () => {
      clearInterval(interval);
      if (finishTimer) clearTimeout(finishTimer);
    };
  }, []);

  // 软件更新（Tauri updater）
  const [appVersion, setAppVersion] = useState<string>("");
  const [updaterChecking, setUpdaterChecking] = useState(false);
  const [updaterStatus, setUpdaterStatus] = useState<string>("");
  const [updaterAvailable, setUpdaterAvailable] = useState<null | { version: string; body?: string }>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updatePhase, setUpdatePhase] = useState<UpdatePhase>("idle");
  const [updateProgress, setUpdateProgress] = useState(0);
  const [updateError, setUpdateError] = useState("");
  const [upToDateModalOpen, setUpToDateModalOpen] = useState(false);
  // NEW 徽章 = 有可用更新（派生状态）：升级到新版本重启后 updaterAvailable 为空，徽章自然消失
  const updateBadge = !!updaterAvailable;
  useEffect(() => {
    getVersion().then(setAppVersion).catch(() => {});
  }, []);
  const isHarmonyPlatform = isHarmonyOS();
  const isLinuxPlatform = !isHarmonyPlatform && navigator.platform.toLowerCase().includes("linux");

  // 每次启动静默检查更新（不等解锁；Linux 走 AppImageUpdate 不检查，失败静默）
  // 不做 24h 节流：发布新版本后，重新打开应用即可发现更新并显示 NEW 徽章
  useEffect(() => {
    if (isLinuxPlatform) return;
    const timer = setTimeout(async () => {
      try {
        const update = await check();
        if (update) {
          setUpdaterAvailable({ version: update.version, body: update.body || "" });
        }
      } catch {
        /* 静默：网络受限或尚未发布新版本，不打扰用户 */
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [isLinuxPlatform]);

  /** 打开更新弹窗 */
  const openUpdateModal = () => {
    setUpdatePhase("idle");
    setUpdateProgress(0);
    setUpdateError("");
    setUpdateModalOpen(true);
  };

  const handleCheckUpdate = async () => {
    if (isLinuxPlatform) {
      setUpdaterStatus(t("Linux 版请通过 AppImageUpdate 更新（已内置 .zsync 更新信息）"));
      return;
    }
    setUpdaterChecking(true);
    setUpdaterStatus("");
    setUpdaterAvailable(null);
    try {
      const update = await check();
      if (update) {
        setUpdaterAvailable({ version: update.version, body: update.body || "" });
        setUpdaterStatus(""); // 按钮本身已显示「发现新版本 vX」，避免重复
        openUpdateModal();
      } else {
        setUpToDateModalOpen(true);
      }
    } catch (e) {
      console.error("检查更新失败:", e);
      // 404（尚未发布 latest.json）或网络不可达时给出可读提示；
      // 原始错误已由上方 console.error 记录，不拼接显示以免撑开卡片
      setUpdaterStatus(
        /Could not fetch a valid release JSON|Failed to fetch|Network request|timed out|dns error|error sending request/i.test(String(e))
          ? t("暂时无法获取更新信息：可能尚未发布新版本，或无法访问 GitHub（网络受限）。")
          : t("❌ 检查更新失败") + ": " + localizeError(e)
      );
    } finally {
      setUpdaterChecking(false);
    }
  };

  /** 弹窗内安装：驱动进度条状态机 */
  const handleInstallUpdate = async () => {
    setUpdatePhase("downloading");
    setUpdateProgress(0);
    setUpdateError("");
    try {
      const update = await check();
      if (!update) {
        setUpdatePhase("idle");
        setUpdaterStatus(t("已是最新版本"));
        return;
      }
      if (!update.downloadAndInstall) {
        setUpdatePhase("idle");
        setUpdateModalOpen(false);
        await shellOpen(`https://github.com/NovanJex/SecureVault/releases/tag/v${update.version}`);
        return;
      }
      let downloaded = 0, total = 0;
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength || 0;
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          if (total > 0) setUpdateProgress(Math.round((downloaded / total) * 100));
        } else if (event.event === "Finished") {
          setUpdatePhase("installing");
        }
      });
      await relaunch();
    } catch (e) {
      console.error("安装更新失败:", e);
      setUpdatePhase("error");
      setUpdateError(
        /Failed to fetch|Network request|timed out|dns error|error sending request/i.test(String(e))
          ? t("下载更新失败，请检查网络后重试。")
          : t("❌ 安装更新失败") + ": " + localizeError(e)
      );
    }
  };

  // 清理剪贴板计时器
  useEffect(() => {
    return () => {
      if (clipboardTimerRef.current) clearTimeout(clipboardTimerRef.current);
    };
  }, []);

  // 持有最新 handleLockVault 引用，避免自动锁定定时器闭包陈旧
  const handleLockVaultRef = useRef<(silent?: boolean) => Promise<void>>(async () => {});

  // 自动锁定超时计时器（墙钟校验 + 高频事件 1s 节流，兼容合盖休眠后唤醒即锁）
  useEffect(() => {
    if (isLocked || autoLockTimeout === 0) return;

    const timeoutMs = autoLockTimeout * 60 * 1000;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let lastActiveAt = Date.now();
    let lockedByTimeout = false;

    const triggerAutoLock = async () => {
      if (lockedByTimeout) return;
      lockedByTimeout = true;
      if (timeoutId) clearTimeout(timeoutId);
      await handleLockVaultRef.current(true);
      showToast(t("由于长时间无操作，保险箱已自动安全锁定！"), "warning");
    };

    const scheduleLock = () => {
      if (timeoutId) clearTimeout(timeoutId);
      const remaining = Math.max(0, timeoutMs - (Date.now() - lastActiveAt));
      timeoutId = setTimeout(() => {
        void triggerAutoLock();
      }, remaining);
    };

    const checkWallClock = () => {
      if (Date.now() - lastActiveAt >= timeoutMs) {
        void triggerAutoLock();
      } else {
        scheduleLock();
      }
    };

    const handleActivity = () => {
      const now = Date.now();
      if (now - lastActiveAt >= timeoutMs) {
        void triggerAutoLock();
        return;
      }
      if (now - lastActiveAt < 1000) return;
      lastActiveAt = now;
      scheduleLock();
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") checkWallClock();
    };

    const events = ["mousemove", "keydown", "mousedown", "click", "scroll", "touchstart"];
    events.forEach((event) => {
      window.addEventListener(event, handleActivity, { passive: true });
    });
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", checkWallClock);

    scheduleLock();

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      events.forEach((event) => {
        window.removeEventListener(event, handleActivity);
      });
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", checkWallClock);
    };
  }, [isLocked, autoLockTimeout]);

  // Toast 辅助方法（useCallback 保持引用稳定，避免依赖它的 effect 重复执行）
  const showToast = useCallback((msg: string, type: ToastType = "success") => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message: msg, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // WebDAV 同步服务（自动同步、手动操作、全局冲突状态与条目级智能合并）
  const webdav = useWebDavSync({
    masterKey,
    vaultSalt,
    isLocked,
    vaultItems,
    folders,
    tombstones,
    flushSave,
    applyMergedVaultPayload,
    showToast,
  });

  // 以下函数已移入 usePasswordGenerator / useSecurityAudit Hook

  /** 打点：更新条目的最近使用时间（随自动保存机制持久化） */
  const touchItem = (id: string) => {
    setVaultItems(prev => prev.map(i => i.id === id ? { ...i, lastUsedAt: new Date().toISOString() } : i));
  };

  const copyToClipboard = async (text: string, label: string, touchId?: string) => {
    if (!text) return;
    try {
      await writeText(text);
      if (touchId) touchItem(touchId);
      showToast(tf.copied(label));

      // 防剪贴板泄漏计时器（15 秒后清空，单次定时器避免每秒触发整树重渲染）
      if (clipboardTimerRef.current) {
        clearTimeout(clipboardTimerRef.current);
      }
      clipboardTimerRef.current = setTimeout(() => {
        clipboardTimerRef.current = null;
        writeText("").catch(() => {});
      }, 15000);
    } catch (err) {
      console.error("剪贴板写入失败:", err);
      showToast(t("剪贴板访问失败"), "warning");
    }
  };

  // 创建主密码 -- 委托给 useVault Hook
  const handleCreateMasterPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const ok = await createMasterPassword(enteredPassword);
      if (!ok) return;
      setEnteredPassword("");
      showToast(t("密码安全保险箱创建成功！"));
    } catch {
      // 错误已在 Hook 中设置到 unlockError
    }
  };

  // 解锁保险箱 -- 委托给 useVault Hook
  const handleUnlockVault = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const ok = await unlockVault(enteredPassword);
      if (!ok) return;
      setEnteredPassword("");
      showToast(t("保险箱已成功解锁！数据加载完毕。"));
    } catch {
      // 错误已在 Hook 中设置
    }
  };

  const openExternalUrl = async (rawUrl: string) => {
    const trimmed = rawUrl.trim();
    if (!trimmed) return;
    const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        showToast(t("不支持打开该协议链接"), "warning");
        return;
      }
      await shellOpen(parsed.href);
    } catch {
      showToast(t("网址格式无效，无法打开"), "warning");
    }
  };

  const handleLockVault = async (silent = false) => {
    // 立即清空剪贴板倒计时与剪贴板内容，防止锁屏后密码残留
    if (clipboardTimerRef.current) {
      clearTimeout(clipboardTimerRef.current);
      clipboardTimerRef.current = null;
      writeText("").catch(() => {});
    }

    await lockVault();

    // 清除界面与表单中残留的所有明文敏感状态
    setRevealedPasswords({});
    setSelectedItemId(null);
    setIsEditing(false);
    setIsCreating(false);
    setFormTitle("");
    setFormUsername("");
    setFormPassword("");
    setFormUrl("");
    setFormCardName("");
    setFormCardNumber("");
    setFormCardExpiry("");
    setFormCardCvv("");
    setFormIdentityName("");
    setFormIdentityEmail("");
    setFormIdentityPhone("");
    setFormIdentityAddress("");
    setFormNotes("");
    setFormCustomFields([]);
    setFormOtpSecret("");
    setFormExpiresAt("");
    setShowFormPassword(false);

    // 清空修改主密码、KDBX/JSON/浏览器导入导出、生成器历史状态并关闭业务弹窗
    setShowChangePassword(false);
    setChangePwOld("");
    setChangePwNew("");
    setChangePwConfirm("");
    setChangePwError("");
    setShowChangePwOld(false);
    setShowChangePwNew(false);
    setShowChangePwConfirm(false);

    setShowKdbxImportModal(false);
    setPendingKdbxPath("");
    setKdbxImportPassword("");
    setKdbxImportError("");
    setShowKdbxExportModal(false);
    setKdbxExportPassword("");
    setKdbxExportConfirm("");
    setKdbxExportError("");

    setShowImportPasswordModal(false);
    setImportBackupData(null);
    setImportPassword("");
    setImportPasswordError("");
    setIsImportDecrypting(false);
    setImportDecryptProgress("");

    setShowBrowserImport(false);
    setBrowserImportResult(null);
    setBrowserImportDups(0);

    setShowFolderModal(false);
    setNewFolderName("");
    setFolderError("");
    setDeleteConfirm(null);
    setClearHistoryConfirm(false);
    setAboutOpen(false);
    setEmergencyKitOpen(false);
    setFocusedListIndex(-1);
    setSearchQuery("");
    setEditingFolderId(null);
    setEditingFolderName("");
    setUpToDateModalOpen(false);
    setUpdateModalOpen(false);
    webdav.dismissConflict();
    clearGeneratorHistory(true);

    if (!silent) showToast(t("保险箱已锁定，数据已从内存清除"));
  };
  handleLockVaultRef.current = handleLockVault;

  const handleForceResetVault = async () => {
    try {
      await forceResetVault();
      setEnteredPassword("");
      setShowForceResetConfirm(false);
      showToast(t("保险箱已成功强制重置并清空所有旧数据！"));
    } catch {
      showToast(t("强制重置失败，请重试"), "error");
    }
  };

  const RESERVED_FOLDER_NAMES = new Set([
    "all", "favorites", "trash", "audit", "generator", "settings", "extension",
    "默认", "default", "未分类", "未分组", "uncategorized",
  ]);

  // 新建文件夹
  const handleAddFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const nameTrimmed = newFolderName.trim();
    if (!nameTrimmed) {
      setFolderError(t("⚠️ 文件夹分类名称不能为空！"));
      return;
    }
    if (RESERVED_FOLDER_NAMES.has(nameTrimmed.toLowerCase())) {
      setFolderError(t("⚠️ 该名称为系统保留名称，请换一个！"));
      return;
    }

    const isDuplicate = folders.some(f => f.name.toLowerCase() === nameTrimmed.toLowerCase());
    if (isDuplicate) {
      setFolderError(t("⚠️ 文件夹分类名称已存在！"));
      return;
    }
    
    const newFolder: VaultFolder = {
      id: `folder-${Date.now()}`,
      name: nameTrimmed,
      icon: "folder"
    };

    setFolders(prev => [...prev, newFolder]);
    setNewFolderName("");
    setFolderError("");
    setShowFolderModal(false);
    showToast(tf.folderCreated(newFolder.name));
  };

  // 重命名文件夹
  const handleRenameFolder = (id: string, oldName: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) {
      showToast(t("文件夹名称不能为空！"), "warning");
      return;
    }
    if (RESERVED_FOLDER_NAMES.has(trimmed.toLowerCase())) {
      showToast(t("该名称为系统保留名称，请换一个！"), "warning");
      return;
    }
    if (trimmed === oldName) {
      setEditingFolderId(null);
      return;
    }
    const exists = folders.some(f => f.id !== id && f.name.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      showToast(t("已存在同名文件夹！"), "warning");
      return;
    }

    const now = new Date().toISOString();
    setFolders(prev => prev.map(f => f.id === id ? { ...f, name: trimmed } : f));
    setVaultItems(prev => prev.map(item => item.folder === oldName ? { ...item, folder: trimmed, updatedAt: now } : item));
    if (selectedFolder === oldName) {
      setSelectedFolder(trimmed);
    }
    setEditingFolderId(null);
    showToast(tf.folderRenamed(trimmed));
  };

  // 删除文件夹
  const handleDeleteFolder = (folderId: string, folderName: string) => {
    setDeleteConfirm({
      type: "folder",
      id: folderId,
      name: folderName
    });
  };

  // calculateStrength 已移入 useSecurityAudit Hook (使用 getStrength 代替)

  // 从条目同步表单字段（查看、重新编辑时共用，避免脏草稿或类型错乱）
  const populateFormFromItem = (item: VaultItem) => {
    setFormType(item.type);
    setFormTitle(item.title);
    setFormFolder(item.folder);
    setFormUsername(item.username || "");
    setFormPassword(item.password || "");
    setFormUrl(item.url || "");
    setFormCardName(item.cardName || "");
    setFormCardNumber(item.cardNumber || "");
    setFormCardExpiry(item.cardExpiry || "");
    setFormCardCvv(item.cardCvv || "");
    setFormIdentityName(item.identityName || "");
    setFormIdentityEmail(item.identityEmail || "");
    setFormIdentityPhone(item.identityPhone || "");
    setFormIdentityAddress(item.identityAddress || "");
    setFormNotes(item.notes || "");
    setFormCustomFields(Object.entries(item.customFields || {}).map(([key, value]) => ({ key, value })));
    setFormOtpSecret(item.otpSecret || "");
    setFormExpiresAt(item.expiresAt || "");
    setShowFormPassword(false);
  };

  // 填充表单（查看条目不修改 vaultItems，避免点击查看即触发全库重加密与 WebDAV 上传）
  const handleSelectItem = (item: VaultItem) => {
    setSelectedItemId(item.id);
    setIsEditing(false);
    setIsCreating(false);
    populateFormFromItem(item);
  };

  const handleStartEdit = (item: VaultItem) => {
    populateFormFromItem(item);
    setIsEditing(true);
  };

  const handleStartCreate = (type: ItemType) => {
    setIsCreating(true);
    setIsEditing(false);
    setSelectedFolder("all");
    setSelectedItemId(null);
    setFormType(type);

    setFormTitle("");
    setFormFolder(DEFAULT_FOLDER_NAME);
    setFormUsername("");
    setFormPassword("");
    setFormUrl("");
    setFormCardName("");
    setFormCardNumber("");
    setFormCardExpiry("");
    setFormCardCvv("");
    setFormIdentityName("");
    setFormIdentityEmail("");
    setFormIdentityPhone("");
    setFormIdentityAddress("");
    setFormNotes("");
    setFormCustomFields([]);
    setFormOtpSecret("");
    setFormExpiresAt("");
    setShowFormPassword(false);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      showToast(t("凭证标题不能为空！"), "warning");
      return;
    }

    const calculatedStr = formType === "login"
      ? getStrength(formPassword || "")
      : "strong";

    // 自动重置过滤条件以确保证据保存后在列表中可见
    setSelectedFolder("all");
    setSelectedItemType("all");
    setSearchQuery("");

    if (isCreating) {
      const newItem: VaultItem = {
        id: `item-${Date.now()}`,
        type: formType,
        title: formTitle,
        folder: formFolder,
        username: formUsername,
        password: formPassword,
        url: formUrl,
        cardName: formCardName,
        cardNumber: formCardNumber,
        cardExpiry: formCardExpiry,
        cardCvv: formCardCvv,
        identityName: formIdentityName,
        identityEmail: formIdentityEmail,
        identityPhone: formIdentityPhone,
        identityAddress: formIdentityAddress,
        notes: formNotes,
        customFields: Object.fromEntries(formCustomFields.filter(f => f.key.trim()).map(f => [f.key.trim(), f.value])),
        otpSecret: (() => {
          const v = formOtpSecret.trim();
          if (!v) return undefined;
          const parsed = extractOtpSecret(v);
          if (!parsed) showToast(t("TOTP 密钥格式无效，已忽略保存"), "warning");
          return parsed;
        })(),
        expiresAt: formExpiresAt || undefined,
        strength: calculatedStr,
        updatedAt: new Date().toISOString(),
        isFavorite: false,
        ignoreSecurityWarning: false
      };

      setVaultItems(prev => [newItem, ...prev]);
      setSelectedItemId(newItem.id);
      setIsCreating(false);
      showToast(t("条目已保存并加密"));
    } else if (selectedItemId) {
      setVaultItems(prev => prev.map(item => {
        if (item.id === selectedItemId) {
          return {
            ...item,
            title: formTitle,
            folder: formFolder,
            username: formUsername,
            password: formPassword,
            passwordHistory: item.password && formPassword !== item.password
              ? [{ password: item.password, changedAt: new Date().toISOString() }, ...(item.passwordHistory || [])].slice(0, 5)
              : item.passwordHistory,
            url: formUrl,
            cardName: formCardName,
            cardNumber: formCardNumber,
            cardExpiry: formCardExpiry,
            cardCvv: formCardCvv,
            identityName: formIdentityName,
            identityEmail: formIdentityEmail,
            identityPhone: formIdentityPhone,
            identityAddress: formIdentityAddress,
            notes: formNotes,
            customFields: Object.fromEntries(formCustomFields.filter(f => f.key.trim()).map(f => [f.key.trim(), f.value])),
            otpSecret: (() => {
              const v = formOtpSecret.trim();
              if (!v) return undefined;
              const parsed = extractOtpSecret(v);
              if (!parsed) showToast(t("TOTP 密钥格式无效，已忽略保存"), "warning");
              return parsed;
            })(),
            expiresAt: formExpiresAt || undefined,
            strength: calculatedStr,
            updatedAt: new Date().toISOString()
          };
        }
        return item;
      }));
      setIsEditing(false);
      showToast(t("修改已保存"));
    }
  };

  const handleDeleteItem = (id: string, title: string) => {
    setDeleteConfirm({
      type: "item",
      id: id,
      name: title,
      mode: "trash"
    });
  };

  /** 回收站内：彻底删除（走“安全擦除”确认） */
  const handleEraseItem = (id: string, title: string) => {
    setDeleteConfirm({ type: "item", id, name: title, mode: "erase" });
  };

  /** 回收站内：恢复条目 */
  const handleRestoreItem = (id: string) => {
    const now = new Date().toISOString();
    setVaultItems(prev => prev.map(item => item.id === id ? { ...item, deletedAt: undefined, updatedAt: now } : item));
    showToast(t("条目已恢复到保险箱"));
  };

  const confirmDeleteAction = () => {
    if (!deleteConfirm) return;
    if (deleteConfirm.type === "item") {
      if (deleteConfirm.mode === "erase") {
        // 彻底删除：真正从保险箱移除并记录墓碑（防止多端 WebDAV 合并时被旧端复活）
        setVaultItems(prev => prev.filter(item => item.id !== deleteConfirm.id));
        recordTombstones([deleteConfirm.id]);
        showToast(tf.itemDeleted(deleteConfirm.name));
      } else {
        // 软删除：移入回收站
        const now = new Date().toISOString();
        setVaultItems(prev => prev.map(item =>
          item.id === deleteConfirm.id && !item.deletedAt ? { ...item, deletedAt: now, updatedAt: now } : item
        ));
        showToast(tf.itemTrashed(deleteConfirm.name));
      }
      setSelectedItemId(null);
    } else {
      const now = new Date().toISOString();
      setFolders(prev => prev.filter(f => f.id !== deleteConfirm.id));
      setVaultItems(prev => prev.map(item => item.folder === deleteConfirm.name ? { ...item, folder: DEFAULT_FOLDER_NAME, updatedAt: now } : item));
      if (selectedFolder === deleteConfirm.name) {
        setSelectedFolder("all");
      }
      showToast(tf.folderDeleted(deleteConfirm.name));
    }
    setDeleteConfirm(null);
  };

  const toggleFavorite = (id: string) => {
    const now = new Date().toISOString();
    setVaultItems(prev => prev.map(item => {
      if (item.id === id) {
        return { ...item, isFavorite: !item.isFavorite, updatedAt: now };
      }
      return item;
    }));
  };

  const toggleIgnoreWarning = (id: string) => {
    const now = new Date().toISOString();
    setVaultItems(prev => prev.map(item => {
      if (item.id === id) {
        const newVal = !item.ignoreSecurityWarning;
        showToast(newVal ? t("已忽略该条目的密码安全诊断告警") : t("已恢复该条目的密码安全诊断告警"));
        return { ...item, ignoreSecurityWarning: newVal, updatedAt: now };
      }
      return item;
    }));
  };

  const handleFixVulnerableItem = (itemId: string) => {
    // 生成 20 位密码学安全随机密码
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+-=[]{}|;:,.<>?";
    let strongPass = "";
    for (let i = 0; i < 20; i++) {
      strongPass += chars[secureRandomIndex(chars.length)];
    }

    setVaultItems(prev => prev.map(item => {
      if (item.id === itemId) {
        return {
          ...item,
          password: strongPass,
          passwordHistory: item.password
            ? [{ password: item.password, changedAt: new Date().toISOString() }, ...(item.passwordHistory || [])].slice(0, 5)
            : item.passwordHistory,
          strength: "strong",
          updatedAt: new Date().toISOString()
        };
      }
      return item;
    }));

    showToast(t("已自动为该条目安全更新 20 位高强随机密码！"));
  };

  /** 恢复历史密码：选中历史值设为当前，当前密码自动入历史 */
  const handleRestorePassword = (itemId: string, index: number) => {
    setVaultItems(prev => prev.map(item => {
      if (item.id !== itemId) return item;
      const hist = item.passwordHistory || [];
      const target = hist[index];
      if (!target) return item;
      const now = new Date().toISOString();
      const rest = hist.filter((_, i) => i !== index);
      const newHist = (item.password
        ? [{ password: item.password, changedAt: now }, ...rest]
        : rest
      ).slice(0, 5);
      return {
        ...item,
        password: target.password,
        passwordHistory: newHist,
        strength: getStrength(target.password),
        updatedAt: now,
      };
    }));
    showToast(t("已恢复历史密码"));
  };

  const handleExportData = async () => {
    const dataStr = await exportData();
    if (!dataStr) {
      showToast(t("保险箱未解锁，无法导出"), "warning");
      return;
    }

    try {
      const filePath = await save({
        filters: [{ name: t('SecureVault 备份'), extensions: ['json'] }],
        defaultPath: `SecureVault_Backup_${new Date().toISOString().slice(0, 10)}.json`,
      });
      if (!filePath) return;

      await invoke('write_export_file', { path: filePath, content: dataStr });
      showToast(t("备份已导出（AES-256-GCM 加密）"));
    } catch (e) {
      console.error("导出失败:", e);
      showToast(t("导出备份失败，请重试"), "error");
    }
  };

  const processImportData = async (data: any, strategy: "merge" | "overwrite") => {
    if (!data || typeof data !== "object") {
      showToast(t("无效的备份数据，请确保格式正确"), "error");
      return;
    }

    if (data.isEncrypted && data.encryptedPayload && data.salt) {
      if (!masterKey) {
        // 保险箱未解锁 → 弹出密码输入模态框
        setImportBackupData(data);
        setImportStrategy(strategy);
        setShowImportPasswordModal(true);
        return;
      }
      // 已解锁 → 尝试用当前密钥解密
      try {
        await importData(JSON.stringify(data), strategy);
        showToast(t("主密码正确，数据已加载"));
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err || "");
        if (msg.includes(t("备份文件完整性校验失败：数据可能已损坏或被篡改"))) {
          showToast(msg, "error");
          return;
        }
        setImportBackupData(data);
        setImportStrategy(strategy);
        setShowImportPasswordModal(true);
      }
      return;
    }

    // 未加密的旧版备份：必须校验包含有效的凭证数组，避免任意 JSON 在 overwrite 模式下清空保险箱
    const rawItems = Array.isArray(data.vaultItems) ? data.vaultItems : Array.isArray(data.items) ? data.items : null;
    if (!rawItems) {
      showToast(t("无效的备份数据，请确保格式正确"), "error");
      return;
    }
    const normalizedUnencrypted = {
      vaultItems: rawItems,
      folders: Array.isArray(data.folders) ? data.folders : [],
    };
    await importData(JSON.stringify(normalizedUnencrypted), strategy);
    showToast(t("载入的备份文件未加密（旧格式）"), "warning");
  };

  // 通过 Tauri 文件对话框导入备份
  const handleImportFile = async () => {
    try {
      const selected = await open({
        filters: [{ name: t('JSON 备份'), extensions: ['json'] }],
        multiple: false,
      });

      if (!selected) return; // 用户取消选择

      // Tauri v2 的 open() 单选时返回文件路径字符串
      const filePath = selected as string;
      const content = await invoke<string>('read_export_file', { path: filePath });
      const data = JSON.parse(content);

      // 调用导入处理
      await processImportData(data, importStrategy);
    } catch (err) {
      console.error("导入文件失败:", err);
      showToast(t("备份文件读取或解析失败"), "error");
    }
  };

  // 浏览器密码 CSV 导入
  const handleBrowserImport = async () => {
    try {
      const selected = await open({
        filters: [{ name: t('密码导入文件'), extensions: ['csv', 'json'] }],
        multiple: false,
      });
      if (!selected) return;

      const filePath = Array.isArray(selected) ? selected[0] : selected as string;
      if (!filePath) return;

      let content: string;
      try {
        content = await invoke<string>('read_export_file', { path: filePath });
      } catch (e) {
        console.error("读取文件失败:", e);
        showToast(tf.fileReadFailed(localizeError(e)), "error");
        return;
      }

      let result: ImportResult;
      try {
        result = importBrowserFile(content);
      } catch (e) {
        console.error("CSV 解析失败:", e);
        showToast(tf.csvParseError(localizeError(e)), "error");
        return;
      }

      if (result.browserType === "unknown" || result.items.length === 0) {
        setBrowserImportResult(result);
        setBrowserImportDups(0);
        setShowBrowserImport(true);
        return;
      }

      const dupCheck = checkDuplicates(result.items, activeItems);
      setBrowserImportDups(dupCheck.duplicates);
      setBrowserImportResult({ ...result, items: dupCheck.items });
      setShowBrowserImport(true);
    } catch (err) {
      console.error("浏览器导入失败:", err);
      showToast(tf.importFailed(localizeError(err)), "error");
    }
  };

  // ===== KeePass KDBX 导入 =====
  const handleKdbxImport = async () => {
    try {
      const selected = await open({
        filters: [{ name: t('KeePass 数据库'), extensions: ['kdbx'] }],
        multiple: false,
      });
      if (!selected) return;

      const filePath = Array.isArray(selected) ? selected[0] : selected as string;
      if (!filePath) return;

      setPendingKdbxPath(filePath);
      setKdbxImportPassword("");
      setKdbxImportError("");
      setShowKdbxImportModal(true);
    } catch (err) {
      console.error("KDBX 导入失败:", err);
      showToast(tf.importFailed(localizeError(err)), "error");
    }
  };

  const handleKdbxImportPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kdbxImportPassword) {
      setKdbxImportError(t("请输入该 KDBX 文件的密码"));
      return;
    }
    if (!pendingKdbxPath) return;

    setIsKdbxImporting(true);
    setKdbxImportError("");
    try {
      const raw = await importKdbx(pendingKdbxPath, kdbxImportPassword);
      const payload = JSON.parse(raw);
      if (!payload.items || payload.items.length === 0) {
        setKdbxImportError(t("该 KDBX 文件中没有有效的密码记录"));
        setIsKdbxImporting(false);
        return;
      }

      // 复用浏览器导入预览流程
      const result = convertKdbxPayload(payload);
      const dupCheck = checkDuplicates(result.items, activeItems);
      setBrowserImportDups(dupCheck.duplicates);
      setBrowserImportResult({ ...result, items: dupCheck.items });
      setShowBrowserImport(true);

      // 关闭密码输入弹窗
      setShowKdbxImportModal(false);
      setPendingKdbxPath("");
      setKdbxImportPassword("");
    } catch (err) {
      console.error("KDBX 解密失败:", err);
      setKdbxImportError(`❌ ${localizeError(err)}`);
    } finally {
      setIsKdbxImporting(false);
    }
  };

  // ===== KeePass KDBX 导出 =====
  const handleKdbxExport = () => {
    if (!masterKey || isLocked) {
      showToast(t("保险箱未解锁，无法导出"), "warning");
      return;
    }
    setKdbxExportPassword("");
    setKdbxExportConfirm("");
    setKdbxExportError("");
    setShowKdbxExportModal(true);
  };

  const handleKdbxExportConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kdbxExportPassword || kdbxExportPassword.length < 4) {
      setKdbxExportError(t("KDBX 密码至少需要 4 位"));
      return;
    }
    if (kdbxExportPassword !== kdbxExportConfirm) {
      setKdbxExportError(t("两次输入的密码不一致"));
      return;
    }

    setIsKdbxExporting(true);
    setKdbxExportError("");
    try {
      const filePath = await save({
        filters: [{ name: t('KeePass 数据库'), extensions: ['kdbx'] }],
        defaultPath: `SecureVault_${new Date().toISOString().slice(0, 10)}.kdbx`,
      });
      if (!filePath) {
        setIsKdbxExporting(false);
        return;
      }

      await exportKdbx(filePath, JSON.stringify({ items: activeItems }), kdbxExportPassword);
      showToast(t("已导出 KeePass KDBX 数据库！"));
      setShowKdbxExportModal(false);
      setKdbxExportPassword("");
      setKdbxExportConfirm("");
    } catch (err) {
      console.error("KDBX 导出失败:", err);
      setKdbxExportError(tf.exportFailed(localizeError(err)));
    } finally {
      setIsKdbxExporting(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangePwError("");

    if (!changePwNew.trim() || changePwNew.length < 8) {
      setChangePwError(t("新主密码长度至少需要 8 位"));
      return;
    }
    if (changePwNew !== changePwConfirm) {
      setChangePwError(t("两次输入的新密码不一致"));
      return;
    }

    setIsChangingPw(true);
    setChangePwProgress("");
    const delay = (ms: number) => new Promise(r => setTimeout(r, ms));
    try {
      setChangePwProgress(t("🔑 正在验证旧密码..."));
      await delay(200);
      await changeMasterPassword(changePwOld, changePwNew, changePwNewKdf);

      setChangePwProgress(t("🔐 正在用新密码重新加密保险箱…"));
      await delay(150);

      setChangePwProgress(t("✅ 主密码修改成功！即将锁定..."));
      showToast(t("主密码修改成功！请用新密码重新解锁"));

      setTimeout(() => {
        handleLockVault(true);
        setShowChangePassword(false);
        setChangePwOld(""); setChangePwNew(""); setChangePwConfirm("");
        setShowChangePwOld(false); setShowChangePwNew(false); setShowChangePwConfirm(false);
        setChangePwProgress("");
        setIsChangingPw(false);
      }, 800);
    } catch (err) {
      const msg = String(err || "");
      const isDecryptErr = msg.includes("ERR_DECRYPT") || msg.includes("ERR_KDF") || msg.includes("ERR_KEY");
      setChangePwError(isDecryptErr ? t("❌ 旧密码错误，请重新输入") : `❌ ${localizeError(err)}`);
      setIsChangingPw(false);
      setChangePwProgress("");
    }
  };

  const handleBrowserImportConfirm = () => {
    if (!browserImportResult) return;

    const dupSuffix = t(" (重复)");
    const toImport = browserImportStrategy === "skip-duplicates"
      ? browserImportResult.items.filter(i => !i.title.endsWith(dupSuffix))
      : browserImportResult.items.map(i =>
          i.title.endsWith(dupSuffix) ? { ...i, title: i.title.slice(0, -dupSuffix.length) } : i
        );

    if (toImport.length > 0) {
      setVaultItems(prev => [
        ...toImport.map((i) => ({ ...i, folder: normalizeFolderName(i.folder) })),
        ...prev,
      ]);
      // 自动创建导入涉及的所有文件夹（文件夹名同样归一化）
      const normalizedNames: string[] = Array.from<string>(new Set<string>(browserImportResult.folderNames.map(normalizeFolderName)));
      const newFolders = normalizedNames.filter(
        fn => !folders.some(f => f.name === fn)
      );
      if (newFolders.length > 0) {
        setFolders(prev => [...prev, ...newFolders.map(fn => ({
          id: `folder-import-${crypto.randomUUID()}`, name: fn, icon: "folder" as const
        }))]);
      }
      showToast(tf.browserImported(toImport.length));
    }

    setShowBrowserImport(false);
    setBrowserImportResult(null);
  };

  // 处理导入密码模态框提交 — 含进度动画
  const handleImportPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importBackupData || !importPassword.trim()) {
      setImportPasswordError(t("请输入备份文件的密码"));
      return;
    }

    setIsImportDecrypting(true);
    setImportPasswordError("");

    try {
      setImportDecryptProgress(t("🔓 正在验证主密码…"));
      await new Promise(r => setTimeout(r, 150));
      const key = await deriveMasterKey(importPassword, importBackupData.salt, importBackupData.kdf);

      setImportDecryptProgress(t("📂 正在读取备份文件…"));
      await new Promise(r => setTimeout(r, 150));
      const decrypted = await decryptVault(importBackupData.encryptedPayload, key);

      // 校验 SHA-256 完整性（与 useVault.importData 保持一致）
      if (importBackupData.checksum) {
        const actualChecksum = await computeSha256(decrypted);
        if (actualChecksum !== importBackupData.checksum) {
          throw new Error(t("备份文件完整性校验失败：数据可能已损坏或被篡改"));
        }
      }

      const payload = JSON.parse(decrypted);
      if (!payload || !Array.isArray(payload.vaultItems)) {
        throw new Error(t("无效的备份数据，请确保格式正确"));
      }

      setImportDecryptProgress(t("📥 正在导入凭证数据..."));
      await new Promise(r => setTimeout(r, 150));
      const data = { vaultItems: payload.vaultItems, folders: Array.isArray(payload.folders) ? payload.folders : [] };
      await importData(JSON.stringify(data), importStrategy);

      setIsImportDecrypting(false);
      setImportDecryptProgress("");
      showToast(t("备份已恢复"));

      setShowImportPasswordModal(false);
      setImportBackupData(null);
      setImportPassword("");
    } catch {
      setIsImportDecrypting(false);
      setImportDecryptProgress("");
      setImportPasswordError(t("❌ 密码错误或备份文件已损坏"));
    }
  };

  // handleStartAudit 已移入 useSecurityAudit Hook

  // 审计诊断：使用 useSecurityAudit 计算的 auditResult
  const { totalCount, weakCount, reusedCount, compromisedCount, ignoredCount, passMap } = auditResult;
  // 去重统计存在弱密码/复用/泄露风险的条目数，避免同一条目被重复计数
  const auditIssueCount = useMemo(() => {
    return activeItems.filter((i) => {
      if (!i.password || i.ignoreSecurityWarning) return false;
      return getStrength(i.password) === "weak" || (passMap[i.password] || 0) > 1;
    }).length;
  }, [activeItems, getStrength, passMap]);

  // 统一 Escape 键逐级返回：优先关闭内联弹窗，其次关闭下拉/编辑表单，最后退出凭证详情页
  useEffect(() => {
    if (isLocked) return;
    const anyExternalModalOpen =
      showImportPasswordModal || (showBrowserImport && !!browserImportResult) ||
      !!deleteConfirm || aboutOpen || emergencyKitOpen || upToDateModalOpen || (updateModalOpen && !!updaterAvailable);
    const anyInlineOpen =
      showFolderModal || showKdbxImportModal || showKdbxExportModal || clearHistoryConfirm || !!webdav.conflict;
    const anyNavigableView =
      isFormFolderDropdownOpen || isCreating || isEditing || selectedItemId !== null;
    if (!anyInlineOpen && (!anyNavigableView || anyExternalModalOpen)) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing) return;
      if (webdav.conflict) {
        if (!webdav.busy) webdav.dismissConflict();
      } else if (clearHistoryConfirm) {
        setClearHistoryConfirm(false);
      } else if (showKdbxExportModal && !isKdbxExporting) {
        setShowKdbxExportModal(false);
        setKdbxExportPassword("");
        setKdbxExportConfirm("");
        setKdbxExportError("");
      } else if (showKdbxImportModal && !isKdbxImporting) {
        setShowKdbxImportModal(false);
        setPendingKdbxPath("");
        setKdbxImportPassword("");
        setKdbxImportError("");
      } else if (showFolderModal) {
        setShowFolderModal(false);
      } else if (!anyExternalModalOpen) {
        if (isFormFolderDropdownOpen) {
          setIsFormFolderDropdownOpen(false);
        } else if (isCreating || isEditing) {
          setIsCreating(false);
          setIsEditing(false);
        } else if (selectedItemId !== null) {
          setSelectedItemId(null);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isLocked,
    showFolderModal, showKdbxImportModal, showKdbxExportModal, clearHistoryConfirm, webdav,
    isKdbxImporting, isKdbxExporting,
    showImportPasswordModal, showBrowserImport, browserImportResult, deleteConfirm,
    aboutOpen, emergencyKitOpen, upToDateModalOpen, updateModalOpen, updaterAvailable,
    isFormFolderDropdownOpen, isCreating, isEditing, selectedItemId,
  ]);

  useEffect(() => {
    setFocusedListIndex(-1);
  }, [searchQuery, selectedFolder, selectedItemType]);

  const selectedItem = vaultItems.find(item => item.id === selectedItemId) || null;

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vaultItems.filter(item => {
      // 回收站视角只显示已删除条目；其他视角一律排除回收站条目
      const inTrash = !!item.deletedAt;
      if (selectedFolder === "trash") {
        if (!inTrash) return false;
      } else if (inTrash) {
        return false;
      }

      const matchesSearch = !q ||
        item.title.toLowerCase().includes(q) ||
        (item.username && item.username.toLowerCase().includes(q)) ||
        (item.url && item.url.toLowerCase().includes(q)) ||
        (item.notes && item.notes.toLowerCase().includes(q)) ||
        (item.folder && item.folder.toLowerCase().includes(q)) ||
        (item.cardName && item.cardName.toLowerCase().includes(q)) ||
        (item.cardNumber && item.cardNumber.toLowerCase().includes(q)) ||
        (item.identityName && item.identityName.toLowerCase().includes(q)) ||
        (item.identityEmail && item.identityEmail.toLowerCase().includes(q)) ||
        (item.identityPhone && item.identityPhone.toLowerCase().includes(q)) ||
        (item.identityAddress && item.identityAddress.toLowerCase().includes(q)) ||
        (item.customFields && Object.entries(item.customFields).some(
          ([k, v]) => k.toLowerCase().includes(q) || v.toLowerCase().includes(q)
        ));

      if (!matchesSearch) return false;

      // 回收站视角不做文件夹/类型过滤（全量展示）
      if (selectedFolder !== "trash") {
        if (selectedFolder === "favorites") {
          if (!item.isFavorite) return false;
        } else if (selectedFolder !== "all") {
          if (item.folder !== selectedFolder) return false;
        }

        if (selectedItemType !== "all") {
          if (item.type !== selectedItemType) return false;
        }
      }

      return true;
    }).sort((a, b) => {
      // 回收站按删除时间倒序；常规视图按最近使用（无则修改时间）倒序
      if (selectedFolder === "trash") return (b.deletedAt || "").localeCompare(a.deletedAt || "");
      return (b.lastUsedAt || b.updatedAt).localeCompare(a.lastUsedAt || a.updatedAt);
    });
  }, [vaultItems, selectedFolder, searchQuery, selectedItemType]);

  // 跨平台桌面快捷键（macOS ⌘ / Win-Linux-HarmonyOS Ctrl）
  useEffect(() => {
    if (isLocked) return;
    const anyModalOpen =
      showImportPasswordModal || (showBrowserImport && !!browserImportResult) ||
      !!deleteConfirm || aboutOpen || emergencyKitOpen || upToDateModalOpen ||
      (updateModalOpen && !!updaterAvailable) || showFolderModal || showKdbxImportModal ||
      showKdbxExportModal || clearHistoryConfirm || !!webdav.conflict;
    const inNonListPanel =
      selectedFolder === "audit" || selectedFolder === "generator" ||
      selectedFolder === "settings" || selectedFolder === "extension";
    const inFormView = isCreating || isEditing;
    const inDetailView = !inNonListPanel && !inFormView && selectedItemId !== null;
    const inListView = !inNonListPanel && !inFormView && selectedItemId === null;

    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveDesktopShortcut(e, {
        isMac,
        isLocked,
        anyModalOpen,
        inDetailView,
        inFormView,
        inListView,
        isEditable: isEditableTarget(e.target),
        isSearchInput: e.target === searchInputRef.current,
      });
      if (!action) return;

      if (action === "focus-search") {
        e.preventDefault();
        if (inNonListPanel) setSelectedFolder("all");
        if (selectedItemId !== null) setSelectedItemId(null);
        if (isCreating || isEditing) {
          setIsCreating(false);
          setIsEditing(false);
        }
        requestAnimationFrame(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        });
      } else if (action === "new-item") {
        e.preventDefault();
        handleStartCreate("login");
      } else if (action === "save-form") {
        e.preventDefault();
        itemFormRef.current?.requestSubmit();
      } else if (action === "lock-vault") {
        e.preventDefault();
        void handleLockVaultRef.current();
      } else if (action === "copy-password") {
        if (selectedItem?.password) {
          e.preventDefault();
          copyToClipboard(selectedItem.password, t("密码"), selectedItem.id);
        }
      } else if (action === "copy-username") {
        if (selectedItem?.username) {
          e.preventDefault();
          copyToClipboard(selectedItem.username, t("账号"), selectedItem.id);
        }
      } else if (action === "list-next" && filteredItems.length > 0) {
        e.preventDefault();
        setFocusedListIndex((prev) => (prev + 1) % filteredItems.length);
      } else if (action === "list-prev" && filteredItems.length > 0) {
        e.preventDefault();
        setFocusedListIndex((prev) => (prev <= 0 ? filteredItems.length - 1 : prev - 1));
      } else if (action === "list-open" && filteredItems.length > 0) {
        const targetIdx = focusedListIndex >= 0 ? focusedListIndex : (searchQuery.trim() ? 0 : -1);
        if (targetIdx >= 0 && filteredItems[targetIdx] && !filteredItems[targetIdx].deletedAt) {
          e.preventDefault();
          handleSelectItem(filteredItems[targetIdx]);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isMac, isLocked, showImportPasswordModal, showBrowserImport, browserImportResult,
    deleteConfirm, aboutOpen, emergencyKitOpen, upToDateModalOpen, updateModalOpen,
    updaterAvailable, showFolderModal, showKdbxImportModal, showKdbxExportModal,
    clearHistoryConfirm, webdav.conflict, selectedFolder, isCreating, isEditing,
    selectedItemId, selectedItem, filteredItems, focusedListIndex, searchQuery,
  ]);

  // 列表收缩时修正焦点索引，并确保方向键高亮卡片自动滚入视口
  useEffect(() => {
    if (focusedListIndex >= filteredItems.length) {
      setFocusedListIndex(filteredItems.length - 1);
    } else if (focusedListIndex >= 0) {
      focusedCardRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [focusedListIndex, filteredItems.length]);

  // 审计统计来自 useSecurityAudit Hook (auditResult)

  return (
    <div className="h-screen bg-slate-50 text-slate-900 flex flex-col antialiased relative overflow-hidden select-none">
      {/* 1.1 PREMIUM APP INITIALIZATION SPLASH */}
      <SplashScreen visible={isInitializingApp} loadingStep={initialLoadingStep} />

      {/* Dynamic Toast System */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={`pointer-events-none fixed top-5 left-1/2 -translate-x-1/2 z-50 max-w-md bg-white/95 backdrop-blur-md text-slate-800 pl-2.5 pr-4 py-2 rounded-2xl text-[13px] font-medium border flex items-center gap-2.5 shadow-[0_10px_30px_-8px_rgba(15,23,42,0.14),0_2px_6px_-1px_rgba(15,23,42,0.06)] ${
              toast.type === "error"
                ? "border-rose-200/80"
                : toast.type === "warning"
                  ? "border-amber-200/80"
                  : "border-slate-200/90"
            }`}
          >
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ring-1 ${
                toast.type === "error"
                  ? "bg-rose-50 text-rose-600 ring-rose-200/80"
                  : toast.type === "warning"
                    ? "bg-amber-50 text-amber-600 ring-amber-200/80"
                    : "bg-emerald-50 text-emerald-600 ring-emerald-200/80"
              }`}
            >
              {toast.type === "error" ? (
                <XCircle className="w-4 h-4 shrink-0" />
              ) : toast.type === "warning" ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <ShieldCheck className="w-4 h-4 shrink-0" />
              )}
            </span>
            <span className="leading-relaxed">{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CORE PROTOYPE CONTENT AREA */}
      <div className="flex-1 flex flex-col overflow-hidden relative">
                
                {/* 2.1 LOCKED STATE -- 使用 LockScreen 组件 */}
                {isLocked ? (
                    <LockScreen
                      isFirstTime={isFirstTime}
                      isDeriving={isDeriving}
                      derivationProgress={derivationProgress}
                      unlockError={unlockError}
                      enteredPassword={enteredPassword}
                      setEnteredPassword={setEnteredPassword}
                      selectedKdf={selectedKdf}
                      setSelectedKdf={setSelectedKdf}
                      showForceResetConfirm={showForceResetConfirm}
                      setShowForceResetConfirm={setShowForceResetConfirm}
                      onCreateMasterPassword={handleCreateMasterPassword}
                      onUnlockVault={handleUnlockVault}
                      onForceReset={handleForceResetVault}
                    />
                ) : (
                  
                  /* 2.2 UNLOCKED VAULT CONTENT */
                  <div className="flex-1 flex flex-col md:flex-row overflow-hidden w-full bg-slate-50 text-slate-800">
                    
                    {/* LEFT PANEL: VAULT SIDEBAR */}
                    <div className="w-full md:w-60 bg-slate-50 border-r border-slate-200 shrink-0 flex flex-col overflow-hidden shadow-sm">
                      
                      {/* Scrollable Sidebar Content */}
                      <div className="flex-1 overflow-y-auto p-3 flex flex-col space-y-3.5">
                        
                        {/* Add Item Quick Button */}
                        <div className="flex space-x-2">
                          <button
                            onClick={() => handleStartCreate("login")}
                            className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-3 rounded-md text-xs flex items-center justify-center space-x-1.5 transition-colors shadow-sm cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                            <span>{t("新建凭证")}</span>
                          </button>
                          
                          <button
                            onClick={() => {
                              setNewFolderName("");
                              setFolderError("");
                              setShowFolderModal(true);
                            }}
                            className="bg-white hover:bg-slate-100 text-slate-600 p-2 rounded-md border border-slate-200 transition-colors shadow-sm cursor-pointer"
                            title={t("新建文件夹")}
                          >
                            <FolderPlus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Categories / Standard Folders */}
                        <div className="space-y-4 font-sans">
                          <div>
                            <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1.5 px-2">{t("常用视角")}</p>
                            <div className="space-y-0.5">
                              <button
                                onClick={() => { setSelectedFolder("all"); setSelectedItemType("all"); setSelectedItemId(null); setIsCreating(false); setIsEditing(false); }}
                                className={`w-full text-left px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                  selectedFolder === "all" && selectedItemType === "all"
                                    ? "bg-blue-50 text-blue-700"
                                    : "text-slate-600 hover:bg-slate-200"
                                }`}
                              >
                                <span className="flex items-center space-x-2">
                                  <LockKeyholeOpen className="w-3.5 h-3.5" />
                                  <span>{t("所有本地条目")}</span>
                                </span>
                                <span className="text-[10px] bg-slate-200/60 text-slate-600 px-1.5 py-0.5 rounded font-mono">{activeItems.length}</span>
                              </button>

                              <button
                                onClick={() => { setSelectedFolder("favorites"); setSelectedItemType("all"); setSelectedItemId(null); setIsCreating(false); setIsEditing(false); }}
                                className={`w-full text-left px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                  selectedFolder === "favorites"
                                    ? "bg-blue-50 text-blue-700"
                                    : "text-slate-600 hover:bg-slate-200"
                                }`}
                              >
                                <span className="flex items-center space-x-2">
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>{t("星标收藏")}</span>
                                </span>
                                <span className="text-[10px] bg-slate-200/60 text-slate-600 px-1.5 py-0.5 rounded font-mono">
                                  {activeItems.filter(i => i.isFavorite).length}
                                </span>
                              </button>

                              <button
                                onClick={() => { setSelectedFolder("generator"); setSelectedItemType("all"); setSelectedItemId(null); setIsCreating(false); setIsEditing(false); }}
                                className={`w-full text-left px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                  selectedFolder === "generator"
                                    ? "bg-indigo-50 text-indigo-700"
                                    : "text-slate-600 hover:bg-slate-200"
                                }`}
                              >
                                <span className="flex items-center space-x-2">
                                  <KeyRound className="w-3.5 h-3.5" />
                                  <span>{t("智能密码生成器")}</span>
                                </span>
                              </button>

                              <button
                                onClick={() => { setSelectedFolder("audit"); setSelectedItemType("all"); setSelectedItemId(null); setIsCreating(false); setIsEditing(false); }}
                                className={`w-full text-left px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                  selectedFolder === "audit"
                                    ? "bg-rose-50 text-rose-700"
                                    : "text-slate-600 hover:bg-slate-200"
                                }`}
                              >
                                <span className="flex items-center space-x-2">
                                  <ShieldAlert className={`w-3.5 h-3.5 ${selectedFolder === "audit" ? "text-rose-600" : "text-slate-500 animate-pulse"}`} />
                                  <span>{t("安全智能审计")}</span>
                                </span>
                                {auditIssueCount > 0 ? (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded font-mono font-bold bg-rose-100 text-rose-800 animate-bounce">
                                    {auditIssueCount}
                                  </span>
                                ) : ignoredCount > 0 ? (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded font-mono font-bold bg-amber-100 text-amber-800 animate-bounce">
                                    {ignoredCount}
                                  </span>
                                ) : (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded font-mono font-bold bg-emerald-100 text-emerald-800">
                                    0
                                  </span>
                                )}
                              </button>

                              <button
                                onClick={() => { setSelectedFolder("extension"); setSelectedItemType("all"); setSelectedItemId(null); setIsCreating(false); setIsEditing(false); }}
                                className={`w-full text-left px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                  selectedFolder === "extension"
                                    ? "bg-indigo-50 text-indigo-700"
                                    : "text-slate-600 hover:bg-slate-200"
                                }`}
                              >
                                <span className="flex items-center space-x-2">
                                  <Chrome className={`w-3.5 h-3.5 ${selectedFolder === "extension" ? "text-indigo-600" : ""}`} />
                                  <span>{t("浏览器插件包")}</span>
                                </span>
                              </button>

                              <button
                                onClick={() => { setSelectedFolder("trash"); setSelectedItemType("all"); setSelectedItemId(null); setIsCreating(false); setIsEditing(false); }}
                                className={`w-full text-left px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                  selectedFolder === "trash"
                                    ? "bg-slate-200/60 text-slate-900"
                                    : "text-slate-600 hover:bg-slate-200"
                                }`}
                              >
                                <span className="flex items-center space-x-2">
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>{t("回收站")}</span>
                                </span>
                                <span className="text-[10px] bg-slate-200/60 text-slate-600 px-1.5 py-0.5 rounded font-mono">
                                  {vaultItems.filter(i => i.deletedAt).length}
                                </span>
                              </button>
                            </div>
                          </div>

                          {/* Types selector */}
                          <div>
                            <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1.5 px-2">{t("按模版过滤")}</p>
                            <div className="space-y-0.5">
                              {[
                                { id: "login", label: t("常规账号"), icon: User, textClass: "text-blue-700", bgClass: "bg-blue-50/70 border-l-2 border-blue-500", iconBg: "bg-blue-100 text-blue-600" },
                                { id: "card", label: t("虚拟卡券"), icon: CreditCard, textClass: "text-emerald-700", bgClass: "bg-emerald-50/70 border-l-2 border-emerald-500", iconBg: "bg-emerald-100 text-emerald-600" },
                                { id: "note", label: t("安全备忘"), icon: FileText, textClass: "text-sky-700", bgClass: "bg-sky-50/70 border-l-2 border-sky-500", iconBg: "bg-sky-100 text-sky-600" },
                                { id: "identity", label: t("密保资料"), icon: FileCheck2, textClass: "text-amber-700", bgClass: "bg-amber-50/70 border-l-2 border-amber-500", iconBg: "bg-amber-100 text-amber-600" }
                              ].map((t) => {
                                const IconComp = t.icon;
                                const isSelected = selectedItemType === t.id;
                                return (
                                  <button
                                    key={t.id}
                                    onClick={() => { setSelectedItemType(t.id as any); setSelectedFolder("all"); setSelectedItemId(null); setIsCreating(false); setIsEditing(false); }}
                                    className={`w-full text-left px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center justify-between transition-colors duration-150 border border-transparent cursor-pointer ${
                                      isSelected
                                        ? `${t.bgClass} ${t.textClass} shadow-sm`
                                        : "text-slate-600 hover:bg-slate-100"
                                    }`}
                                  >
                                    <span className="flex items-center space-x-2">
                                      <IconComp className={`w-3.5 h-3.5 ${isSelected ? t.textClass : "text-slate-500"}`} />
                                      <span>{t.label}</span>
                                    </span>
                                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono transition-colors ${
                                      isSelected ? `${t.iconBg} font-bold` : "bg-slate-200/60 text-slate-600"
                                    }`}>
                                      {activeItems.filter(i => i.type === t.id).length}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Folders List */}
                          <div>
                            <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1.5 px-2">{t("自定义文件夹")}</p>
                            <div className="space-y-0.5 max-h-52 overflow-y-auto overflow-x-hidden pr-1">
                              {folders.map((f) => {
                                const isEditingFolder = editingFolderId === f.id;
                                return (
                                  <div 
                                    key={f.id} 
                                    className={`group flex items-center justify-between px-3.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                                      selectedFolder === f.name
                                        ? "bg-slate-200/60 text-slate-900"
                                        : "text-slate-600 hover:bg-slate-200"
                                    }`}
                                  >
                                    {isEditingFolder ? (
                                      <div className="flex items-center space-x-1.5 w-full py-0.5 min-w-0">
                                        <Folder className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                        <input
                                          type="text"
                                          autoFocus
                                          value={editingFolderName}
                                          onChange={(e) => setEditingFolderName(e.target.value)}
                                          onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                              handleRenameFolder(f.id, f.name, editingFolderName);
                                              } else if (e.key === "Escape") {
                                                e.stopPropagation();
                                                setEditingFolderId(null);
                                              }
                                            }}
                                            className="flex-1 min-w-0 bg-white border border-indigo-400 rounded px-1.5 py-0.5 text-xs outline-none text-slate-800"
                                        />
                                        <button
                                          onClick={() => handleRenameFolder(f.id, f.name, editingFolderName)}
                                          className="text-emerald-600 hover:text-emerald-700 p-0.5 rounded transition-colors cursor-pointer shrink-0"
                                          title={t("保存")}
                                        >
                                          <Check className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          onClick={() => setEditingFolderId(null)}
                                          className="text-slate-400 hover:text-slate-500 p-0.5 rounded transition-colors cursor-pointer shrink-0"
                                          title={t("取消")}
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    ) : (
                                      <>
                                        <button
                                          onClick={() => { setSelectedFolder(f.name); setSelectedItemType("all"); setSelectedItemId(null); setIsCreating(false); setIsEditing(false); }}
                                          className="flex-1 text-left flex items-center space-x-2 truncate cursor-pointer"
                                        >
                                          <Folder className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                          <span className="truncate">{f.name}</span>
                                        </button>
                                        <div className="flex items-center space-x-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                                          <button 
                                            onClick={() => {
                                              setEditingFolderId(f.id);
                                              setEditingFolderName(f.name);
                                            }}
                                            className="text-slate-400 hover:text-indigo-600 transition-colors p-0.5 rounded cursor-pointer"
                                            title={t("重命名")}
                                          >
                                            <Edit3 className="w-3.5 h-3.5" />
                                          </button>
                                          <button 
                                            onClick={() => handleDeleteFolder(f.id, f.name)}
                                            className="text-slate-400 hover:text-rose-500 transition-colors p-0.5 rounded cursor-pointer"
                                            title={t("删除文件夹")}
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </>
                                    )}
                                  </div>
                                );
                              })}
                              {folders.length === 0 && (
                                <p className="text-[10px] text-slate-400 px-3.5 py-2 italic">{t("暂无文件夹")}</p>
                              )}
                            </div>
                          </div>

                        </div>

                      </div> {/* Closes Scrollable Sidebar Content */}

                      {/* STICKY FOOTER PANEL */}
                      <div className="p-3 pt-1.5 space-y-1.5 shrink-0 bg-slate-50">
                        <div 
                          onClick={() => { setSelectedFolder("audit"); setSelectedItemType("all"); setSelectedItemId(null); setIsCreating(false); setIsEditing(false); }}
                          className={`group border rounded-xl p-2.5 flex items-center justify-between cursor-pointer transition-all duration-200 shadow-sm hover:shadow-md ${
                            auditIssueCount === 0 
                              ? "bg-emerald-50/60 border-emerald-100 hover:bg-emerald-50" 
                              : "bg-amber-50/70 border-amber-200/70 hover:bg-amber-50"
                          }`}
                        >
                          <div className="flex items-center space-x-2 min-w-0">
                            {auditIssueCount === 0 ? (
                              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <p className={`text-[10px] font-bold leading-none ${
                                auditIssueCount === 0 ? "text-emerald-800" : "text-amber-800"
                              }`}>
                                {auditIssueCount === 0 ? t("安全状态：极佳") : t("检测到安全隐患")}
                              </p>
                              <p className={`text-[9px] mt-1 leading-none truncate ${
                                auditIssueCount === 0 ? "text-emerald-600" : "text-amber-600"
                              }`}>
                                {auditIssueCount === 0
                                  ? t("无弱密码或复用漏洞")
                                  : tf.weakReuseCount(auditIssueCount)}
                              </p>
                            </div>
                          </div>
                          
                          <div className={`text-[9px] font-bold flex items-center shrink-0 ${
                            auditIssueCount === 0 ? "text-emerald-600" : "text-amber-700"
                          }`}>
                            <span>{t("智能审计")}</span>
                            <ChevronRight className="w-2.5 h-2.5 ml-0.5 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </div>

                        {/* Settings & Safe Lock Buttons */}
                        <div className="flex space-x-2 w-full">
                          <button
                            type="button"
                            onClick={() => { setSelectedFolder("settings"); setSelectedItemType("all"); setSelectedItemId(null); setIsCreating(false); setIsEditing(false); }}
                            className={`relative p-2 rounded-lg transition-colors border cursor-pointer shadow-sm flex items-center justify-center shrink-0 ${
                              selectedFolder === "settings"
                                ? "bg-indigo-50 border-indigo-200 text-indigo-600"
                                : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                            }`}
                            title={t("打开设置中心")}
                          >
                            <Settings className="w-3.5 h-3.5 animate-spin-hover" />
                            {updateBadge && (
                              <span className="absolute -top-1.5 -right-2 px-1 py-0.5 bg-rose-500 text-white text-[7px] font-black rounded-full leading-none shadow-sm tracking-wider">
                                NEW
                              </span>
                            )}
                          </button>

                          <button 
                            type="button"
                            onClick={() => handleLockVault()}
                            className="flex-1 text-rose-600 hover:bg-rose-50 hover:text-rose-700 py-1.5 rounded-lg transition-colors text-[10px] font-bold flex items-center justify-center space-x-1.5 border border-rose-200 cursor-pointer shadow-sm bg-white"
                            title={t("立即锁定保险箱")}
                          >
                            <Lock className="w-3 h-3" />
                            <span>{t("立即锁定保险箱")}</span>
                          </button>
                        </div>
                      </div>

                    </div> {/* Closes Left Panel */}

                    {/* RIGHT CONTENT AREA: MIDDLE PANEL + DETAILS PANEL + BOTTOM STATUS BAR */}
                    <div className="flex-1 min-h-0 flex flex-col w-full">
                      
                      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden w-full">

                        {/* MIDDLE PANEL: CREDENTIALS LIST (DYNAMIC SPACIOUS CREDENTIALS HUB) */}
                        {selectedFolder !== "audit" && selectedFolder !== "generator" && selectedFolder !== "settings" && selectedFolder !== "extension" ? (
                          <div className={`bg-slate-50/50 flex-col overflow-hidden ${selectedItemId !== null || isCreating || isEditing ? "hidden" : "flex-1 flex"}`}>

                        {/* Dynamic Search Header */}
                        <div className="pt-4 pb-3 px-4 md:px-6 bg-slate-50 shrink-0 font-sans border-b border-slate-100">
                          <div className="max-w-5xl mx-auto w-full">
                          <div className="relative w-full">
                            <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                            <input
                              ref={searchInputRef}
                              type="text"
                              placeholder={t("搜索标题、账号、网址或分类...")}
                              value={searchQuery}
                              onChange={(e) => setSearchQuery(e.target.value)}
                              className="w-full bg-white pl-10 pr-16 py-3 text-xs rounded-xl border border-slate-200/80 shadow-sm outline-none focus:border-blue-500 text-slate-800 transition-all focus:shadow-md"
                            />
                            {searchQuery ? (
                              <button
                                onClick={() => setSearchQuery("")}
                                className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-600 text-xs font-bold font-sans cursor-pointer"
                              >
                                {t("清除")}
                              </button>
                            ) : (
                              <kbd className="pointer-events-none select-none absolute right-3 top-2.5 px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-[10px] font-mono text-slate-400">
                                {isMac ? `${modKeyLabel}K` : `${modKeyLabel}+K`}
                              </kbd>
                            )}
                          </div>
                          </div>
                        </div>

                        {/* Beautiful Bento-style grid of credentials */}
                        <div className="flex-1 overflow-y-auto p-4 md:p-6">
                          <div className="max-w-5xl mx-auto w-full">
                          {filteredItems.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-80 text-center text-slate-400">
                              <div className="p-4 bg-white rounded-2xl mb-3.5 border border-slate-200/80 shadow-sm">
                                {selectedFolder === "trash" ? <Trash2 className="w-7 h-7 text-slate-400" /> : <KeyRound className="w-7 h-7 text-slate-400" />}
                              </div>
                              <h4 className="text-sm font-bold text-slate-700">{selectedFolder === "trash" ? t("回收站为空") : t("未发现匹配的安全凭证")}</h4>
                              {selectedFolder !== "trash" && (
                                <p className="text-xs text-slate-400 max-w-xs mt-1">{t("可以调整搜索条件，或点击左上角的「新建凭证」开始录入。")}</p>
                              )}
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                              {filteredItems.map((item, idx) => (
                                <div
                                  key={item.id}
                                  ref={idx === focusedListIndex ? focusedCardRef : null}
                                  onClick={() => { if (!item.deletedAt) handleSelectItem(item); }}
                                  className={`bg-white rounded-xl border p-4 text-left transition-all cursor-pointer shadow-sm relative group flex flex-col justify-between h-40 hover:-translate-y-0.5 hover:shadow-md ${
                                    selectedItemId === item.id 
                                      ? "border-blue-600 ring-1 ring-blue-600" 
                                      : idx === focusedListIndex
                                        ? "border-blue-400 ring-2 ring-blue-400/50"
                                        : "border-slate-200/80 hover:border-slate-300"
                                  }${item.deletedAt ? " opacity-75" : ""}`}
                                >
                                  <div>
                                    {/* Icon & Status */}
                                    <div className="flex items-center justify-between">
                                      <div className={`p-2 rounded-lg shrink-0 ${
                                        item.type === "login" ? "bg-blue-50 text-blue-600" :
                                        item.type === "card" ? "bg-emerald-50 text-emerald-600" :
                                        item.type === "note" ? "bg-sky-50 text-sky-600" :
                                        "bg-amber-50 text-amber-600"
                                      }`}>
                                        {item.type === "login" && <User className="w-4 h-4" />}
                                        {item.type === "card" && <CreditCard className="w-4 h-4" />}
                                        {item.type === "note" && <FileText className="w-4 h-4" />}
                                        {item.type === "identity" && <FileCheck2 className="w-4 h-4" />}
                                      </div>

                                      <div className="flex items-center space-x-2">
                                        {item.isFavorite && (
                                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                                        )}
                                        {item.ignoreSecurityWarning ? (
                                          <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold border leading-none shrink-0 bg-amber-50/80 border-amber-200/60 text-amber-600">
                                            <span className="w-1 h-1 rounded-full bg-amber-400 animate-pulse" />
                                            <span>{t("已忽略")}</span>
                                          </span>
                                        ) : (
                                          <span className={`inline-flex items-center space-x-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold border leading-none shrink-0 ${
                                            item.strength === "strong" 
                                              ? "bg-emerald-50 border-emerald-200/60 text-emerald-700" 
                                              : item.strength === "medium"
                                                ? "bg-amber-50 border-amber-200/60 text-amber-700"
                                                : "bg-rose-50 border-rose-200/60 text-rose-700"
                                          }`}>
                                            <span className={`w-1 h-1 rounded-full ${
                                              item.strength === "strong" ? "bg-emerald-500 animate-pulse" :
                                              item.strength === "medium" ? "bg-amber-500" : "bg-rose-500"
                                            }`} />
                                            <span>
                                              {item.strength === "strong" ? t("安全") :
                                               item.strength === "medium" ? t("中等") : t("风险")}
                                            </span>
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    {/* Title & Core Details */}
                                    <div className="flex items-center mt-3 space-x-1.5">
                                      <h3 className="text-xs font-bold text-slate-800 truncate">{item.title}</h3>
                                      {item.expiresAt && (() => {
                                        const days = daysUntilExpiry(item.expiresAt);
                                        if (isExpired(item.expiresAt)) {
                                          return <span className="shrink-0 text-[9px] font-bold bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded">{t("已过期")}</span>;
                                        }
                                        if (days <= 30) {
                                          return <span className="shrink-0 text-[9px] font-bold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">{tf.daysLeftShort(days)}</span>;
                                        }
                                        return null;
                                      })()}
                                    </div>
                                    <p className="text-[11px] text-slate-500 truncate mt-1 font-mono font-medium max-w-full">
                                      {item.username || item.cardName || item.identityName || t("安全凭密备忘明细")}
                                    </p>
                                  </div>

                                  {/* Footer Details & Hover Copies */}
                                  <div className="flex items-center justify-between mt-4 pt-2.5 border-t border-slate-100">
                                    <span className="text-[9px] font-bold bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-mono truncate max-w-[120px]">
                                      {item.folder}
                                    </span>
                                    
                                    <div className="flex items-center space-x-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                      {item.deletedAt ? (
                                        <>
                                          <button
                                            onClick={(e) => { e.stopPropagation(); handleRestoreItem(item.id); }}
                                            className="p-1 bg-slate-50 hover:bg-emerald-50 text-slate-500 hover:text-emerald-600 rounded border border-slate-200 transition-colors cursor-pointer"
                                            title={t("恢复")}
                                          >
                                            <RotateCcw className="w-3 h-3" />
                                          </button>
                                          <button
                                            onClick={(e) => { e.stopPropagation(); handleEraseItem(item.id, item.title); }}
                                            className="p-1 bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-600 rounded border border-slate-200 transition-colors cursor-pointer"
                                            title={t("彻底删除")}
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        </>
                                      ) : (
                                        <>
                                          {item.username && (
                                            <button
                                              onClick={(e) => { e.stopPropagation(); copyToClipboard(item.username || "", t("账号")); }}
                                              className="p-1 bg-slate-50 hover:bg-slate-100 text-slate-500 hover:text-blue-600 rounded border border-slate-200 transition-colors cursor-pointer"
                                              title={t("复制账号")}
                                            >
                                              <User className="w-3 h-3" />
                                            </button>
                                          )}
                                          {item.password && (
                                            <button
                                              onClick={(e) => { e.stopPropagation(); copyToClipboard(item.password || "", t("密码"), item.id); }}
                                              className="p-1 bg-slate-50 hover:bg-slate-100 text-slate-500 hover:text-blue-600 rounded border border-slate-200 transition-colors cursor-pointer"
                                              title={t("复制密码")}
                                            >
                                              <Copy className="w-3 h-3" />
                                            </button>
                                          )}
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {/* RIGHT PANEL: CREDENTIAL DETAILS / EDIT / CREATE */}
                    <div className={`${selectedItem || isCreating || isEditing || selectedFolder === "audit" || selectedFolder === "generator" || selectedFolder === "settings" ? "flex-1 flex flex-col overflow-y-auto bg-slate-50" : "hidden"}`}>
                      
                      {isCreating || isEditing ? (
                        /* CREATE / EDIT FORM VIEW */
                        <div className="flex-1 flex flex-col overflow-hidden font-sans bg-slate-50">
                          {/* Top Header */}
                          <div className="pt-3 pb-2 px-4 md:px-6 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0 font-sans">
                            <div className="flex items-center space-x-2 text-left">
                              <Lock className="w-5 h-5 text-indigo-500 shrink-0" />
                              <div>
                                <h3 className="text-xs font-bold text-slate-800 leading-tight">
                                  {isCreating ? t("新建安全凭证") : t("编辑安全凭证")}
                                </h3>
                                <p className="text-[10px] text-slate-400 mt-0.5">{t("数据以 AES-256-GCM 加密保存在本机")}</p>
                              </div>
                            </div>
                            <div className="flex items-center space-x-1.5 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200 shrink-0 self-start md:self-auto">
                              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 block animate-pulse"></span>
                              <span className="text-[9px] font-bold text-indigo-600 font-mono tracking-wider">
                                {isCreating ? "CREATING" : "EDITING"}
                              </span>
                            </div>
                          </div>

                          {/* Form Body Container with Slate Background */}
                          <div className="flex-1 overflow-y-auto p-3 md:p-6 bg-slate-50">
                            <form ref={itemFormRef} onSubmit={handleSaveItem} noValidate className="max-w-5xl mx-auto bg-white border border-slate-200/80 rounded-2xl p-5 md:p-6 shadow-sm space-y-5">
                              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                            <h2 className="text-base font-bold text-slate-800 flex items-center space-x-2">
                              <Lock className="w-4 h-4 text-indigo-500" />
                              <span>{isCreating ? t("新建安全凭证") : t("编辑安全凭证")}</span>
                            </h2>
                            <div className="flex space-x-2">
                              <button
                                type="button"
                                onClick={() => { setIsCreating(false); setIsEditing(false); }}
                                className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
                              >
                                {t("取消")}
                              </button>
                              <button
                                type="submit"
                                className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shadow-sm"
                              >
                                {t("保存")}
                              </button>
                            </div>
                          </div>

                          {/* Quick model selector (Only during creation) */}
                          {isCreating && (
                            <div>
                              <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1.5">{t("选择安全模版类型")}</label>
                              <div className="grid grid-cols-4 gap-2">
                                {[
                                  { id: "login", label: t("常规账号"), icon: User, selectedStyle: "border-blue-500 bg-blue-50 text-blue-700" },
                                  { id: "card", label: t("虚拟卡券"), icon: CreditCard, selectedStyle: "border-emerald-500 bg-emerald-50 text-emerald-700" },
                                  { id: "note", label: t("安全备忘"), icon: FileText, selectedStyle: "border-sky-500 bg-sky-50 text-sky-700" },
                                  { id: "identity", label: t("密保资料"), icon: FileCheck2, selectedStyle: "border-amber-500 bg-amber-50 text-amber-700" }
                                ].map((tab) => {
                                  const isSelected = formType === tab.id;
                                  return (
                                    <button
                                      key={tab.id}
                                      type="button"
                                      onClick={() => setFormType(tab.id as any)}
                                      className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
                                        isSelected
                                          ? `${tab.selectedStyle} shadow-sm font-semibold`
                                          : "border-slate-200 hover:bg-slate-50 text-slate-600"
                                      }`}
                                    >
                                      <tab.icon className={`w-4 h-4 mx-auto mb-1 ${
                                        isSelected ? "" : "text-slate-400"
                                      }`} />
                                      <span className="text-[10px] font-semibold">{tab.label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Form fields based on item type */}
                          <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("凭证标题")}</label>
                                <input
                                  type="text"
                                  required
                                  value={formTitle}
                                  onChange={(e) => setFormTitle(e.target.value)}
                                  placeholder={t("如: Github 工作库, 主力建行卡")}
                                  className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("归属文件夹分类")}</label>
                                <div className="relative">
                                  <button
                                    type="button"
                                    onClick={() => setIsFormFolderDropdownOpen(!isFormFolderDropdownOpen)}
                                    className="w-full bg-slate-50 border border-slate-200 hover:border-slate-300 focus:border-indigo-500 rounded-lg px-3 py-2 text-xs text-left outline-none text-slate-800 flex items-center justify-between transition-all shadow-sm"
                                  >
                                    <div className="flex items-center space-x-2 truncate">
                                      <Folder className={`w-3.5 h-3.5 shrink-0 transition-colors ${formFolder === DEFAULT_FOLDER_NAME ? "text-slate-400" : "text-indigo-500"}`} />
                                      <span className="truncate">{t(formFolder)}</span>
                                    </div>
                                    <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform shrink-0 duration-200 ${isFormFolderDropdownOpen ? 'rotate-180 text-indigo-600' : ''}`} />
                                  </button>

                                  {isFormFolderDropdownOpen && (
                                    <>
                                      <div className="fixed inset-0 z-40 cursor-default" onClick={() => setIsFormFolderDropdownOpen(false)} />
                                      <div className="absolute left-0 right-0 mt-1.5 max-h-52 overflow-y-auto bg-white border border-slate-100 rounded-lg shadow-xl py-1 z-50">
                                        <button
                                          type="button"
                                          onClick={() => { setFormFolder(DEFAULT_FOLDER_NAME); setIsFormFolderDropdownOpen(false); }}
                                          className={`w-full px-3 py-1.5 text-xs text-left flex items-center justify-between transition-colors ${formFolder === DEFAULT_FOLDER_NAME ? "bg-indigo-50/50 text-indigo-600 font-medium" : "text-slate-600 hover:bg-slate-50 hover:text-slate-800"}`}
                                        >
                                          <div className="flex items-center space-x-2">
                                            <Folder className={`w-3.5 h-3.5 shrink-0 transition-colors ${formFolder === DEFAULT_FOLDER_NAME ? "text-indigo-500" : "text-slate-400"}`} />
                                            <span>{t("默认")}</span>
                                          </div>
                                          {formFolder === DEFAULT_FOLDER_NAME && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                                        </button>
                                        {folders.map(f => (
                                          <button
                                            key={f.id}
                                            type="button"
                                            onClick={() => { setFormFolder(f.name); setIsFormFolderDropdownOpen(false); }}
                                            className={`w-full px-3 py-1.5 text-xs text-left flex items-center justify-between transition-colors ${formFolder === f.name ? "bg-indigo-50/50 text-indigo-600 font-medium" : "text-slate-600 hover:bg-slate-50 hover:text-slate-800"}`}
                                          >
                                            <div className="flex items-center space-x-2 truncate">
                                              <Folder className={`w-3.5 h-3.5 shrink-0 transition-colors ${formFolder === f.name ? "text-indigo-500" : "text-slate-400"}`} />
                                              <span className="truncate">{f.name}</span>
                                            </div>
                                            {formFolder === f.name && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                                          </button>
                                        ))}
                                      </div>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            {formType === "login" && (
                              <>
                                <div className="grid grid-cols-2 gap-4">
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("账号/用户名")}</label>
                                    <input
                                      type="text"
                                      value={formUsername}
                                      onChange={(e) => setFormUsername(e.target.value)}
                                      placeholder={t("邮箱, 账号名或手机号")}
                                      className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("账户密码")}</label>
                                    <div className="relative">
                                      <input
                                        type={showFormPassword ? "text" : "password"}
                                        value={formPassword}
                                        onChange={(e) => setFormPassword(e.target.value)}
                                        placeholder={t("请输入或使用下发生成器")}
                                        className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg pl-3 pr-[104px] py-2 text-xs outline-none text-slate-800 font-mono"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => setShowFormPassword(!showFormPassword)}
                                        className="absolute right-[68px] top-2.5 text-slate-400 hover:text-indigo-600 transition-colors focus:outline-none cursor-pointer flex items-center justify-center"
                                        title={showFormPassword ? t("隐藏密码") : t("显示密码")}
                                      >
                                        {showFormPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          let autoP = "";
                                          const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()";
                                          for(let i=0; i<16; i++) autoP += chars[secureRandomIndex(chars.length)];
                                          setFormPassword(autoP);
                                          showToast(t("已自动填入高强度新随机密码！"));
                                        }}
                                        className="absolute right-1.5 top-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] px-2 py-1 rounded font-semibold"
                                      >
                                        {t("随机生成")}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("网站 URL 地址")}</label>
                                  <input
                                    type="text"
                                    value={formUrl}
                                    onChange={(e) => setFormUrl(e.target.value)}
                                    placeholder="https://example.com"
                                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800"
                                  />
                                </div>
                              </>
                            )}

                            {formType === "card" && (
                              <>
                                <div className="bg-blue-50/70 border border-blue-100 rounded-lg p-3 text-[11px] text-blue-700 leading-relaxed mb-4">
                                  🔒 <strong>{t("卡片资产安全贴士：")}</strong>{t("建议仅用于存储游戏卡、App Store 充值券、平台代金券、会员卡或非核心虚拟卡号。出于账户资产防御安全考量，")}<strong>{t("请勿记录")}</strong>{t("借记卡取款密码、信用卡 CVV 码或敏感的网银信息。所有数据仅在本机离线加密保存。")}
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("资产登记所有人/姓名")}</label>
                                    <input
                                      type="text"
                                      value={formCardName}
                                      onChange={(e) => setFormCardName(e.target.value)}
                                      placeholder={t("如: ZHANG SAN 或 常用称呼")}
                                      className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("卡号 / 储值券密匙")}</label>
                                    <input
                                      type="text"
                                      value={formCardNumber}
                                      onChange={(e) => setFormCardNumber(e.target.value)}
                                      placeholder={t("请输入储值卡、礼品卡或会员卡号")}
                                      className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800 font-mono"
                                    />
                                  </div>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("有效期/保质期 (如适用)")}</label>
                                    <input
                                      type="text"
                                      value={formCardExpiry}
                                      onChange={(e) => setFormCardExpiry(e.target.value)}
                                      placeholder="05/30"
                                      className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("备用辅助验证码 (非 CVV/CVC 密码)")}</label>
                                    <input
                                      type="text"
                                      value={formCardCvv}
                                      onChange={(e) => setFormCardCvv(e.target.value)}
                                      placeholder={t("备用辅助说明或卡片附加特征码")}
                                      className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800 font-mono"
                                    />
                                  </div>
                                </div>
                              </>
                            )}

                            {formType === "identity" && (
                              <>
                                <div className="bg-blue-50/70 border border-blue-100 rounded-lg p-3 text-[11px] text-blue-700 leading-relaxed mb-4">
                                  🔒 <strong>{t("申诉绑定常用资料贴士：")}</strong>{t("用于集中存放各网站注册时填写的密保问题、备用邮箱、联系手机或收货地址。")}<strong>{t("本系统并非政务系统，绝不会要求上传、收集或上传")}</strong>{t("身份证、护照等敏感证件信息仅在本机加密保存。")}
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("常用登记姓名/代号")}</label>
                                    <input
                                      type="text"
                                      value={formIdentityName}
                                      onChange={(e) => setFormIdentityName(e.target.value)}
                                      placeholder={t("真实姓名或常用申诉网名")}
                                      className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("申诉或关联邮箱")}</label>
                                    <input
                                      type="email"
                                      value={formIdentityEmail}
                                      onChange={(e) => setFormIdentityEmail(e.target.value)}
                                      placeholder="name@domain.com"
                                      className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800"
                                    />
                                  </div>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("注册/验证绑定手机号")}</label>
                                    <input
                                      type="text"
                                      value={formIdentityPhone}
                                      onChange={(e) => setFormIdentityPhone(e.target.value)}
                                      placeholder="+86 138-xxxx-xxxx"
                                      className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("收货 / 绑定地址")}</label>
                                    <input
                                      type="text"
                                      value={formIdentityAddress}
                                      onChange={(e) => setFormIdentityAddress(e.target.value)}
                                      placeholder={t("省、市、区、常用收货或注册地")}
                                      className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800"
                                    />
                                  </div>
                                </div>
                              </>
                            )}

                            <div>
                              <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("安全备注及备忘记录 (支持明细)")}</label>
                              <textarea
                                value={formNotes}
                                onChange={(e) => setFormNotes(e.target.value)}
                                placeholder={t("输入该条目的备用说明、密保问题、二次恢复口令等重要明细...")}
                                rows={4}
                                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800 font-sans"
                              />
                            </div>

                            {/* TOTP 两步验证 */}
                            <div>
                              <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("两步验证密钥 (TOTP) 可选")}</label>
                              <input
                                type="text"
                                value={formOtpSecret}
                                onChange={(e) => {
                                  // 粘贴 otpauth:// URI 时自动提取并归一化密钥；解析失败保留原文供用户修正
                                  const v = e.target.value;
                                  if (v.includes("://")) {
                                    const extracted = extractOtpSecret(v);
                                    setFormOtpSecret(extracted ? extracted : v);
                                  } else {
                                    setFormOtpSecret(v);
                                  }
                                }}
                                placeholder={t("粘贴 Base32 密钥或 otpauth:// 链接（如网站 2FA 设置页提供的密钥）")}
                                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800 font-mono"
                              />
                              <p className="text-[9px] text-slate-400 mt-1">
                                {t("⚠️ 保险箱被攻破时验证码与密码将同时泄露——银行/邮箱等高价值账户建议使用独立验证器")}
                              </p>
                            </div>

                            {/* 到期提醒 */}
                            <div>
                              <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("到期提醒 (可选)")}</label>
                              <DatePicker value={formExpiresAt} onChange={setFormExpiresAt} />
                              <p className="text-[9px] text-slate-400 mt-1">{t("适用于卡券有效期、证书过期日等时间敏感条目")}</p>
                            </div>

                            {/* 自定义字段 */}
                            <div>
                              <div className="flex items-center justify-between mb-1">
                                <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase">{t("自定义字段 (可选)")}</label>
                                <button
                                  type="button"
                                  onClick={() => setFormCustomFields(prev => [...prev, { key: "", value: "" }])}
                                  className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 flex items-center space-x-1 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>{t("添加字段")}</span>
                                </button>
                              </div>
                              {formCustomFields.length === 0 ? (
                                <p className="text-[10px] text-slate-400 bg-slate-50 border border-slate-200 border-dashed rounded-lg px-3 py-2">
                                  {t("存储标准字段之外的附加信息（如备用邮箱、PIN 码、服务器地址等）")}
                                </p>
                              ) : (
                                <div className="space-y-1.5">
                                  {formCustomFields.map((f, idx) => (
                                    <div key={idx} className="flex items-center space-x-2">
                                      <input
                                        type="text"
                                        placeholder={t("字段名")}
                                        value={f.key}
                                        onChange={(e) => setFormCustomFields(prev => prev.map((x, i) => i === idx ? { ...x, key: e.target.value } : x))}
                                        className="w-1/3 bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-2.5 py-1.5 text-xs outline-none text-slate-800"
                                      />
                                      <input
                                        type="text"
                                        placeholder={t("字段值")}
                                        value={f.value}
                                        onChange={(e) => setFormCustomFields(prev => prev.map((x, i) => i === idx ? { ...x, value: e.target.value } : x))}
                                        className="flex-1 bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-2.5 py-1.5 text-xs outline-none text-slate-800"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => setFormCustomFields(prev => prev.filter((_, i) => i !== idx))}
                                        className="text-slate-400 hover:text-rose-500 transition-colors p-1 cursor-pointer shrink-0"
                                        title={t("删除字段")}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                            </form>
                          </div>
                        </div>
                      ) : selectedFolder === "settings" ? (
                        /* RENDER SETTINGS VIEW（方案 A · 精致分组列表） */
                        <div className="flex-1 flex flex-col overflow-hidden font-sans bg-slate-50">
                          {/* Header panel */}
                          <div className="px-6 pt-5 pb-3.5 border-b border-slate-200/70 bg-white/85 backdrop-blur shrink-0 flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                <Settings className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <h2 className="text-sm font-bold text-slate-900 leading-tight">{t("设置中心")}</h2>
                                <p className="text-[11px] text-slate-500 mt-0.5 truncate">{t("管理锁定密码、多设备同步与数据备份")}</p>
                              </div>
                            </div>
                          </div>

                          {/* Scrollable container */}
                          <div className="flex-1 overflow-y-auto overflow-x-hidden px-6 py-6 bg-slate-50">
                            <div className="max-w-3xl mx-auto space-y-7 pb-4">

                              {/* ================= ① 安全 ================= */}
                              <section className="space-y-2">
                                <h3 className="text-[11px] font-semibold text-slate-500 px-1">{isZh ? "安全" : "Security"}</h3>
                                <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm divide-y divide-slate-100 text-left">

                                  {/* 行 1：自动锁定 */}
                                  <div className="p-4 sm:px-5 flex items-center justify-between gap-4">
                                    <div className="flex items-center gap-3 min-w-0">
                                      <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                        <Clock className="w-4 h-4" />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-900">{t("自动锁定")}</p>
                                        <p className="text-[11px] text-slate-500 mt-0.5">{t("一段时间无操作后自动锁定，需要重新输入主密码解锁。")}</p>
                                      </div>
                                    </div>
                                    <div className="relative shrink-0">
                                      <button type="button" onClick={() => setAutoLockOpen(!autoLockOpen)}
                                        className="min-w-[128px] bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 flex items-center justify-between gap-2 transition cursor-pointer">
                                        <span>{getTimeoutLabel(autoLockTimeout)}</span>
                                        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 shrink-0 ${autoLockOpen ? "rotate-180 text-indigo-600" : ""}`} />
                                      </button>
                                      {autoLockOpen && (
                                        <>
                                          <div className="fixed inset-0 z-10 cursor-default" onClick={() => setAutoLockOpen(false)} />
                                          <div className="absolute right-0 top-full mt-1.5 w-48 bg-white border border-slate-200 rounded-xl shadow-lg py-1 z-20">
                                            {[0, 1, 5, 15, 30, 60].map(val => (
                                              <button key={val} type="button" onClick={() => { setAutoLockTimeout(val); setAutoLockOpen(false); showToast(tf.autoLockSet(getTimeoutLabel(val))); }}
                                                className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between transition-colors cursor-pointer ${autoLockTimeout === val ? "bg-indigo-50 text-indigo-700 font-semibold" : "text-slate-700 hover:bg-slate-50"}`}>
                                                <span>{val === 0 ? t("从不锁定 (不推荐)") : getTimeoutLabel(val)}</span>
                                                {autoLockTimeout === val && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                                              </button>
                                            ))}
                                          </div>
                                        </>
                                      )}
                                    </div>
                                  </div>

                                  {/* 行 2：修改主密码 */}
                                  <div className="p-4 sm:px-5">
                                    <div className="flex items-center justify-between gap-4">
                                      <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                          <KeyRound className="w-4 h-4" />
                                        </div>
                                        <div className="min-w-0">
                                          <p className="text-xs font-bold text-slate-900">{t("修改主密码")}</p>
                                          <p className="text-[11px] text-slate-500 mt-0.5">{t("验证当前主密码后即可更换，已保存的数据会用新密码重新加密。")}</p>
                                        </div>
                                      </div>
                                      <button type="button"
                                        onClick={() => {
                                          if (showChangePassword) {
                                            setShowChangePassword(false);
                                            setChangePwOld("");
                                            setChangePwNew("");
                                            setChangePwConfirm("");
                                            setShowChangePwOld(false);
                                            setShowChangePwNew(false);
                                            setShowChangePwConfirm(false);
                                            setChangePwError("");
                                          } else {
                                            setChangePwNewKdf(selectedKdf);
                                            setShowChangePassword(true);
                                          }
                                        }}
                                        className="shrink-0 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer">
                                        {showChangePassword ? t("收起") : t("修改主密码")}
                                      </button>
                                    </div>

                                    {showChangePassword && (
                                      <div className="mt-4 pt-4 border-t border-slate-100">
                                        <form onSubmit={handleChangePassword} className="bg-slate-50/90 border border-slate-200/70 rounded-xl p-4 space-y-3.5" noValidate>
                                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                            <div>
                                              <label className="block text-xs font-medium text-slate-600 mb-1">{t("旧主密码")}</label>
                                              <div className="relative">
                                                <input type={showChangePwOld ? "text" : "password"} required value={changePwOld}
                                                  onChange={(e) => { setChangePwOld(e.target.value); setChangePwError(""); }}
                                                  placeholder={t("请输入当前主密码")}
                                                  className="w-full bg-white border border-slate-200 focus:border-indigo-500 rounded-lg pl-3 pr-8 py-2 text-xs outline-none text-slate-800" />
                                                <button type="button"
                                                  onClick={() => setShowChangePwOld(!showChangePwOld)}
                                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                                                  title={showChangePwOld ? t("隐藏") : t("显示")}>
                                                  {showChangePwOld ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                                </button>
                                              </div>
                                            </div>
                                            <div>
                                              <label className="block text-xs font-medium text-slate-600 mb-1">{t("新主密码（≥8位）")}</label>
                                              <div className="relative">
                                                <input type={showChangePwNew ? "text" : "password"} required value={changePwNew}
                                                  onChange={(e) => { setChangePwNew(e.target.value); setChangePwError(""); }}
                                                  placeholder={t("请输入新密码")}
                                                  className="w-full bg-white border border-slate-200 focus:border-indigo-500 rounded-lg pl-3 pr-8 py-2 text-xs outline-none text-slate-800" />
                                                <button type="button"
                                                  onClick={() => setShowChangePwNew(!showChangePwNew)}
                                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                                                  title={showChangePwNew ? t("隐藏") : t("显示")}>
                                                  {showChangePwNew ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                                </button>
                                              </div>
                                            </div>
                                            <div>
                                              <label className="block text-xs font-medium text-slate-600 mb-1">{t("确认新密码")}</label>
                                              <div className="relative">
                                                <input type={showChangePwConfirm ? "text" : "password"} required value={changePwConfirm}
                                                  onChange={(e) => { setChangePwConfirm(e.target.value); setChangePwError(""); }}
                                                  placeholder={t("再次输入新密码")}
                                                  className="w-full bg-white border border-slate-200 focus:border-indigo-500 rounded-lg pl-3 pr-8 py-2 text-xs outline-none text-slate-800" />
                                                <button type="button"
                                                  onClick={() => setShowChangePwConfirm(!showChangePwConfirm)}
                                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                                                  title={showChangePwConfirm ? t("隐藏") : t("显示")}>
                                                  {showChangePwConfirm ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                                </button>
                                              </div>
                                            </div>
                                          </div>

                                          {changePwError && (
                                            <p className="text-xs text-rose-600 font-medium">{changePwError}</p>
                                          )}

                                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                            <div className="flex items-center gap-2">
                                              <span className="text-xs font-medium text-slate-600">{t("密码保护强度：")}</span>
                                              <div className="inline-flex bg-white border border-slate-200 rounded-lg p-0.5">
                                                <button type="button" onClick={() => setChangePwNewKdf("argon2id")}
                                                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${changePwNewKdf === "argon2id" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}>
                                                  {t("更强（推荐）")}
                                                </button>
                                                <button type="button" onClick={() => setChangePwNewKdf("pbkdf2")}
                                                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${changePwNewKdf === "pbkdf2" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}>
                                                  {t("标准兼容")}
                                                </button>
                                              </div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                              {!isChangingPw && (
                                                <button type="button"
                                                  onClick={() => { setShowChangePassword(false); setChangePwOld(""); setChangePwNew(""); setChangePwConfirm(""); setShowChangePwOld(false); setShowChangePwNew(false); setShowChangePwConfirm(false); setChangePwError(""); }}
                                                  className="px-3.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer">
                                                  {t("取消")}
                                                </button>
                                              )}
                                              <button type="submit" disabled={isChangingPw}
                                                className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-xs font-semibold shadow-sm cursor-pointer disabled:cursor-not-allowed flex items-center gap-1.5">
                                                {isChangingPw && <RefreshCw className="w-3 h-3 animate-spin" />}
                                                <span>{isChangingPw ? (changePwProgress || t("正在处理...")) : t("确认修改")}</span>
                                              </button>
                                            </div>
                                          </div>
                                        </form>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </section>

                              {/* ================= ② 同步与备份 ================= */}
                              <section className="space-y-2">
                                <h3 className="text-[11px] font-semibold text-slate-500 px-1">{t("同步与备份")}</h3>
                                <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm divide-y divide-slate-100 text-left">
                                  <WebDavCard webdav={webdav} />
                                  <LocalBackupCard />
                                </div>
                              </section>

                              {/* ================= ③ 导入与导出 ================= */}
                              <section className="space-y-2">
                                <h3 className="text-[11px] font-semibold text-slate-500 px-1">{t("导入与导出")}</h3>
                                <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm divide-y divide-slate-100 text-left">

                                  {/* 行 1：JSON 备份与恢复 */}
                                  <div className="p-4 sm:px-5">
                                    <div className="flex flex-wrap items-center justify-between gap-4">
                                      <div className="flex items-center gap-3 min-w-0 flex-1">
                                        <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                          <FileText className="w-4 h-4" />
                                        </div>
                                        <div className="min-w-0">
                                          <div className="flex items-center gap-2">
                                            <p className="text-xs font-bold text-slate-900">{t("JSON 备份与恢复")}</p>
                                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/60 text-[10px] font-medium">{t("已加密")}</span>
                                          </div>
                                          <p className="text-[11px] text-slate-500 mt-0.5">{t("包含全部账号与文件夹，导出文件已使用当前主密码加密，恢复时需验证对应主密码。")}</p>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <button type="button" onClick={handleExportData}
                                          className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                                          <Download className="w-3.5 h-3.5" />
                                          <span>{t("导出备份")}</span>
                                        </button>
                                        <button type="button" onClick={() => setJsonImportExpanded(!jsonImportExpanded)}
                                          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${jsonImportExpanded ? "bg-indigo-50 border-indigo-200 text-indigo-700" : "bg-white hover:bg-slate-50 border-slate-200 text-slate-700"}`}>
                                          <Upload className="w-3.5 h-3.5" />
                                          <span>{t("导入备份")}</span>
                                        </button>
                                      </div>
                                    </div>

                                    {jsonImportExpanded && (
                                      <div className="mt-4 pt-4 border-t border-slate-100">
                                        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/90 border border-slate-200/70 rounded-xl p-3">
                                          <div className="inline-flex bg-white border border-slate-200 rounded-lg p-0.5">
                                            <button type="button" onClick={() => setImportStrategy("merge")}
                                              className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${importStrategy === "merge" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}>
                                              {t("合并导入 (不覆盖现有凭证)")}
                                            </button>
                                            <button type="button" onClick={() => setImportStrategy("overwrite")}
                                              className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${importStrategy === "overwrite" ? "bg-rose-600 text-white" : "text-slate-600 hover:text-rose-600"}`}>
                                              {t("覆盖导入 (清空并完全替换)")}
                                            </button>
                                          </div>
                                          <button type="button" onClick={handleImportFile}
                                            className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer">
                                            {t("选择备份 JSON 文件")}
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>

                                  {/* 行 2：KeePass 通用格式 */}
                                  <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-4">
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                      <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                                        <Lock className="w-4 h-4" />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-900">{t("KeePass 通用格式（.kdbx）")}</p>
                                        <p className="text-[11px] text-slate-500 mt-0.5">{t("兼容 KeePass / KeePassXC 等通用密码管理器，导入导出均受独立文件密码保护。")}</p>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <button type="button" onClick={handleKdbxExport}
                                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                                        <Download className="w-3.5 h-3.5" />
                                        <span>{t("导出 .kdbx")}</span>
                                      </button>
                                      <button type="button" onClick={handleKdbxImport}
                                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                                        <Upload className="w-3.5 h-3.5" />
                                        <span>{t("导入 .kdbx")}</span>
                                      </button>
                                    </div>
                                  </div>

                                  {/* 行 3：从浏览器或其他密码管理器导入 */}
                                  <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-4">
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                                        <Globe className="w-4 h-4" />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-900">{t("从浏览器或其他密码管理器导入")}</p>
                                        <p className="text-[11px] text-slate-500 mt-0.5">{t("支持 Chrome/Edge/Firefox/1Password/LastPass/Bitwarden/Safari 的 CSV 或 JSON 文件。")}</p>
                                      </div>
                                    </div>
                                    <button type="button" onClick={handleBrowserImport}
                                      className="shrink-0 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                                      <Upload className="w-3.5 h-3.5" />
                                      <span>{t("选择密码文件")}</span>
                                    </button>
                                  </div>

                                  {/* 行 4：离线应急恢复卡 */}
                                  <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-4">
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                      <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                                        <ShieldAlert className="w-4 h-4" />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-900">{t("离线应急恢复卡")}</p>
                                        <p className="text-[11px] text-slate-500 mt-0.5">{t("生成可打印的纸质恢复卡（含恢复指引与主密码手写空白栏，不含任何明文密码）。")}</p>
                                      </div>
                                    </div>
                                    <button type="button" onClick={() => setEmergencyKitOpen(true)}
                                      className="shrink-0 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                                      <Printer className="w-3.5 h-3.5" />
                                      <span>{t("生成恢复卡")}</span>
                                    </button>
                                  </div>
                                </div>
                              </section>

                              {/* ================= ④ 关于 ================= */}
                              <section className="space-y-2">
                                <h3 className="text-[11px] font-semibold text-slate-500 px-1">{t("关于")}</h3>
                                <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm divide-y divide-slate-100 text-left">

                                  {/* 行 1：软件更新 */}
                                  <div className="p-4 sm:px-5 flex items-center justify-between gap-4">
                                    <div className="flex items-center gap-3 min-w-0">
                                      <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                                        <RefreshCw className="w-4 h-4" />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-900">{t("软件更新")}</p>
                                        <p className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                                          <span>{t("当前版本")}</span>
                                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] font-medium leading-none">v{appVersion || "…"}</span>
                                          <span className="text-slate-300">·</span>
                                          <span className="break-words">{updaterStatus || t("检查是否有可用的新版本")}</span>
                                        </p>
                                      </div>
                                    </div>
                                    <button type="button"
                                      onClick={updaterAvailable ? openUpdateModal : handleCheckUpdate}
                                      disabled={updaterChecking}
                                      className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:cursor-not-allowed ${updaterAvailable ? "bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm" : "bg-white hover:bg-slate-50 border border-slate-200 text-slate-700"}`}>
                                      <RefreshCw className={`w-3.5 h-3.5 ${updaterChecking ? "animate-spin" : ""}`} />
                                      <span>{updaterChecking ? t("检查中...") : updaterAvailable ? `${t("发现新版本")} v${updaterAvailable.version}` : t("检查更新")}</span>
                                    </button>
                                  </div>

                                  {/* 行 2：关于 SecureVault（整行可点击导航行） */}
                                  <button type="button" onClick={() => setAboutOpen(true)}
                                    className="w-full text-left p-4 sm:px-5 flex items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors cursor-pointer rounded-b-2xl group">
                                    <div className="flex items-center gap-3 min-w-0">
                                      <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors flex items-center justify-center shrink-0">
                                        <ShieldCheck className="w-4 h-4" />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-900">{t("关于 SecureVault")}</p>
                                        <p className="text-[11px] text-slate-500 mt-0.5">{t("隐私政策、安全说明、开源许可、联系我们")}</p>
                                      </div>
                                    </div>
                                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                                  </button>
                                </div>
                              </section>
                            </div>
                          </div>
                        </div>
                      ) : selectedFolder === "audit" ? (
                        <Suspense fallback={null}>
                          <SecurityAudit
                            isAuditScanning={isAuditScanning}
                            hasAuditScanned={hasAuditScanned}
                            totalCount={totalCount}
                            weakCount={weakCount}
                            reusedCount={reusedCount}
                            compromisedCount={compromisedCount}
                            expiredCount={activeItems.filter(i => isExpired(i.expiresAt)).length}
                            oldCount={auditResult.oldCount}
                            ignoredCount={ignoredCount}
                            passMap={passMap}
                            items={activeItems}
                            onStartAudit={handleStartAudit}
                            onFixItem={handleFixVulnerableItem}
                            onToggleIgnore={toggleIgnoreWarning}
                            onCopyPassword={(p) => copyToClipboard(p, t("密码"))}
                            showToast={showToast}
                          />
                        </Suspense>
                      ) : selectedItem ? (
                        <CredentialDetail
                          item={selectedItem!}
                          revealedPasswords={revealedPasswords}
                          onToggleReveal={(key) => setRevealedPasswords(prev => ({ ...prev, [key]: !prev[key] }))}
                          onToggleFavorite={toggleFavorite}
                          onCopy={(text, label) => copyToClipboard(text, label, selectedItem!.id)}
                          onOpenUrl={openExternalUrl}
                          onEdit={() => selectedItem && handleStartEdit(selectedItem)}
                          onDelete={handleDeleteItem}
                          onToggleIgnoreWarning={toggleIgnoreWarning}
                          onRestoreHistory={(idx) => handleRestorePassword(selectedItem!.id, idx)}
                          passMap={passMap}
                        />
                      ) : selectedFolder === "generator" ? (
                        <Suspense fallback={null}>
                          <PasswordGenerator
                            genType={genType} setGenType={setGenType}
                            genConfig={genConfig} setGenConfig={setGenConfig}
                            passphraseWords={passphraseWords} setPassphraseWords={setPassphraseWords}
                            passphraseSeparator={passphraseSeparator} setPassphraseSeparator={setPassphraseSeparator}
                            passphraseCapitalize={passphraseCapitalize} setPassphraseCapitalize={setPassphraseCapitalize}
                            passphraseAddNumber={passphraseAddNumber} setPassphraseAddNumber={setPassphraseAddNumber}
                            generatedPass={generatedPass}
                            generatorHistory={generatorHistory}
                            onGenerate={generatePassword}
                            onSaveToHistory={saveGeneratedToHistory}
                            onClearHistory={() => setClearHistoryConfirm(true)}
                            onCopy={copyToClipboard}
                            calculateEntropy={calculateEntropy}
                            calculatePassphraseEntropy={calculatePassphraseEntropy}
                          />
                        </Suspense>
                      ) : null}

                    </div>

                    {/* EXTENSION PANEL: 独立 wrapper，无 flex-1，高度自适应 */}
                    {selectedFolder === "extension" ? (
                      <div className="flex flex-col bg-slate-50">
                        <Suspense fallback={null}>
                          <BrowserExtensionHub
                            vaultItems={activeItems}
                            getEncryptedPayload={exportData}
                            selectedKdf={selectedKdf}
                            onCopy={copyToClipboard}
                            showToast={showToast}
                          />
                        </Suspense>
                      </div>
                    ) : null}

                    </div> {/* Closes panels container */}

                    {/* BOTTOM HORIZONTAL STATUS BAR: 本地加密安全状态栏 */}
                    <div className="bg-slate-50 px-5 py-2 shrink-0 flex flex-col md:flex-row md:items-center justify-between gap-3 text-[10px] text-slate-500 font-sans">
                      <div className="flex items-center space-x-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></div>
                        <p className="leading-none truncate">
                          <span className="font-bold text-slate-700">{t("100% 本地加密存储")}</span>
                          <span className="text-slate-300 mx-2">|</span>
                          <span className="text-slate-500">{t("所有数据使用高强度加密存储，仅在同步或检查更新时联网。")}</span>
                        </p>
                      </div>
                      
                      <div className="flex items-center space-x-5 font-mono text-[9px] shrink-0 text-slate-400 self-end md:self-auto">
                        <div>
                          <span className="text-slate-500 font-bold">{t("加密状态：")}</span>
                          <span>{selectedKdf === "argon2id" ? "Argon2id (64MB)" : "PBKDF2-HMAC-SHA256"}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-bold">{t("密码保护强度：")}</span>
                          <span>{masterKey ? t("已加密（AES-256-GCM）") : t("已锁定")}</span>
                        </div>
                      </div>
                    </div>

                  </div>
                </div>
              )}

      </div>

      {/* Quick Add Custom Folder Dialog */}
      {!isLocked && showFolderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-sm w-full shadow-2xl relative font-sans">
            <h3 className="text-sm font-bold text-slate-900 mb-1">{t("新建本地分类文件夹")}</h3>
            <p className="text-[11px] text-slate-500 mb-4">{t("创建后将凭证放入此文件夹即可分类管理。")}</p>
            
            <form onSubmit={handleAddFolder} noValidate className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("分类名称")}</label>
                <input
                  type="text"
                  autoFocus
                  placeholder={t("如：工作账号、临时注册")}
                  value={newFolderName}
                  onChange={(e) => {
                    setNewFolderName(e.target.value);
                    if (folderError) setFolderError("");
                  }}
                  className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800 transition-all"
                />
              </div>

              {folderError && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-rose-50 border border-rose-100 rounded-lg px-3 py-2 text-rose-600 text-[10px] font-medium flex items-center space-x-1.5"
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span className="leading-none">{folderError}</span>
                </motion.div>
              )}

              <div className="flex space-x-2.5 justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setShowFolderModal(false)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors"
                >
                  {t("取消")}
                </button>
                <button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors shadow-sm"
                >
                  {t("确认新建")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* KDBX 导入密码输入模态框 */}
      {!isLocked && showKdbxImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-sm w-full shadow-2xl relative font-sans">
            <h3 className="text-sm font-bold text-slate-900 mb-1 flex items-center space-x-2">
              <DatabaseBackup className="w-4 h-4 text-emerald-600" />
              <span>{t("导入 KeePass 数据库")}</span>
            </h3>
            <p className="text-[11px] text-slate-500 mb-4">
              {t("请输入该")} <b>.kdbx</b> {t("文件的密码进行解锁（与 SecureVault 主密码无关）。")}
            </p>

            <form onSubmit={handleKdbxImportPasswordSubmit} noValidate className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("KDBX 文件密码")}</label>
                <input
                  type="password"
                  placeholder={t("输入 KDBX 文件密码")}
                  value={kdbxImportPassword}
                  onChange={(e) => {
                    setKdbxImportPassword(e.target.value);
                    if (kdbxImportError) setKdbxImportError("");
                  }}
                  autoFocus
                  className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800 transition-all"
                />
              </div>

              {kdbxImportError && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-rose-50 border border-rose-100 rounded-lg px-3 py-2 text-rose-600 text-[10px] font-medium flex items-center space-x-1.5"
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span className="leading-none">{kdbxImportError}</span>
                </motion.div>
              )}

              <div className="flex space-x-2.5 justify-end pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowKdbxImportModal(false);
                    setPendingKdbxPath("");
                    setKdbxImportPassword("");
                    setKdbxImportError("");
                  }}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  {t("取消")}
                </button>
                <button
                  type="submit"
                  disabled={isKdbxImporting}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors shadow-sm flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  {isKdbxImporting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>{t("解锁中…")}</span>
                    </>
                  ) : (
                    <>
                      <DatabaseBackup className="w-3.5 h-3.5" />
                      <span>{t("解锁并预览")}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* KDBX 导出密码输入模态框 */}
      {!isLocked && showKdbxExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-sm w-full shadow-2xl relative font-sans">
            <h3 className="text-sm font-bold text-slate-900 mb-1 flex items-center space-x-2">
              <FileKey className="w-4 h-4 text-amber-600" />
              <span>{t("导出 KeePass 数据库")}</span>
            </h3>
            <p className="text-[11px] text-slate-500 mb-4">
              {t("设置该 KDBX 文件的独立密码，")}<b>{t("请务必牢记")}</b>{t("——KeePass 生态客户端（KeePass / KeePassXC）打开此文件时需要它。")}
            </p>

            <form onSubmit={handleKdbxExportConfirm} noValidate className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("KDBX 密码")}</label>
                <input
                  type="password"
                  placeholder={t("至少 4 位")}
                  value={kdbxExportPassword}
                  onChange={(e) => {
                    setKdbxExportPassword(e.target.value);
                    if (kdbxExportError) setKdbxExportError("");
                  }}
                  autoFocus
                  className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800 transition-all"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-1">{t("确认密码")}</label>
                <input
                  type="password"
                  placeholder={t("再次输入 KDBX 密码")}
                  value={kdbxExportConfirm}
                  onChange={(e) => {
                    setKdbxExportConfirm(e.target.value);
                    if (kdbxExportError) setKdbxExportError("");
                  }}
                  className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:bg-white rounded-lg px-3 py-2 text-xs outline-none text-slate-800 transition-all"
                />
              </div>

              {kdbxExportError && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-rose-50 border border-rose-100 rounded-lg px-3 py-2 text-rose-600 text-[10px] font-medium flex items-center space-x-1.5"
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span className="leading-none">{kdbxExportError}</span>
                </motion.div>
              )}

              <div className="flex space-x-2.5 justify-end pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowKdbxExportModal(false);
                    setKdbxExportPassword("");
                    setKdbxExportConfirm("");
                    setKdbxExportError("");
                  }}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  {t("取消")}
                </button>
                <button
                  type="submit"
                  disabled={isKdbxExporting}
                  className="bg-amber-500 hover:bg-amber-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors shadow-sm flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  {isKdbxExporting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>{t("导出中...")}</span>
                    </>
                  ) : (
                    <>
                      <FileKey className="w-3.5 h-3.5" />
                      <span>{t("选择位置并导出")}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 导入备份密码输入模态框 */}
      {!isLocked && showImportPasswordModal && (
        <ImportPasswordModal
          importPassword={importPassword}
          setImportPassword={(v) => { setImportPassword(v); setImportPasswordError(""); }}
          importPasswordError={importPasswordError}
          isDeriving={isImportDecrypting}
          derivationProgress={importDecryptProgress}
          onSubmit={handleImportPasswordSubmit}
          onCancel={() => {
            setShowImportPasswordModal(false);
            setImportBackupData(null);
            setImportPassword("");
            setImportPasswordError("");
            setIsImportDecrypting(false);
            setImportDecryptProgress("");
          }}
        />
      )}

      {/* Browser Password Import Preview Modal */}
      {!isLocked && showBrowserImport && browserImportResult && (
        <BrowserImportPreview
          importResult={browserImportResult}
          duplicates={browserImportDups}
          existingCount={activeItems.length}
          importStrategy={browserImportStrategy}
          setImportStrategy={setBrowserImportStrategy}
          onConfirm={handleBrowserImportConfirm}
          onCancel={() => {
            setShowBrowserImport(false);
            setBrowserImportResult(null);
          }}
        />
      )}

      {/* Custom Secure Erase / Deletion Confirmation Modal */}
      {!isLocked && deleteConfirm && (
        <DeleteConfirmModal
          data={deleteConfirm}
          onConfirm={confirmDeleteAction}
          onCancel={() => setDeleteConfirm(null)}
        />
      )}

      {/* About modal（锁定后强制隐藏，避免遮挡解锁页） */}
      {!isLocked && (
        <AboutModal
          open={aboutOpen}
          onClose={() => setAboutOpen(false)}
          version={appVersion}
        />
      )}

      {/* Clear generator history confirmation */}
      {!isLocked && clearHistoryConfirm && (
        <div className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setClearHistoryConfirm(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-5 text-left" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-black text-slate-800">{t("清空最近生成记录？")}</h3>
            <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
              {t("清空后将无法找回此前生成的临时密码，请确认重要密码已保存至保险箱。")}
            </p>
            <div className="mt-4 flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setClearHistoryConfirm(false)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs px-4 py-2 rounded-lg transition-colors cursor-pointer"
              >
                {t("取消")}
              </button>
              <button
                type="button"
                onClick={() => {
                  clearGeneratorHistory();
                  setClearHistoryConfirm(false);
                  showToast(t("已清空最近生成记录"));
                }}
                className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs px-4 py-2 rounded-lg transition-colors cursor-pointer"
              >
                {t("清空")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WebDAV sync conflict modal (global: manual sync + auto-sync, per-item smart merge) */}
      <WebDavConflictModal
        open={!isLocked && webdav.conflict}
        pendingMerge={webdav.pendingMerge}
        busy={webdav.busy}
        onResolveItems={webdav.resolveItemConflicts}
        onFallbackResolve={webdav.resolveConflict}
        onClose={webdav.dismissConflict}
      />

      {/* Offline Emergency Kit modal */}
      {!isLocked && emergencyKitOpen && (
        <Suspense fallback={null}>
          <EmergencyKitModal
            open={emergencyKitOpen}
            onClose={() => setEmergencyKitOpen(false)}
            version={appVersion}
            kdf={selectedKdf}
            itemCount={activeItems.length}
            webdavUrl={webdav.form.url}
            showToast={showToast}
          />
        </Suspense>
      )}

      {/* Up-to-date result modal */}
      {!isLocked && (
        <UpToDateModal
          open={upToDateModalOpen}
          currentVersion={appVersion}
          onClose={() => setUpToDateModalOpen(false)}
        />
      )}

      {/* In-app update modal (Clash Verge style) */}
      {!isLocked && (
        <UpdateModal
          open={updateModalOpen && !!updaterAvailable}
          version={updaterAvailable?.version || ""}
          currentVersion={appVersion}
          notes={updaterAvailable?.body || ""}
          phase={updatePhase}
          progress={updateProgress}
          error={updateError}
          onClose={() => setUpdateModalOpen(false)}
          onInstall={handleInstallUpdate}
          onOpenRelease={() => shellOpen(`https://github.com/NovanJex/SecureVault/releases/tag/v${updaterAvailable?.version || ""}`)}
        />
      )}
    </div>
  );
}
