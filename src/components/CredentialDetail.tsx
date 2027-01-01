// CredentialDetail — 凭证详情（登录账号 / 虚拟卡券 / 安全备忘 / 密保资料）

import React, { useState, useEffect } from "react";
import {
  ShieldCheck, User, CreditCard, FileText, FileCheck2,
  Edit3, Trash2, Copy, Eye, EyeOff, ExternalLink,
  AlertTriangle, Star, Clock, KeyRound, ChevronDown
} from "lucide-react";
import type { VaultItem } from "../types";
import { generateTotp } from "../utils/tauriBridge";
import { isExpired, daysUntilExpiry, formatDateCn } from "../utils/dateUtils";
import { KNOWN_COMPROMISED } from "../hooks/useSecurityAudit";
import { t, tf, localizeError } from "../i18n";

export interface CredentialDetailProps {
  item: VaultItem;
  revealedPasswords: Record<string, boolean>;
  onToggleReveal: (key: string) => void;
  onToggleFavorite: (id: string) => void;
  onCopy: (text: string, label: string) => void;
  onOpenUrl: (url: string) => void;
  onEdit: () => void;
  onDelete: (id: string, title: string) => void;
  onToggleIgnoreWarning: (id: string) => void;
  onRestoreHistory: (index: number) => void;
  passMap: Record<string, number>;
}

export const CredentialDetail: React.FC<CredentialDetailProps> = ({
  item, revealedPasswords, onToggleReveal, onToggleFavorite,
  onCopy, onOpenUrl, onEdit, onDelete, onToggleIgnoreWarning, onRestoreHistory, passMap,
}) => (
  <div className="flex-1 flex flex-col overflow-hidden font-sans bg-slate-50">
    {/* Top Header */}
    <div className="pt-4 pb-3 px-4 md:px-6 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0 font-sans">
      <div className="flex items-center space-x-2 text-left">
        <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0" />
        <div>
          <h3 className="text-xs font-bold text-slate-800 leading-tight">{t("安全凭证控制台")}</h3>
          <p className="text-[10px] text-slate-400 mt-0.5">{t("已解锁")}</p>
        </div>
      </div>
      <div className="flex items-center space-x-1.5 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200 shrink-0 self-start md:self-auto">
        <span className="w-1.5 h-1.5 rounded-full bg-blue-500 block animate-pulse"></span>
        <span className="text-[9px] font-bold text-blue-600 font-mono tracking-wider">SECURE ACTIVE</span>
      </div>
    </div>

    {/* Content */}
    <div className="flex-1 overflow-y-auto p-4 md:p-8 bg-slate-50">
      <div className="max-w-5xl mx-auto bg-white border border-slate-200/80 rounded-2xl p-6 md:p-8 shadow-sm space-y-6">
        <div className="space-y-6">
          {/* Item header */}
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex items-center space-x-4 min-w-0 flex-1">
              <div className={`w-14 h-14 rounded-xl flex items-center justify-center shrink-0 shadow-sm border ${
                item.type === "login" ? "bg-blue-50 border-blue-100 text-blue-600" :
                item.type === "card" ? "bg-emerald-50 border-emerald-100 text-emerald-600" :
                item.type === "note" ? "bg-sky-50 border-sky-100 text-sky-600" :
                "bg-amber-50 border-amber-100 text-amber-600"
              }`}>
                {item.type === "login" && <User className="w-7 h-7" />}
                {item.type === "card" && <CreditCard className="w-7 h-7" />}
                {item.type === "note" && <FileText className="w-7 h-7" />}
                {item.type === "identity" && <FileCheck2 className="w-7 h-7" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center space-x-2 min-w-0">
                  <h1 className="text-xl font-bold text-slate-900 leading-tight truncate">{item.title}</h1>
                  {item.expiresAt && (() => {
                    const days = daysUntilExpiry(item.expiresAt);
                    if (isExpired(item.expiresAt)) {
                      return <span className="text-[10px] font-bold bg-rose-100 text-rose-700 px-2 py-0.5 rounded shrink-0">{tf.expiredOn(formatDateCn(item.expiresAt))}</span>;
                    }
                    if (days <= 30) {
                      return <span className="text-[10px] font-bold bg-amber-100 text-amber-700 px-2 py-0.5 rounded shrink-0">{tf.daysLeftLong(days)}</span>;
                    }
                    return <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded shrink-0">{tf.expiresOn(formatDateCn(item.expiresAt))}</span>;
                  })()}
                  <button onClick={() => onToggleFavorite(item.id)}
                    className={`p-1 rounded-md transition-all ${item.isFavorite ? "text-amber-500 hover:text-amber-600 bg-amber-50/50" : "text-slate-300 hover:text-amber-400"}`}
                    title={item.isFavorite ? t("取消星标") : t("加入星标")}>
                    <Star className={`w-4 h-4 ${item.isFavorite ? "fill-amber-400 text-amber-500" : ""}`} />
                  </button>
                </div>
                <p className="text-[10px] font-mono text-slate-400 mt-2">{tf.uuidFolder(item.id, item.folder)}</p>
              </div>
            </div>
            <div className="flex items-center space-x-2 shrink-0">
              <button onClick={onEdit}
                className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-md text-xs font-semibold text-slate-700 transition shadow-sm flex items-center space-x-1.5 cursor-pointer">
                <Edit3 className="w-3.5 h-3.5" /><span>{t("编辑条目")}</span>
              </button>
              <button onClick={() => onDelete(item.id, item.title)}
                className="px-3.5 py-2 bg-white hover:bg-rose-50 border border-slate-200 rounded-md text-xs font-semibold text-rose-600 transition shadow-sm flex items-center space-x-1.5 cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" /><span>{t("安全擦除")}</span>
              </button>
            </div>
          </div>

          {/* Detail fields by type */}
          <div className="space-y-6">
            {item.type === "login" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                <Field label={t("用户名 / 登录邮箱")} value={item.username || ""} onCopy={() => onCopy(item.username || "", t("用户名"))} />
                <div className="border-b border-slate-100 pb-2.5 relative group">
                  <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">{t("密码")}</p>
                  <div className="flex items-center justify-between mt-1.5 gap-2">
                    <p className="text-xs font-bold text-slate-800 font-mono tracking-widest break-all min-w-0">
                      {revealedPasswords[item.id] ? item.password : "••••••••••••••••"}
                    </p>
                    <div className="flex items-center space-x-2.5 ml-2 shrink-0">
                      <button type="button" onClick={() => onToggleReveal(item.id)} className="text-slate-400 hover:text-blue-600 transition-colors cursor-pointer"
                        title={revealedPasswords[item.id] ? t("隐藏密码") : t("显示密码")}>
                        {revealedPasswords[item.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button type="button" onClick={() => onCopy(item.password || "", t("密码"))} className="text-slate-400 hover:text-blue-600 transition-colors cursor-pointer" title={t("复制密码")}><Copy className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                </div>
                <div className="border-b border-slate-100 pb-2.5 relative group md:col-span-2">
                  <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">{t("快捷访问网址 URL")}</p>
                  <div className="flex items-center justify-between mt-1.5">
                    <p className="text-xs font-semibold text-blue-600 truncate mr-4 font-mono select-all">{item.url}</p>
                    {item.url && (
                      <button type="button" onClick={() => onOpenUrl(item.url || "")} className="text-slate-400 hover:text-blue-600 transition-colors shrink-0 cursor-pointer" title={t("在系统浏览器中打开")}>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {item.type === "card" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                <Field label={t("资产所有人/备查代号")} value={item.cardName || ""} onCopy={() => onCopy(item.cardName || "", t("持卡人"))} />
                <div className="border-b border-slate-100 pb-2.5 relative group">
                  <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">{t("卡号 / 充值券密钥")}</p>
                  <div className="flex items-center justify-between mt-1.5 gap-2">
                    <p className="text-xs font-bold text-slate-800 font-mono break-all min-w-0">{revealedPasswords[item.id] ? item.cardNumber : "•••• •••• •••• ••••"}</p>
                    <div className="flex items-center space-x-2.5 ml-2 shrink-0">
                      <button type="button" onClick={() => onToggleReveal(item.id)} className="text-slate-400 hover:text-blue-600 transition-colors cursor-pointer" title={revealedPasswords[item.id] ? t("隐藏") : t("显示")}>{revealedPasswords[item.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}</button>
                      <button type="button" onClick={() => onCopy(item.cardNumber || "", t("卡号"))} className="text-slate-400 hover:text-blue-600 transition-colors cursor-pointer" title={t("复制")}><Copy className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                </div>
                <PlainField label={t("有效期/保质期")} value={item.cardExpiry || ""} />
                <div className="border-b border-slate-100 pb-2.5 relative group">
                  <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">{t("辅助说明码")}</p>
                  <div className="flex items-center justify-between mt-1.5">
                    <p className="text-xs font-bold text-slate-800 font-mono">{revealedPasswords[item.id + "_cvv"] ? item.cardCvv : "•••"}</p>
                    <div className="flex items-center space-x-2.5 ml-2">
                      <button type="button" onClick={() => onToggleReveal(item.id + "_cvv")} className="text-slate-400 hover:text-blue-600 transition-colors cursor-pointer" title={revealedPasswords[item.id + "_cvv"] ? t("隐藏") : t("显示")}>{revealedPasswords[item.id + "_cvv"] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}</button>
                      {item.cardCvv && (
                        <button type="button" onClick={() => onCopy(item.cardCvv || "", t("辅助说明码"))} className="text-slate-400 hover:text-blue-600 transition-colors cursor-pointer" title={t("复制")}><Copy className="w-3.5 h-3.5" /></button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {item.type === "identity" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                <PlainField label={t("常用登记所有人/姓名")} value={item.identityName || ""} />
                <Field label={t("关联绑定/申诉邮箱")} value={item.identityEmail || ""} onCopy={() => onCopy(item.identityEmail || "", t("邮箱"))} />
                <Field label={t("注册密保手机号")} value={item.identityPhone || ""} onCopy={() => onCopy(item.identityPhone || "", t("手机"))} />
                <Field label={t("常用于配送 / 绑定地址")} value={item.identityAddress || ""} onCopy={() => onCopy(item.identityAddress || "", t("地址"))} />
              </div>
            )}

            {item.passwordHistory && item.passwordHistory.length > 0 && (
              <PasswordHistoryPanel
                key={item.id}
                history={item.passwordHistory}
                onCopy={onCopy}
                onRestore={onRestoreHistory}
              />
            )}

            {item.notes && (
              <div className="bg-slate-50 border border-slate-200/60 p-4 rounded-lg relative group">
                <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-2">{t("安全备忘明细及备用字段")}</p>
                <div className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed select-all font-mono">{item.notes}</div>
                <button onClick={() => onCopy(item.notes || "", t("安全备忘"))} className="absolute right-3 top-3 opacity-0 group-hover:opacity-100 text-slate-400 hover:text-blue-600 transition-all"><Copy className="w-3.5 h-3.5" /></button>
              </div>
            )}

            {item.otpSecret && <TotpSection key={item.otpSecret} secret={item.otpSecret} onCopy={onCopy} />}

            {item.customFields && Object.keys(item.customFields).length > 0 && (
              <div>
                <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-2">{t("自定义字段")}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                  {Object.entries(item.customFields).map(([key, value]) => (
                    <Field key={key} label={key} value={value || ""} onCopy={() => onCopy(value || "", key)} />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Security Warnings */}
          {(item.strength === "weak" || (item.password && ((passMap[item.password] && passMap[item.password] > 1) || KNOWN_COMPROMISED.has(item.password.toLowerCase())))) && (
            <div className={`border rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-all ${item.ignoreSecurityWarning ? "bg-slate-100/70 border-slate-200/80" : "bg-amber-50 border-amber-200/70"}`}>
              <div className="flex items-start space-x-3 text-left">
                <div className={`p-2 rounded-full shrink-0 mt-0.5 md:mt-0 ${item.ignoreSecurityWarning ? "bg-slate-200 text-slate-500" : "bg-amber-100 text-amber-700 animate-pulse"}`}>
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800">{item.ignoreSecurityWarning ? t("已忽略的安全风险") : t("检测到凭证安全隐患")}</h4>
                  <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                    {item.ignoreSecurityWarning ? (
                      <span>{t("🔇 已手动将该条目的风险设为忽略，全库评分已恢复。")}</span>
                    ) : (
                      <span>
                        {[
                          item.strength === "weak" ? t("当前密码字符复杂度较低，极易遭受穷举破译。") : "",
                          passMap[item.password || ""] && passMap[item.password || ""] > 1 ? tf.reuseWarn(passMap[item.password || ""]) : "",
                          KNOWN_COMPROMISED.has((item.password || "").toLowerCase()) ? t("当前密码极易猜测且在公开泄漏凭证中极度高危。") : "",
                        ].filter(Boolean).join(" ")}
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => onToggleIgnoreWarning(item.id)}
                className={`text-[10px] font-bold px-3 py-1.5 rounded-lg border transition-all shrink-0 cursor-pointer ${item.ignoreSecurityWarning ? "bg-white border-slate-300 text-slate-700 hover:bg-slate-50 shadow-sm" : "bg-amber-100 border-amber-300/80 text-amber-800 hover:bg-amber-200 shadow-sm"}`}>
                {item.ignoreSecurityWarning ? t("恢复风险监控") : t("忽略此项警告")}
              </button>
            </div>
          )}

          {/* Password strength assessment */}
          {item.password && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex items-center space-x-3">
                <div className={`p-2 rounded-full ${item.strength === "strong" ? "bg-emerald-100 text-emerald-700" : item.strength === "medium" ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700"}`}>
                  {item.strength === "strong" ? <ShieldCheck className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800">{t("本地密码强度诊断度量")}</h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {item.strength === "strong" && t("密码强度很高。")}
                    {item.strength === "medium" && t("基本符合安全合规，但建议加入特殊符号强化。")}
                    {item.strength === "weak" && (
                      passMap[item.password || ""] > 1
                        ? t("警告：密码强度极低，且检测到重复关联，极易遭受撞库。")
                        : t("警告：密码强度极低，建议尽快更换为更复杂的随机密码。")
                    )}
                  </p>
                </div>
              </div>
              <span className={`text-[10px] font-bold px-3 py-1 rounded-full shrink-0 uppercase tracking-wider ${item.strength === "strong" ? "bg-emerald-100 text-emerald-800" : item.strength === "medium" ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800"}`}>
                {item.strength === "strong" ? t("高安全级") : item.strength === "medium" ? t("中等合规") : t("高危建议重设")}
              </span>
            </div>
          )}
        </div>

        {/* Footer: encryption badge + LWW clock */}
        <div className="space-y-4 pt-5 border-t border-slate-100">
          <div className="p-3 bg-slate-100/50 rounded-lg border border-slate-200/80 flex items-center shadow-sm">
            <div className="p-2 bg-blue-100 text-blue-600 rounded-full mr-3.5 shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path>
              </svg>
            </div>
            <div>
              <div className="text-xs font-bold text-slate-800">{t("本地加密保护")}</div>
              <div className="text-[10px] text-slate-500">{t("数据使用 AES-256-GCM 加密，密钥仅保存在本机内存中。")}</div>
            </div>
          </div>
          <div className="flex justify-between items-center text-[10px] text-slate-400 font-mono select-none">
            <span className="flex items-center space-x-1"><Clock className="w-3 h-3" /><span>{tf.lastModified(item.updatedAt)}</span></span>
            <span>{tf.lwwClock(item.id)}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
);

// ---- 子组件 ----

/** TOTP 两步验证码区域
 *  IPC 仅在周期边界（每 30s）调用一次生成新码；每秒本地倒计时（避免 86k 次/天的无效 IPC）
 *  父组件通过 key={secret} 强制重挂载，切换凭证时不会残留上一条目的验证码 */
const TOTP_PERIOD = 30;

/** 当前周期剩余秒数（本地时钟计算，永不漂移） */
function calcRemaining(): number {
  return TOTP_PERIOD - (Math.floor(Date.now() / 1000) % TOTP_PERIOD);
}

const TotpSection: React.FC<{ secret: string; onCopy: (text: string, label: string) => void }> = ({ secret, onCopy }) => {
  const [code, setCode] = useState("");
  const [remaining, setRemaining] = useState(calcRemaining);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let lastPeriod = -1;

    const tick = async () => {
      const period = Math.floor(Date.now() / (TOTP_PERIOD * 1000));
      if (period !== lastPeriod) {
        // 新周期：向 Rust 请求新验证码
        lastPeriod = period;
        try {
          const r = await generateTotp(secret);
          if (!cancelled) {
            setCode(r.code);
            setRemaining(calcRemaining());
            setError("");
          }
        } catch (e) {
          if (!cancelled) setError(localizeError(e));
        }
      } else {
        setRemaining(calcRemaining()); // 本地倒计时，不触碰 IPC
      }
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => { cancelled = true; clearInterval(id); };
  }, [secret]);

  if (error) {
    return (
      <div className="bg-rose-50 border border-rose-200/70 p-4 rounded-lg">
        <p className="text-[10px] font-bold text-rose-600 uppercase tracking-wider">{t("两步验证码")}</p>
        <p className="text-xs text-rose-500 mt-1.5">{error}</p>
      </div>
    );
  }

  const progress = ((TOTP_PERIOD - remaining) / TOTP_PERIOD) * 100;
  const isExpiringSoon = remaining <= 5;
  const formattedCode = code
    ? (/^\d{6}$/.test(code) ? `${code.slice(0, 3)} ${code.slice(3)}` : code)
    : "······";

  return (
    <div className={`p-4 rounded-lg relative group border transition-colors ${isExpiringSoon ? "bg-rose-50/60 border-rose-200/80" : "bg-indigo-50/60 border-indigo-200/70"}`}>
      <div className="flex items-center justify-between mb-2">
        <p className={`text-[10px] font-bold uppercase tracking-wider flex items-center space-x-1.5 ${isExpiringSoon ? "text-rose-600" : "text-indigo-600"}`}>
          <KeyRound className="w-3 h-3" />
          <span>{t("两步验证码 (TOTP)")}</span>
        </p>
        {code && (
          <button type="button" onClick={() => onCopy(code, t("验证码"))}
            className={`opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all cursor-pointer flex items-center space-x-1 text-[10px] font-bold ${isExpiringSoon ? "text-rose-600 hover:text-rose-700" : "text-indigo-500 hover:text-indigo-700"}`}>
            <Copy className="w-3 h-3" />
            <span>{t("复制")}</span>
          </button>
        )}
      </div>
      <div className="flex items-end justify-between">
        <span className={`text-3xl font-bold font-mono tracking-[0.15em] tabular-nums ${isExpiringSoon ? "text-rose-700" : "text-indigo-800"}`}>{formattedCode}</span>
        <span className={`text-[10px] font-mono mb-1 font-semibold ${isExpiringSoon ? "text-rose-600" : "text-indigo-500"}`}>{remaining}s</span>
      </div>
      <div className={`mt-2 h-1 rounded-full overflow-hidden ${isExpiringSoon ? "bg-rose-100" : "bg-indigo-100"}`}>
        <div className={`h-full rounded-full transition-all duration-500 ease-linear ${isExpiringSoon ? "bg-rose-500" : "bg-indigo-500"}`} style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
};

const Field: React.FC<{ label: string; value: string; onCopy: () => void }> = ({ label, value, onCopy }) => (
  <div className="border-b border-slate-100 pb-2.5 relative group">
    <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">{label}</p>
    <div className="flex items-center justify-between mt-1.5">
      <p className="text-xs font-semibold text-slate-800 select-all font-mono">{value}</p>
      {value && (
        <button type="button" onClick={onCopy} className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-slate-400 hover:text-blue-600 transition-all ml-2 cursor-pointer" title={t("复制")}><Copy className="w-3.5 h-3.5" /></button>
      )}
    </div>
  </div>
);

const PlainField: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="border-b border-slate-100 pb-2.5">
    <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">{label}</p>
    <p className="text-xs font-semibold text-slate-800 font-mono mt-1.5">{value}</p>
  </div>
);

/** 密码历史面板（详情页）
 *  显示最近被替换的密码；可显示/复制/恢复其中任一历史值（恢复时当前密码自动入历史） */
const PasswordHistoryPanel: React.FC<{
  history: Array<{ password: string; changedAt: string }>;
  onCopy: (text: string, label: string) => void;
  onRestore: (index: number) => void;
}> = ({ history, onCopy, onRestore }) => {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<Record<string, boolean>>({});
  return (
    <div className="border-b border-slate-100 pb-2.5">
      <button type="button" onClick={() => setOpen(!open)}
        className="flex items-center space-x-1.5 text-[10px] font-bold text-slate-400 hover:text-indigo-600 tracking-wider uppercase transition-colors cursor-pointer">
        <Clock className="w-3 h-3" />
        <span>{t("历史密码")} ({history.length})</span>
        <ChevronDown className={`w-3 h-3 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-2 space-y-1.5">
          {history.map((h, i) => {
            const rowKey = `${h.changedAt}|${h.password}|${i}`;
            const isShown = !!shown[rowKey];
            return (
              <div key={rowKey} className="flex items-center justify-between bg-slate-50 border border-slate-200/70 rounded-lg px-2.5 py-1.5">
                <span className="text-[10px] text-slate-400 font-mono shrink-0 mr-3">
                  {h.changedAt.slice(0, 16).replace("T", " ")}
                </span>
                <span className="flex-1 text-[11px] font-mono text-slate-700 truncate">
                  {isShown ? h.password : "••••••••"}
                </span>
                <div className="flex items-center space-x-1.5 shrink-0 ml-2">
                  <button type="button" onClick={() => setShown(prev => ({ ...prev, [rowKey]: !prev[rowKey] }))}
                    className="text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                    title={isShown ? t("隐藏密码") : t("显示密码")}>
                    {isShown ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  </button>
                  <button type="button" onClick={() => onCopy(h.password, t("历史密码"))}
                    className="text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                    title={t("复制")}>
                    <Copy className="w-3 h-3" />
                  </button>
                  <button type="button" onClick={() => { setShown({}); onRestore(i); }}
                    className="text-[9px] font-bold text-indigo-600 hover:text-indigo-800 border border-indigo-200 rounded px-1.5 py-0.5 transition-colors cursor-pointer"
                    title={t("恢复此密码")}>
                    {t("恢复")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
