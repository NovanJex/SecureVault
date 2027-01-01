import { useEffect, useState } from "react";
import { AlertTriangle, Check, Cloud, Eye, EyeOff, GitMerge, Laptop, RefreshCw, ShieldCheck, X } from "lucide-react";
import { t, tf } from "../i18n";
import type { ConflictChoice, PendingMergeState } from "../hooks/useWebDavSync";
import type { MergeConflict } from "../utils/tauriBridge";

interface WebDavConflictModalProps {
  open: boolean;
  pendingMerge: PendingMergeState | null;
  busy: boolean;
  onResolveItems: (choices: Record<string, "local" | "remote">) => Promise<void>;
  onFallbackResolve: (choice: ConflictChoice) => Promise<void>;
  onClose: () => void;
}

const SENSITIVE_FIELDS = new Set(["password", "cardNumber", "cardCvv", "otpSecret"]);

function getFieldLabel(field: string): string {
  const map: Record<string, string> = {
    title: "标题",
    username: "用户名",
    password: "密码",
    url: "网址",
    folder: "文件夹",
    notes: "备注",
    otpSecret: "两步验证",
    expiresAt: "到期日",
    isFavorite: "收藏状态",
    deletedAt: "回收站状态",
    customFields: "自定义字段",
    cardName: "持卡人",
    cardNumber: "卡号",
    cardExpiry: "有效期",
    cardCvv: "CVV",
    identityName: "姓名",
    identityEmail: "邮箱",
    identityPhone: "电话",
    identityAddress: "地址",
  };
  return t(map[field] || field);
}

function formatFieldValue(field: string, item: Record<string, unknown> | null, revealSensitive: boolean): string {
  if (!item) return t("（已删除）");
  const raw = item[field];
  if (raw === undefined || raw === null || raw === "") return t("（空）");
  if (typeof raw === "boolean") return raw ? t("是") : t("否");
  if (typeof raw === "object") {
    try {
      return JSON.stringify(raw);
    } catch {
      return String(raw);
    }
  }
  const str = String(raw);
  if (SENSITIVE_FIELDS.has(field) && !revealSensitive) {
    return "•".repeat(Math.min(Math.max(str.length, 6), 14));
  }
  return str;
}

function getConflictBadge(conflict: MergeConflict): { label: string; className: string } {
  if (conflict.kind === "both_modified") {
    return {
      label: t("双端修改"),
      className: "bg-amber-50 text-amber-700 border-amber-200/80",
    };
  }
  if (conflict.kind === "local_deleted_remote_modified") {
    return {
      label: t("本机已删 · 云端有改"),
      className: "bg-rose-50 text-rose-700 border-rose-200/80",
    };
  }
  return {
    label: t("云端已删 · 本机有改"),
    className: "bg-rose-50 text-rose-700 border-rose-200/80",
  };
}

export default function WebDavConflictModal({
  open,
  pendingMerge,
  busy,
  onResolveItems,
  onFallbackResolve,
  onClose,
}: WebDavConflictModalProps) {
  const [choices, setChoices] = useState<Record<string, "local" | "remote">>({});
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    if (!pendingMerge) {
      setChoices({});
      setRevealedIds({});
      setShowAdvanced(false);
      return;
    }
    const initial: Record<string, "local" | "remote"> = {};
    for (const c of pendingMerge.conflicts) {
      initial[c.id] = "local";
    }
    setChoices(initial);
    setRevealedIds({});
    setShowAdvanced(false);
  }, [pendingMerge]);

  if (!open) return null;

  // 兜底：若没有逐条合并详情（例如旧流程触发），保留传统整库选择
  if (!pendingMerge || pendingMerge.conflicts.length === 0) {
    return (
      <div
        className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={() => { if (!busy) onClose(); }}
      >
        <div
          className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-5 text-left"
          onClick={(e) => e.stopPropagation()}
        >
          <h3 className="text-sm font-black text-slate-800">{t("同步冲突")}</h3>
          <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
            {t("本地与服务器都有更新，请选择保留哪一份：")}
          </p>
          <div className="mt-4 space-y-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void onFallbackResolve("upload")}
              className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-xs py-2.5 rounded-lg transition-colors cursor-pointer"
            >
              {t("用本地覆盖服务器")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onFallbackResolve("download")}
              className="w-full bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 font-bold text-xs py-2.5 rounded-lg transition-colors cursor-pointer"
            >
              {t("用服务器覆盖本地")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="w-full text-[11px] font-medium text-slate-500 hover:text-slate-700 py-1.5 cursor-pointer"
            >
              {t("取消")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { conflicts, stats } = pendingMerge;
  const autoCount =
    stats.autoAddedFromRemote + stats.autoUpdatedFromRemote + stats.autoDeletedFromRemote;

  const setAllChoices = (side: "local" | "remote") => {
    const next: Record<string, "local" | "remote"> = {};
    for (const c of conflicts) next[c.id] = side;
    setChoices(next);
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => { if (!busy) onClose(); }}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 mt-0.5">
              <GitMerge className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900">{t("同步冲突 · 逐条裁决")}</h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {tf.conflictSummary(conflicts.length, autoCount)}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
            title={t("取消")}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Reassurance banner + batch actions */}
        <div className="px-5 py-2.5 bg-slate-50/90 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{t("被覆盖的密码会自动保存到历史密码中，不会丢失")}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => setAllChoices("local")}
              className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-[11px] font-semibold text-slate-700 hover:text-indigo-700 transition cursor-pointer disabled:opacity-50"
            >
              {t("全部保留本机")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setAllChoices("remote")}
              className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-[11px] font-semibold text-slate-700 hover:text-indigo-700 transition cursor-pointer disabled:opacity-50"
            >
              {t("全部使用云端")}
            </button>
          </div>
        </div>

        {/* Conflict cards */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {conflicts.map((conflict) => {
            const selected = choices[conflict.id] ?? "local";
            const badge = getConflictBadge(conflict);
            const title =
              String(
                (conflict.local?.title ?? conflict.remote?.title ?? "") || ""
              ).trim() || t("未命名条目");
            const fieldsToShow =
              conflict.changedFields.length > 0
                ? conflict.changedFields
                : ["title", "username", "password", "notes"].filter(
                    (f) => conflict.local?.[f] || conflict.remote?.[f]
                  );
            const hasSensitive = fieldsToShow.some((f) => SENSITIVE_FIELDS.has(f));
            const revealed = !!revealedIds[conflict.id];

            return (
              <div
                key={conflict.id}
                className="rounded-xl border border-slate-200/90 bg-white shadow-xs overflow-hidden"
              >
                {/* Card top */}
                <div className="px-3.5 py-2.5 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="text-xs font-bold text-slate-800 truncate">{title}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  {hasSensitive && (
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedIds((prev) => ({
                          ...prev,
                          [conflict.id]: !prev[conflict.id],
                        }))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-indigo-600 transition-colors cursor-pointer"
                    >
                      {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{revealed ? t("隐藏密码") : t("显示密码")}</span>
                    </button>
                  )}
                </div>

                {/* Diff comparison */}
                <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
                  {/* Local column */}
                  <div
                    className={`p-3 transition-colors ${
                      selected === "local" ? "bg-indigo-50/40" : "bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                        <Laptop className="w-3.5 h-3.5 text-indigo-500" />
                        {t("本机版本")}
                      </span>
                      {typeof conflict.local?.updatedAt === "string" && conflict.local.updatedAt && (
                        <span className="text-[10px] font-mono text-slate-400">
                          {conflict.local.updatedAt.replace("T", " ").substring(0, 16)}
                        </span>
                      )}
                    </div>
                    {conflict.local ? (
                      <dl className="space-y-1.5 text-[11px]">
                        {fieldsToShow.map((field) => (
                          <div key={field} className="grid grid-cols-[64px_1fr] gap-2">
                            <dt className="text-slate-400 truncate">{getFieldLabel(field)}</dt>
                            <dd className="text-slate-700 font-mono break-all">
                              {formatFieldValue(field, conflict.local, revealed)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    ) : (
                      <p className="text-xs font-semibold text-rose-600 py-1">{t("（已删除）")}</p>
                    )}
                  </div>

                  {/* Remote column */}
                  <div
                    className={`p-3 transition-colors ${
                      selected === "remote" ? "bg-indigo-50/40" : "bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                        <Cloud className="w-3.5 h-3.5 text-sky-500" />
                        {t("云端版本")}
                      </span>
                      {typeof conflict.remote?.updatedAt === "string" && conflict.remote.updatedAt && (
                        <span className="text-[10px] font-mono text-slate-400">
                          {conflict.remote.updatedAt.replace("T", " ").substring(0, 16)}
                        </span>
                      )}
                    </div>
                    {conflict.remote ? (
                      <dl className="space-y-1.5 text-[11px]">
                        {fieldsToShow.map((field) => (
                          <div key={field} className="grid grid-cols-[64px_1fr] gap-2">
                            <dt className="text-slate-400 truncate">{getFieldLabel(field)}</dt>
                            <dd className="text-slate-700 font-mono break-all">
                              {formatFieldValue(field, conflict.remote, revealed)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    ) : (
                      <p className="text-xs font-semibold text-rose-600 py-1">{t("（已删除）")}</p>
                    )}
                  </div>
                </div>

                {/* Per-item choice buttons */}
                <div className="px-3.5 py-2.5 bg-slate-50/50 border-t border-slate-100 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setChoices((prev) => ({ ...prev, [conflict.id]: "local" }))}
                    className={`py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition cursor-pointer disabled:opacity-50 ${
                      selected === "local"
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                        : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:text-indigo-700"
                    }`}
                  >
                    {selected === "local" && <Check className="w-3.5 h-3.5" />}
                    <span>{conflict.local ? t("保留本机") : t("保留本机删除")}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setChoices((prev) => ({ ...prev, [conflict.id]: "remote" }))}
                    className={`py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition cursor-pointer disabled:opacity-50 ${
                      selected === "remote"
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                        : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:text-indigo-700"
                    }`}
                  >
                    {selected === "remote" && <Check className="w-3.5 h-3.5" />}
                    <span>{conflict.remote ? t("使用云端") : t("使用云端删除")}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="text-[11px] font-medium text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              {t("高级覆盖选项")}
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200/70 transition cursor-pointer disabled:opacity-50"
              >
                {t("取消")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onResolveItems(choices)}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:cursor-not-allowed"
              >
                {busy && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>{busy ? t("正在合并同步...") : t("确认合并并同步")}</span>
              </button>
            </div>
          </div>

          {showAdvanced && (
            <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onFallbackResolve("upload")}
                className="px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-rose-300 text-[11px] font-medium text-slate-600 hover:text-rose-700 transition cursor-pointer disabled:opacity-50"
              >
                {t("用本地覆盖服务器")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onFallbackResolve("download")}
                className="px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-rose-300 text-[11px] font-medium text-slate-600 hover:text-rose-700 transition cursor-pointer disabled:opacity-50"
              >
                {t("用服务器覆盖本地")}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
