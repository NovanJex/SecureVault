import { useEffect, useState } from "react";
import { ShieldAlert, Printer, Download, X } from "lucide-react";
import {
  platformSaveDialog as save,
  platformInvoke as invoke,
} from "../utils/platformBridge";
import { isZh, t } from "../i18n";

interface EmergencyKitModalProps {
  open: boolean;
  onClose: () => void;
  version: string;
  kdf: "argon2id" | "pbkdf2";
  itemCount: number;
  webdavUrl: string;
  showToast: (msg: string, type?: "success" | "error") => void;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildPrintableHtml(opts: {
  version: string;
  kdfLabel: string;
  itemCount: number;
  webdavUrl: string;
  dateStr: string;
}): string {
  const title = isZh ? "SecureVault 离线应急恢复卡" : "SecureVault Emergency Kit";
  const subtitle = isZh
    ? `生成日期：${opts.dateStr} · 版本 v${opts.version} · 共 ${opts.itemCount} 条凭证`
    : `Generated: ${opts.dateStr} · Version v${opts.version} · ${opts.itemCount} items`;
  const webdavText = opts.webdavUrl.trim() || (isZh ? "未配置（仅本地备份）" : "Not configured (local backup only)");

  return `<!doctype html>
<html lang="${isZh ? "zh-CN" : "en"}">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(title)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 32px; }
  .card { max-width: 720px; margin: 0 auto; background: #fff; border: 1.5px solid #cbd5e1; border-radius: 16px; padding: 28px; }
  .head { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 18px; }
  .badge { font-size: 12px; font-weight: 600; color: #047857; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 3px 8px; border-radius: 6px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }
  .box { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; background: #f8fafc; }
  .label { font-size: 12px; color: #64748b; margin: 0 0 4px; }
  .val { font-size: 13px; font-weight: 600; margin: 0; word-break: break-all; }
  .write-box { border: 1.5px solid #94a3b8; border-radius: 10px; padding: 14px; margin-bottom: 16px; }
  .blank { height: 48px; border: 1px dashed #94a3b8; border-radius: 8px; background: #f8fafc; margin: 8px 0 12px; }
  .steps { font-size: 13px; line-height: 1.7; color: #334155; }
  .steps p { margin: 4px 0; }
  @media print { body { background: #fff; padding: 0; } .card { border: 1.5px solid #94a3b8; box-shadow: none; } }
</style>
</head>
<body>
  <div class="card">
    <div class="head">
      <div>
        <h1 style="margin:0;font-size:18px;">${escapeHtml(title)}</h1>
        <p style="margin:4px 0 0;font-size:12px;color:#64748b;">${escapeHtml(subtitle)}</p>
      </div>
      <span class="badge">${escapeHtml(t("零明文导出"))}</span>
    </div>
    <div class="grid">
      <div class="box">
        <p class="label">${escapeHtml(t("加密算法"))}</p>
        <p class="val">${escapeHtml(opts.kdfLabel)}</p>
      </div>
      <div class="box">
        <p class="label">${escapeHtml(t("WebDAV 同步地址（不含密码）"))}</p>
        <p class="val">${escapeHtml(webdavText)}</p>
      </div>
    </div>
    <div class="write-box">
      <p style="margin:0;font-size:13px;font-weight:700;">${escapeHtml(t("主密码（请打印后用笔手写，切勿截图或上传云端）"))}</p>
      <div class="blank"></div>
      <p style="margin:0;font-size:12px;color:#64748b;">${escapeHtml(t("WebDAV 应用专用密码（可选手写）"))}：________________________________________</p>
    </div>
    <div class="steps">
      <p style="font-weight:700;color:#0f172a;">${escapeHtml(t("换机 / 灾备恢复步骤："))}</p>
      <p>1. ${escapeHtml(t("在新设备安装 SecureVault（Windows / macOS / Linux / HarmonyOS PC / 移动端）。"))}</p>
      <p>2. ${escapeHtml(t("填写上方 WebDAV 地址与主密码即可云端拉取，或导入本地加密 .json / .kdbx 备份。"))}</p>
      <p>3. ${escapeHtml(t("使用上方主密码解锁即可恢复全部凭证与 TOTP 两步验证码。"))}</p>
    </div>
  </div>
</body>
</html>`;
}

export default function EmergencyKitModal({
  open,
  onClose,
  version,
  kdf,
  itemCount,
  webdavUrl,
  showToast,
}: EmergencyKitModalProps) {
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const dateStr = new Date().toISOString().slice(0, 10);
  const kdfLabel = kdf === "argon2id" ? "AES-256-GCM + Argon2id (64MB)" : "AES-256-GCM + PBKDF2-SHA256 (100k)";
  const cleanWebdavUrl = webdavUrl.trim();

  const handleSaveHtml = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const filePath = await save({
        filters: [{ name: t("离线应急恢复卡"), extensions: ["html"] }],
        defaultPath: `SecureVault_Emergency_Kit_${dateStr}.html`,
      });
      if (!filePath) return;
      const html = buildPrintableHtml({
        version,
        kdfLabel,
        itemCount,
        webdavUrl: cleanWebdavUrl,
        dateStr,
      });
      await invoke("write_export_file", { path: filePath, content: html });
      showToast(t("应急恢复卡已保存"));
    } catch (e) {
      console.error("保存应急恢复卡失败:", e);
      showToast(t("保存应急恢复卡失败"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4 emergency-kit-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden emergency-kit-dialog">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">{t("SecureVault 离线应急恢复卡")}</h2>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">{t("建议打印后亲笔填写主密码，妥善存放在物理安全处")}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            aria-label={t("关闭")}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Card */}
        <div className="p-5 max-h-[75vh] overflow-y-auto emergency-kit-print-area">
          <div className="rounded-xl p-4 bg-slate-50/80 border border-dashed border-slate-400 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <p className="text-sm font-bold text-slate-900">{t("SecureVault 离线应急恢复卡")}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {isZh
                    ? `生成日期：${dateStr} · 版本 v${version} · 共 ${itemCount} 条凭证`
                    : `Generated: ${dateStr} · Version v${version} · ${itemCount} items`}
                </p>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[11px] font-semibold shrink-0">
                {t("零明文导出")}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-white border border-slate-200/80">
                <p className="text-[11px] text-slate-500">{t("加密算法")}</p>
                <p className="font-semibold text-slate-900 mt-0.5">{kdfLabel}</p>
              </div>
              <div className="p-3 rounded-lg bg-white border border-slate-200/80">
                <p className="text-[11px] text-slate-500">{t("WebDAV 同步地址（不含密码）")}</p>
                <p className="font-mono font-semibold text-slate-900 mt-0.5 break-all" title={cleanWebdavUrl}>
                  {cleanWebdavUrl || t("未配置（仅本地备份）")}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-white border border-slate-300">
              <p className="text-xs font-bold text-slate-900 mb-2">
                {t("主密码（请打印后用笔手写，切勿截图或上传云端）")}
              </p>
              <div className="h-11 rounded-md border border-dashed border-slate-400 bg-slate-50/70" />
              <p className="text-[11px] text-slate-500 mt-2.5">
                {t("WebDAV 应用专用密码（可选手写）")}：____________________________
              </p>
            </div>

            <div className="text-xs text-slate-700 space-y-1 leading-relaxed">
              <p className="font-bold text-slate-900">{t("换机 / 灾备恢复步骤：")}</p>
              <p>1. {t("在新设备安装 SecureVault（Windows / macOS / Linux / HarmonyOS PC / 移动端）。")}</p>
              <p>2. {t("填写上方 WebDAV 地址与主密码即可云端拉取，或导入本地加密 .json / .kdbx 备份。")}</p>
              <p>3. {t("使用上方主密码解锁即可恢复全部凭证与 TOTP 两步验证码。")}</p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3 no-print">
          <span className="text-[11px] text-slate-500">{t("所有数据仅在本机生成，不联网")}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveHtml}
              disabled={saving}
              className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t("保存离线 HTML")}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t("打印 / 存为 PDF")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
