// VaultBackupModal.tsx — 本地备份列表弹窗（v1.8.1：由内联卡片改为可点击入口 + 弹窗）
import { useEffect, useState } from "react";
import { ArchiveRestore, X } from "lucide-react";
import { t, localizeError } from "../i18n";
import { listVaultBackups, restoreVaultBackup, type VaultBackupInfo } from "../utils/tauriBridge";

interface VaultBackupModalProps {
  open: boolean;
  onClose: () => void;
}

function formatBackupTime(modified: string | null): string {
  if (!modified) return "—";
  try {
    return new Date(Number(modified) * 1000).toLocaleString();
  } catch {
    return modified;
  }
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function VaultBackupModal({ open, onClose }: VaultBackupModalProps) {
  const [backups, setBackups] = useState<VaultBackupInfo[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [statusType, setStatusType] = useState<"success" | "error">("error");

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setStatus("");
    setBusy(false);
    setBackups(null);
    listVaultBackups()
      .then((list) => { if (!cancelled) setBackups(list); })
      .catch(() => { if (!cancelled) setBackups([]); });
    return () => { cancelled = true; };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const safeClose = () => {
    if (!busy) onClose();
  };

  const handleRestore = async (name: string) => {
    if (!window.confirm(t("确定要恢复此备份吗？当前数据会先自动备份一份，应用随后重新加载。"))) return;
    setBusy(true);
    setStatus("");
    try {
      await restoreVaultBackup(name);
      setStatusType("success");
      setStatus(t("已恢复备份，应用将重新加载。"));
      setTimeout(() => window.location.reload(), 1200);
    } catch (e) {
      setStatusType("error");
      setStatus(t("❌ 恢复备份失败: ") + localizeError(e));
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={safeClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-5 pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-800 flex items-center space-x-2">
              <ArchiveRestore className="w-4 h-4 text-indigo-500 shrink-0" />
              <span>{t("本地自动备份")}</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              {t("每次保存自动保留最近 5 份（间隔至少 10 分钟）。如果误删或改错数据，可随时从这里恢复。")}
            </p>
          </div>
          <button
            type="button"
            onClick={safeClose}
            disabled={busy}
            className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title={t("关闭")}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 max-h-[50vh] space-y-2">
          {backups === null ? (
            <p className="text-xs text-slate-400">{t("加载中...")}</p>
          ) : backups.length === 0 ? (
            <p className="text-xs text-slate-400">{t("暂无备份（保存后会自动生成）")}</p>
          ) : (
            backups.map((b) => (
              <div
                key={b.name}
                className="flex items-center justify-between bg-slate-50 border border-slate-200/70 rounded-xl px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs text-slate-800 font-mono font-semibold truncate">{formatBackupTime(b.modified)}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{formatSize(b.size)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRestore(b.name)}
                  disabled={busy}
                  className="shrink-0 text-xs font-semibold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/60 rounded-lg px-3 py-1.5 transition-colors cursor-pointer disabled:opacity-50 flex items-center space-x-1"
                >
                  <ArchiveRestore className="w-3 h-3" />
                  <span>{t("恢复")}</span>
                </button>
              </div>
            ))
          )}
        </div>

        {status && (
          <p className={`px-5 pb-2 text-xs break-words ${statusType === "success" ? "text-emerald-600 font-medium" : "text-rose-500"}`}>
            {status}
          </p>
        )}

        <div className="px-5 py-4 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={safeClose}
            disabled={busy}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs px-4 py-2 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {t("关闭")}
          </button>
        </div>
      </div>
    </div>
  );
}
