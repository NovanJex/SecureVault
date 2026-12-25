// AboutModal.tsx — 关于弹窗（v1.8.1 定稿）
// 品牌头卡 + 4 项入口 + 4 个结构化二级子页面 + 底部开源仓库胶囊按钮。
import { useEffect, useRef, useState } from "react";
import type { FC, ReactNode } from "react";
import {
  FileText, Lock, Code, MessageCircle, AlertTriangle, ChevronRight,
  X, Copy, Check, Globe,
} from "lucide-react";
import {
  platformWriteClipboard as writeText,
  platformOpenUrl as openUrl,
} from "../utils/platformBridge";
import { t } from "../i18n";

type AboutView = "main" | "privacy" | "security" | "license" | "contact";

interface AboutModalProps {
  open: boolean;
  onClose: () => void;
  version: string;
}

const FEEDBACK_EMAIL = "NovanJex@gmail.com";
const WEBSITE_URL = "https://novanjex.github.io/SecureVault/";
const GITHUB_URL = "https://github.com/NovanJex/SecureVault";
const ISSUES_URL = "https://github.com/NovanJex/SecureVault/issues";

/** 桌面端原生图标（蓝盾 + 锁） */
function DesktopIcon() {
  return (
    <svg className="w-9 h-9" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M32 6L54 14.5V30.5C54 44.5 44.6 54.4 32 58.5C19.4 54.4 10 44.5 10 30.5V14.5L32 6Z" stroke="#0C8FD6" strokeWidth="5.2" strokeLinejoin="round" fill="none" />
      <path d="M25.5 29V24.5C25.5 20.9 28.4 18 32 18C35.6 18 38.5 20.9 38.5 24.5V29" stroke="#0C8FD6" strokeWidth="4.4" strokeLinecap="round" />
      <rect x="20.5" y="28.5" width="23" height="17" rx="3.5" fill="#0C8FD6" />
      <rect x="26" y="34" width="12" height="6" rx="1.2" fill="#FFFFFF" />
    </svg>
  );
}

/** 要点卡 */
const InfoCard: FC<{ title: string; desc: string }> = ({ title, desc }) => {
  return (
    <div className="bg-slate-50/80 border border-slate-200/60 rounded-xl p-3">
      <p className="text-xs font-semibold text-slate-800">{title}</p>
      <p className="text-xs text-slate-500 mt-1 leading-relaxed">{desc}</p>
    </div>
  );
};

export default function AboutModal({ open, onClose, version }: AboutModalProps) {
  const [view, setView] = useState<AboutView>("main");
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (open) {
      setView("main");
      setCopied(false);
    }
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, [open]);

  // Escape：子视图先回退到主视图，主视图再关闭弹窗
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (view !== "main") {
        setView("main");
      } else {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, view, onClose]);

  if (!open) return null;

  const copyEmail = async () => {
    try {
      await writeText(FEEDBACK_EMAIL);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      /* 剪贴板不可用时静默 */
    }
  };

  const openExternal = async (url: string) => {
    try {
      await openUrl(url);
    } catch {
      /* 非 Tauri 环境忽略 */
    }
  };

  const entries: Array<{
    id: Exclude<AboutView, "main">;
    icon: ReactNode;
    tint: string;
    title: string;
    desc: string;
  }> = [
    { id: "privacy", icon: <FileText className="w-4 h-4" />, tint: "bg-indigo-50 text-indigo-600", title: t("隐私政策"), desc: t("无需注册登录，不收集个人数据") },
    { id: "security", icon: <Lock className="w-4 h-4" />, tint: "bg-emerald-50 text-emerald-600", title: t("安全说明"), desc: t("本机加密保存与主密码保护须知") },
    { id: "license", icon: <Code className="w-4 h-4" />, tint: "bg-amber-50 text-amber-600", title: t("开源许可"), desc: t("开源协议与第三方项目致谢") },
    { id: "contact", icon: <MessageCircle className="w-4 h-4" />, tint: "bg-sky-50 text-sky-600", title: t("联系我们"), desc: t("反馈邮箱与在线问题提交") },
  ];

  const sectionTitle: Record<Exclude<AboutView, "main">, string> = {
    privacy: t("隐私政策"),
    security: t("安全说明"),
    license: t("开源许可"),
    contact: t("联系我们"),
  };

  const privacyItems = [
    { title: t("无需注册登录"), desc: t("打开即可使用，不设账号系统，不会收集你的手机号、邮箱或任何个人身份信息。") },
    { title: t("数据仅存本机"), desc: t("所有账号、密码、银行卡与安全备注都只加密保存在当前设备中，我们不会上传或备份你的任何内容。") },
    { title: t("联网行为完全透明"), desc: t("软件默认本地运行，仅在开启网盘同步或应用启动检查更新时联网，且不附带任何个人隐私数据。") },
    { title: t("同步网盘由你掌控"), desc: t("多设备同步使用你自己选择的网盘或 NAS，上传到云端的都是加密后的文件，网盘无法查看里面的密码。") },
    { title: t("无广告、无追踪"), desc: t("应用内没有任何广告、推广弹窗或使用记录追踪；如需彻底清除数据，可随时重置或卸载应用。") },
  ];

  const securityItems = [
    { title: t("本机高强度加密"), desc: t("所有账号和密码在写入本机前均经过高强度加密，只有你的主密码才能解开，即使本地文件被拷贝也无法直接查看。") },
    { title: t("自动锁定与剪贴板保护"), desc: t("一段时间未操作时会自动上锁；复制密码后，系统会在短时间内自动清空剪贴板，降低被其他软件读取的风险。") },
    { title: t("多设备同步全程加密"), desc: t("手机与电脑同步前已在本地完成加密，传输和云端保存的均为加密文件，网盘和任何第三方都无法查看内容。") },
    { title: t("本地快照与离线备份"), desc: t("每次保存会自动保留最近 5 份本地快照防止误删，也支持随时导出加密备份文件离线保存。") },
  ];

  const deps = [
    { name: "Tauri", role: t("应用框架") },
    { name: "React", role: t("界面框架") },
    { name: "RustCrypto", role: t("核心加密组件") },
    { name: "keepass-rs", role: t("KeePass 文件互通") },
    { name: "Tailwind CSS", role: t("界面样式系统") },
    { name: "Lucide", role: t("开源图标库") },
  ];

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-[440px] max-h-[85vh] flex flex-col overflow-hidden border border-slate-200/90 font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          {view === "main" ? (
            <div className="text-sm font-bold text-slate-900">{t("关于")}</div>
          ) : (
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => setView("main")}
                className="inline-flex items-center gap-1 -ml-2 px-2 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
              >
                <svg
                  width="7"
                  height="10"
                  viewBox="0 0 7 10"
                  className="shrink-0 block"
                  style={{ transform: "translateY(0.5px)" }}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="5.5 1 1.5 5 5.5 9" />
                </svg>
                <span className="leading-none">{t("返回")}</span>
              </button>
              <span className="w-px h-3.5 bg-slate-200 mx-2 shrink-0" />
              <span className="text-slate-900 text-sm font-bold leading-none">{sectionTitle[view]}</span>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors cursor-pointer"
            title={t("关闭")}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1">
          {view === "main" && (
            <div className="space-y-4">
              {/* 品牌头卡 */}
              <div className="bg-gradient-to-br from-sky-50/70 via-white to-slate-50 border border-slate-200/80 rounded-2xl p-4 flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex items-center justify-center shrink-0 p-1.5">
                  <DesktopIcon />
                </div>
                <div className="min-w-0">
                  <p className="text-base font-bold text-slate-900 leading-tight">{t("锁匣 · SecureVault")}</p>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {t("本地加密密码管理器 · 手机与电脑加密同步")}
                  </p>
                </div>
              </div>

              {/* 4 项入口 */}
              <div className="bg-white border border-slate-200/80 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                {entries.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => setView(e.id)}
                    className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-50/90 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${e.tint}`}>
                        {e.icon}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 group-hover:text-slate-950">{e.title}</p>
                        <p className="text-xs text-slate-400 mt-0.5 truncate">{e.desc}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {view === "privacy" && (
            <div className="space-y-2">
              {privacyItems.map((item) => (
                <InfoCard key={item.title} title={item.title} desc={item.desc} />
              ))}
              <p className="text-[11px] text-slate-400 pt-1.5 text-center">
                {t("如有隐私相关疑问，可通过")}
                <button
                  type="button"
                  onClick={() => setView("contact")}
                  className="text-indigo-600 hover:underline font-medium cursor-pointer"
                >
                  {t("联系我们")}
                </button>
                {t("随时反馈。")}
              </p>
            </div>
          )}

          {view === "security" && (
            <div className="space-y-2">
              {securityItems.map((item) => (
                <InfoCard key={item.title} title={item.title} desc={item.desc} />
              ))}
              <div className="bg-amber-50/90 border border-amber-200/80 rounded-xl p-3 flex items-start gap-2.5 mt-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-amber-900">{t("重要提醒：主密码仅由你掌握，无法找回")}</p>
                  <p className="text-[11px] text-amber-800/90 mt-0.5 leading-relaxed">
                    {t("我们不保存你的主密码。一旦遗失，只能重置保险箱并丢失原有数据，请务必妥善牢记或离线备份。")}
                  </p>
                </div>
              </div>
            </div>
          )}

          {view === "license" && (
            <div className="space-y-3">
              <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-indigo-950">{t("MIT 开源协议")}</p>
                  <span className="px-2 py-0.5 rounded-md bg-white/80 text-indigo-700 border border-indigo-200/70 text-[11px] font-medium">
                    {t("公开透明")}
                  </span>
                </div>
                <p className="text-xs text-indigo-900/75 leading-relaxed">
                  {t("本项目代码完全开源，允许自由查看、使用、修改与分发。你可以随时在开源仓库中核验软件的安全性，也欢迎提交建议与改进。")}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-2 px-0.5">{t("开源致谢")}</p>
                <div className="grid grid-cols-2 gap-2">
                  {deps.map((d) => (
                    <div key={d.name} className="bg-slate-50 border border-slate-200/60 rounded-xl px-3 py-2.5">
                      <p className="text-xs font-semibold text-slate-800">{d.name}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{d.role}</p>
                    </div>
                  ))}
                </div>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed text-center pt-0.5">
                {t("以上开源组件均遵循各自的原始开源许可证，完整文本可在开源仓库中查看。")}
              </p>
            </div>
          )}

          {view === "contact" && (
            <div className="space-y-3">
              <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400">{t("反馈邮箱")}</p>
                  <p className="text-xs font-mono font-semibold text-slate-800 mt-0.5 truncate">{FEEDBACK_EMAIL}</p>
                </div>
                <button
                  type="button"
                  onClick={copyEmail}
                  className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer flex items-center gap-1.5 ${
                    copied
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-white text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                  }`}
                >
                  {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? t("已复制") : t("复制")}</span>
                </button>
              </div>

              <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800">{t("在线问题反馈")}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{t("提交使用建议或异常反馈")}</p>
                </div>
                <button
                  type="button"
                  onClick={() => openExternal(ISSUES_URL)}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-slate-700 hover:text-indigo-600 text-xs font-semibold transition-colors cursor-pointer"
                >
                  {t("去反馈")}
                </button>
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed text-center pt-1">
                {t("安全提醒：反馈时请勿附带主密码、账号密码、卡号或敏感信息截图。")}
              </p>
            </div>
          )}
        </div>

        {/* Footer（仅主视图） */}
        {view === "main" && (
          <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs text-slate-400 font-mono">{t("版本")} v{version || "…"}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openExternal(WEBSITE_URL)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200/90 text-slate-700 hover:text-slate-900 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-indigo-500" />
                <span>{t("官方网站")}</span>
              </button>
              <button
                type="button"
                onClick={() => openExternal(GITHUB_URL)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200/90 text-slate-700 hover:text-slate-900 text-xs font-semibold transition-colors cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 .3a12 12 0 0 0-3.8 23.38c.6.12.83-.26.83-.57L9 21.07c-3.34.72-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.08-.74.09-.73.09-.73 1.2.09 1.83 1.24 1.83 1.24 1.07 1.83 2.8 1.3 3.49 1 .1-.78.42-1.31.76-1.61-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.12-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.66 1.66.24 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.8 5.63-5.48 5.92.43.37.81 1.1.81 2.22l-.01 3.29c0 .31.21.69.82.57A12 12 0 0 0 12 .3z" />
                </svg>
                <span>{t("开源仓库")}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
