// SecurityAudit — 安全审计仪表板（弱密码 / 复用 / 泄露检测）

import React from "react";
import { ShieldAlert, ShieldCheck, RefreshCw, AlertTriangle, Copy, EyeOff, Download, Clock } from "lucide-react";
import {
  platformSaveDialog as save,
  platformInvoke as invoke,
} from "../utils/platformBridge";
import { isZh, t, tf } from "../i18n";
import { isExpired, daysUntilExpiry } from "../utils/dateUtils";
import { KNOWN_COMPROMISED, calculateStrength, parseUpdatedAtMs } from "../hooks/useSecurityAudit";
import type { ToastType } from "../App";

export interface SecurityAuditProps {
  isAuditScanning: boolean;
  hasAuditScanned: boolean;
  totalCount: number;
  weakCount: number;
  reusedCount: number;
  compromisedCount: number;
  expiredCount: number;
  /** 超过 365 天未更新的条目数 */
  oldCount: number;
  ignoredCount: number;
  passMap: Record<string, number>;
  items: Array<{
    id: string;
    title: string;
    username?: string;
    password?: string;
    strength: "weak" | "medium" | "strong";
    ignoreSecurityWarning?: boolean;
    /** 以下字段用于安全报告导出（VaultItem 结构兼容） */
    type?: "login" | "card" | "note" | "identity";
    expiresAt?: string;
    updatedAt?: string;
  }>;
  onStartAudit: () => void;
  onFixItem: (id: string) => void;
  onToggleIgnore: (id: string) => void;
  onCopyPassword: (text: string) => void;
  showToast: (msg: string, type?: ToastType) => void;
}

/** 评分计算 */
function calcScore(weak: number, reused: number, compromised: number): number {
  return Math.max(10, Math.min(100, 100 - (weak * 15) - (reused * 10) - (compromised * 20)));
}

export const SecurityAudit: React.FC<SecurityAuditProps> = ({
  isAuditScanning, hasAuditScanned,
  totalCount, weakCount, reusedCount, compromisedCount, expiredCount, oldCount, ignoredCount,
  passMap, items,
  onStartAudit, onFixItem, onToggleIgnore, onCopyPassword, showToast,
}) => {
  const score = calcScore(weakCount, reusedCount, compromisedCount);

  /** 导出密码健康报告（CSV，不含明文密码；UTF-8 BOM 防 Excel 乱码） */
  const handleExportReport = async () => {
    try {
      const header = [t("标题"), t("类型"), t("用户名"), t("强度"), t("复用次数"), t("泄露匹配"), t("到期日期"), t("最近修改")];
      const rows = items.map(item => {
        const typeLabel = item.type === "login" ? t("常规账号")
          : item.type === "card" ? t("虚拟卡券")
          : item.type === "note" ? t("安全备忘")
          : item.type === "identity" ? t("密保资料")
          : "";
        const strengthLabel = item.strength === "strong" ? t("安全")
          : item.strength === "medium" ? t("中等") : t("风险");
        const reuseCount = item.password ? (passMap[item.password] || 0) : 0;
        const breached = item.password && KNOWN_COMPROMISED.has(item.password.toLowerCase()) ? t("是") : t("否");
        return [
          item.title,
          typeLabel,
          item.username || "",
          strengthLabel,
          String(reuseCount),
          breached,
          item.expiresAt || "",
          item.updatedAt || "",
        ];
      });
      const escapeCell = (v: string) => /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      const csv = "\uFEFF" + [header, ...rows].map(r => r.map(escapeCell).join(",")).join("\r\n");

      const filePath = await save({
        filters: [{ name: t("安全报告"), extensions: ["csv"] }],
        defaultPath: `SecureVault_Security_Report_${new Date().toISOString().slice(0, 10)}.csv`,
      });
      if (!filePath) return;
      await invoke('write_export_file', { path: filePath, content: csv });
      showToast(t("安全报告已导出"));
    } catch (e) {
      console.error("导出安全报告失败:", e);
      showToast(t("导出安全报告失败"), "error");
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden font-sans bg-slate-50">
      {/* Header */}
      <div className="pt-4 pb-3 px-4 md:px-6 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0 font-sans">
        <div className="flex items-center space-x-2 text-left">
          <ShieldAlert className="w-5 h-5 text-rose-600 animate-pulse shrink-0" />
          <div>
            <h3 className="text-xs font-bold text-slate-800 leading-tight">{t("保险箱本地多维安全审计智库")}</h3>
            <p className="text-[10px] text-slate-400 mt-0.5">{t("在本地分析密码强度、复用与泄露风险")}</p>
          </div>
        </div>
        <div className="flex items-center space-x-2 shrink-0 self-start md:self-auto">
          {hasAuditScanned && (
            <button type="button" onClick={handleExportReport}
              className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer flex items-center space-x-1 shadow-sm">
              <Download className="w-3 h-3" />
              <span>{t("导出报告")}</span>
            </button>
          )}
          <div className="flex items-center space-x-1.5 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 block animate-pulse"></span>
            <span className="text-[9px] font-bold text-rose-600 font-mono tracking-wider">AUDIT ENGINE</span>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 md:p-8 bg-slate-50">
        <div className="max-w-4xl mx-auto bg-white border border-slate-200/80 rounded-2xl p-6 md:p-8 shadow-sm space-y-6 flex flex-col justify-between min-h-full">

          {!hasAuditScanned && !isAuditScanning ? (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center max-w-2xl mx-auto my-auto w-full">
              <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-indigo-100 shadow-inner">
                <ShieldAlert className="w-8 h-8 animate-pulse text-indigo-500" />
              </div>
              <h3 className="text-sm font-bold text-slate-800 mb-1.5">{t("准备执行全库深度密码防泄漏审计")}</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto mb-6 leading-relaxed">
                {t("通过密码强度分析、复用检测与已知泄露密码比对，进行多维度本地审计。")}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-left mb-8 max-w-lg mx-auto">
                {[
                  { title: t("1. 弱密码检测"), desc: t("检测过于简单的密码。") },
                  { title: t("2. 密码复用碰撞"), desc: t("找出在多个网站重复使用的密码。") },
                  { title: t("3. 已泄漏特征碰撞"), desc: t("比对已知泄露密码，找出高风险账号。") },
                ].map(c => (
                  <div key={c.title} className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm">
                    <span className="text-xs font-bold text-slate-700 block mb-1">{c.title}</span>
                    <p className="text-[10px] text-slate-500 leading-relaxed">{c.desc}</p>
                  </div>
                ))}
              </div>
              <button type="button" onClick={onStartAudit}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-6 py-3 rounded-xl transition shadow-md inline-flex items-center space-x-2 cursor-pointer font-sans">
                <ShieldCheck className="w-4 h-4" /><span>{t("开启一键全库深度安全审计")}</span>
              </button>
            </div>
          ) : isAuditScanning ? (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-12 text-center max-w-md mx-auto my-auto flex flex-col items-center w-full">
              <div className="relative w-20 h-20 mb-6 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-4 border-indigo-100 animate-ping"></div>
                <div className="w-14 h-14 bg-indigo-600 rounded-full flex items-center justify-center text-white shadow-lg relative z-10">
                  <RefreshCw className="w-6 h-6 animate-spin" />
                </div>
              </div>
              <h3 className="text-sm font-bold text-slate-800 mb-1.5">{t("正在执行本地安全审计...")}</h3>
              <p className="text-xs text-slate-400">{t("基于密码强度、复用与泄露检测进行诊断")}</p>
            </div>
          ) : (
            <>
              {/* Score & Summary */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8 items-center bg-slate-50 border border-slate-200/80 p-6 rounded-2xl">
                <div className="flex flex-col items-center text-center">
                  <div className="relative w-28 h-28 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                      <path className="text-slate-200" strokeWidth="3.5" stroke="currentColor" fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                      <path className={score >= 80 ? "text-emerald-500" : score >= 55 ? "text-amber-500" : "text-rose-500"}
                        strokeWidth="3.5" strokeDasharray={`${score}, 100`} strokeLinecap="round" stroke="currentColor" fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                    </svg>
                    <div className="absolute flex flex-col items-center">
                      <span className="text-2xl font-black font-sans tracking-tight text-slate-800">{score}</span>
                      <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wide">{t("密码库评分")}</span>
                    </div>
                  </div>
                  <p className={`text-xs font-bold mt-3 ${score >= 80 ? "text-emerald-600" : score >= 55 ? "text-amber-600" : "text-rose-600"}`}>
                    {score >= 80 ? t("安全状况：良好") : score >= 55 ? t("安全状况：需改进") : t("安全状况：危险")}
                  </p>
                </div>
                <div className="md:col-span-2 space-y-4">
                  <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wide">{t("全库诊断摘要统计")}</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    <StatBox label={t("本地总资产条目")} value={tf.auditCount(totalCount)} />
                    <StatBox label={t("弱密码条目")} value={tf.auditCount(weakCount)} color="rose" />
                    <StatBox label={t("复用漏洞条目")} value={tf.auditCount(reusedCount)} color="amber" />
                    <StatBox label={t("到期/过期条目")} value={tf.auditCount(expiredCount)} color={expiredCount > 0 ? "amber" : undefined} />
                    <StatBox label={t("超过一年未更新")} value={tf.auditCount(oldCount)} color={oldCount > 0 ? "amber" : undefined} />
                  </div>
                  <p className="text-[10px] text-slate-500 leading-relaxed">{t("※ 本报告完全在本地生成，不上传任何数据。")}</p>
                </div>
              </div>

              <div className="space-y-6">
                {/* Weak passwords */}
                <AlertSection title={tf.weakAlertTitle(weakCount)} icon={<AlertTriangle className="w-4 h-4 text-rose-500" />} count={weakCount}
                  emptyMsg={t("✨ 表现优秀！本地数据库中所有密码条目皆符合高强度标准。")}>
                  {items.filter(i => i.password && !i.ignoreSecurityWarning && calculateStrength(i.password) === "weak").map(i => (
                    <AlertRow key={i.id} item={i} tag={t("高危")} tagColor="rose"
                      detail={tf.weakDetail(i.username || t("未知"), i.password?.length || 0)}
                      btnLabel={t("一键安全修补")} onAction={() => onFixItem(i.id)} />
                  ))}
                </AlertSection>

                {/* Reused passwords */}
                <AlertSection title={tf.reuseAlertTitle(reusedCount)} icon={<Copy className="w-4 h-4 text-amber-500" />} count={reusedCount}
                  emptyMsg={t("✨ 表现极佳！本地库中无密码重合交叉，有效防范撞库风险。")}>
                  {items.filter(i => i.password && !i.ignoreSecurityWarning && passMap[i.password] > 1).map(i => {
                    const dupes = items.filter(v => !v.ignoreSecurityWarning && v.password === i.password && v.id !== i.id).map(d => d.title).join(isZh ? "、" : ", ");
                    return (
                      <AlertRow key={i.id} item={i} tag={tf.reuseTimes(passMap[i.password!])} tagColor="amber"
                        detail={tf.reuseDetail(passMap[i.password!] - 1)}
                        extraLine={<span className="text-[10px] text-rose-500 font-medium flex items-center gap-1">{t("⚠️ 重合条目: ")}<span className="bg-rose-50 text-rose-600 px-1.5 py-0.5 rounded border border-rose-100/80 font-bold text-[10px] truncate max-w-xs">{dupes}</span></span>}
                        btnLabel={t("生成新密码")} onAction={() => onFixItem(i.id)} />
                    );
                  })}
                </AlertSection>

                {/* Compromised */}
                <AlertSection title={tf.compromisedAlertTitle(compromisedCount)} icon={<ShieldAlert className="w-4 h-4 text-rose-600" />} count={compromisedCount}
                  emptyMsg={t("✨ 表现合规！未碰撞到已公开泄漏的密码学特征备份。")}>
                  {items.filter(i => i.password && !i.ignoreSecurityWarning && KNOWN_COMPROMISED.has(i.password.toLowerCase())).map(i => (
                    <AlertRow key={i.id} item={i} tag={t("高危已泄漏")} tagColor="rose" animate
                      detail={t("⚠️ 通用密码在 HIBP 本地备份集碰撞中已曝光")}
                      btnLabel={t("紧急一键安全重构")} onAction={() => onFixItem(i.id)} danger />
                  ))}
                </AlertSection>

                {/* Old passwords (>365 days since last update) */}
                <AlertSection title={tf.oldAlertTitle(oldCount)} icon={<Clock className="w-4 h-4 text-amber-500" />} count={oldCount}
                  emptyMsg={t("✨ 所有密码均在一年内更新过。")}>
                  {items.filter(i => {
                    if (!i.password || i.ignoreSecurityWarning || !i.updatedAt) return false;
                    const ts = parseUpdatedAtMs(i.updatedAt);
                    return Number.isFinite(ts) && Date.now() - ts > 365 * 24 * 60 * 60 * 1000;
                  }).map(i => {
                    const days = Math.floor((Date.now() - parseUpdatedAtMs(i.updatedAt)) / (24 * 60 * 60 * 1000));
                    return (
                      <AlertRow key={i.id} item={i} tag={t("老化")} tagColor="amber"
                        detail={tf.oldDetail(i.username || t("未知"), days)}
                        btnLabel={t("修改密码")} onAction={() => onFixItem(i.id)} />
                    );
                  })}
                </AlertSection>

                {/* Expired / Expiring soon */}
                <AlertSection title={`${t("到期 / 即将到期凭证")} (${expiredCount})`} icon={<Clock className="w-4 h-4 text-amber-500" />} count={expiredCount}
                  emptyMsg={t("✨ 所有设置了到期日的凭证均在有效期内。")}>
                  {items.filter(i => i.expiresAt && (isExpired(i.expiresAt) || daysUntilExpiry(i.expiresAt) <= 30)).map(i => {
                    const expired = isExpired(i.expiresAt!);
                    const days = daysUntilExpiry(i.expiresAt!);
                    return (
                      <div key={i.id} className="bg-slate-50 border border-slate-200/80 p-3.5 rounded-xl flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 text-left">
                          <div className="flex items-center space-x-2 min-w-0">
                            <span className="text-xs font-bold text-slate-800 truncate">{i.title}</span>
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${expired ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700"}`}>
                              {expired ? t("已过期") : t("即将到期")}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 mt-1 font-mono">
                            {expired ? tf.expiredOn(i.expiresAt!) : tf.daysLeftLong(days)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </AlertSection>

                {/* Ignored */}
                {ignoredCount > 0 && (
                  <div className="pt-4 border-t border-slate-200">
                    <h4 className="text-xs font-bold text-slate-500 mb-3 flex items-center space-x-1.5">
                      <EyeOff className="w-4 h-4 text-slate-400" /><span>{tf.ignoredTitle(ignoredCount)}</span>
                    </h4>
                    <div className="space-y-2.5">
                      {items.filter(i => i.ignoreSecurityWarning).map(i => {
                        const pw = i.password || "";
                        const reason = pw && KNOWN_COMPROMISED.has(pw.toLowerCase())
                          ? t("已知泄露密码")
                          : pw && calculateStrength(pw) === "weak"
                            ? t("高危弱密码")
                            : pw && (passMap[pw] || 0) > 1
                              ? t("交叉重复复用")
                              : t("已忽略安全告警");
                        return (
                        <div key={i.id} className="bg-slate-100/60 border border-slate-200/80 p-3.5 rounded-xl flex items-center justify-between gap-3 shadow-sm">
                          <div className="min-w-0 flex-1 text-left">
                            <div className="flex items-center space-x-2 min-w-0">
                              <span className="text-xs font-bold text-slate-700 truncate">{i.title}</span>
                              <span className="text-[9px] font-mono bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded font-bold shrink-0">{t("已忽略")}</span>
                            </div>
                            <p className="text-[10px] text-slate-400 mt-1 font-mono">{tf.diagState(reason)}</p>
                          </div>
                          <button type="button" onClick={() => onToggleIgnore(i.id)}
                            className="bg-white hover:bg-slate-50 text-slate-700 font-bold text-[10px] px-3 py-1.5 rounded-lg border border-slate-200 shadow-sm transition-all shrink-0 cursor-pointer font-sans">{t("恢复安全监控")}</button>
                        </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// ---- Sub-components ----

const STAT_COLOR_STYLES: Record<string, { dot: string; text: string }> = {
  rose: { dot: "bg-rose-500", text: "text-rose-600" },
  amber: { dot: "bg-amber-500", text: "text-amber-600" },
  emerald: { dot: "bg-emerald-500", text: "text-emerald-600" },
  indigo: { dot: "bg-indigo-500", text: "text-indigo-600" },
};

const TAG_COLOR_STYLES: Record<string, string> = {
  rose: "bg-rose-50 text-rose-600",
  amber: "bg-amber-50 text-amber-600",
  emerald: "bg-emerald-50 text-emerald-600",
  indigo: "bg-indigo-50 text-indigo-600",
};

const StatBox: React.FC<{ label: string; value: string; color?: string }> = ({ label, value, color }) => {
  const style = color ? STAT_COLOR_STYLES[color] : undefined;
  return (
    <div className="bg-white p-3 rounded-xl border border-slate-200">
      <span className="text-[10px] text-slate-400 font-bold flex items-center space-x-1">
        {style && <span className={`w-1.5 h-1.5 rounded-full ${style.dot} shrink-0`}></span>}
        <span>{label}</span>
      </span>
      <span className={`text-sm font-black font-mono mt-0.5 block ${style ? style.text : "text-slate-800"}`}>{value}</span>
    </div>
  );
};

const AlertSection: React.FC<{
  title: string; icon: React.ReactNode; count: number; emptyMsg: string; children: React.ReactNode;
}> = ({ title, icon, count, emptyMsg, children }) => (
  <div>
    <h4 className="text-xs font-bold text-slate-700 mb-3 flex items-center space-x-1.5">{icon}<span>{title}</span></h4>
    {count === 0 ? (
      <p className="text-xs text-emerald-600 bg-emerald-50/50 border border-emerald-100 p-3 rounded-xl font-medium">{emptyMsg}</p>
    ) : (
      <div className="space-y-2.5">{children}</div>
    )}
  </div>
);

const AlertRow: React.FC<{
  item: { id: string; title: string; username?: string; password?: string };
  tag: string; tagColor: string; animate?: boolean; detail: string;
  extraLine?: React.ReactNode; btnLabel: string; onAction: () => void; danger?: boolean;
}> = ({ item, tag, tagColor, animate, detail, extraLine, btnLabel, onAction, danger }) => (
  <div className="bg-white border border-slate-200/80 p-3.5 rounded-xl flex items-center justify-between gap-3 shadow-sm hover:border-slate-300 transition-all">
    <div className="min-w-0 text-left flex-1">
      <div className="flex items-center space-x-2 min-w-0">
        <span className="text-xs font-bold text-slate-800 truncate">{item.title}</span>
        <span className={`text-[9px] font-mono ${TAG_COLOR_STYLES[tagColor] || "bg-slate-100 text-slate-600"} px-1.5 py-0.5 rounded font-bold shrink-0 ${animate ? "animate-pulse" : ""}`}>{tag}</span>
      </div>
      <p className="text-[10px] text-slate-500 mt-1 font-mono truncate">{detail}</p>
      {extraLine}
    </div>
    <button type="button" onClick={onAction}
      className={`font-bold text-[10px] px-3 py-1.5 rounded-lg transition-colors shrink-0 cursor-pointer font-sans h-fit self-center ${danger ? "bg-rose-600 hover:bg-rose-700 text-white shadow-sm" : "bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200"}`}>
      {btnLabel}
    </button>
  </div>
);
