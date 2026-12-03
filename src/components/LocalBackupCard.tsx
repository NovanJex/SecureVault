// LocalBackupCard.tsx — 本地自动备份行（v1.8.1 设置中心方案 A）
// 作为「同步与备份」分组卡内的纯白行渲染；备份列表仍收在 VaultBackupModal 弹窗中。
import { useEffect, useState } from "react";
import { HardDrive } from "lucide-react";
import { t, tf } from "../i18n";
import VaultBackupModal from "./VaultBackupModal";
import { listVaultBackups } from "../utils/tauriBridge";

export default function LocalBackupCard() {
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [backupCount, setBackupCount] = useState<number | null>(null);

  // 弹窗关闭后刷新备份数量
  useEffect(() => {
    listVaultBackups()
      .then((list) => setBackupCount(list.length))
      .catch(() => setBackupCount(0));
  }, [backupModalOpen]);

  return (
    <div className="p-4 sm:px-5 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
          <HardDrive className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-slate-900">{t("本地自动备份")}</p>
            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-600 text-xs font-semibold">
              {backupCount === null ? "…" : tf.backupKept(backupCount)}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {t("每次保存时自动保留最近 5 份备份（间隔至少 10 分钟），用于误操作或文件损坏时恢复。")}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setBackupModalOpen(true)}
        className="shrink-0 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
      >
        {t("查看备份")}
      </button>
      <VaultBackupModal open={backupModalOpen} onClose={() => setBackupModalOpen(false)} />
    </div>
  );
}
