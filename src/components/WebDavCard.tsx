// WebDavCard.tsx — WebDAV 云端同步区块（v1.8.1 设置中心方案 A）
// 作为「同步与备份」分组卡内的无外框区块渲染：状态胶囊 + 自动同步 + 预设 + 图文指引 + 表单 + 操作栏。
import { useMemo, useState } from "react";
import { ChevronDown, Cloud, Eye, EyeOff, RefreshCw } from "lucide-react";
import { isZh, t } from "../i18n";
import { normalizeWebdavUrl } from "../utils/webdavUrl";
import type { WebDavSyncState } from "../hooks/useWebDavSync";

interface WebDavCardProps {
  webdav: WebDavSyncState;
}

/** 常用服务参考格式（切换仅更新 placeholder 与提示，不产生高度跳动） */
const SERVICE_TABS = [
  {
    id: "generic",
    labelKey: "通用 WebDAV",
    placeholderZh: "https://dav.example.com/dav/文件夹/",
    placeholderEn: "https://dav.example.com/dav/folder/",
    hintKey: "填写云盘目录地址即可，会自动保存加密同步文件。",
  },
  {
    id: "nextcloud",
    labelKey: "Nextcloud",
    placeholderZh: "https://cloud.example.com/remote.php/dav/files/用户名/",
    placeholderEn: "https://cloud.example.com/remote.php/dav/files/username/",
    hintKey: "地址需包含 /remote.php/dav/files/用户名/",
  },
  {
    id: "nas",
    labelKey: "NAS",
    placeholderZh: "https://nas.local:5006/文件夹/",
    placeholderEn: "https://nas.local:5006/folder/",
    hintKey: "群晖等 NAS 的端口与路径以后台显示为准",
  },
  {
    id: "nutstore",
    labelKey: "坚果云",
    placeholderZh: "https://dav.jianguoyun.com/dav/文件夹/",
    placeholderEn: "https://dav.jianguoyun.com/dav/folder/",
    hintKey: "需在账户信息中生成应用密码",
  },
] as const;

/** 通用图文指引：全程加密同步 + 字段填写位置示意 */
function SetupGuideSvg() {
  return (
    <svg viewBox="0 0 420 144" className="w-full h-auto" role="img" aria-label={t("WebDAV 配置示意图")}>
      <rect x="2" y="2" width="416" height="54" rx="10" fill="#eef2ff" stroke="#c7d2fe" strokeWidth="1" />
      <text x="14" y="16" fill="#4f46e5" fontSize="11" fontWeight="700">{t("全程加密同步")}</text>
      <rect x="14" y="24" width="102" height="24" rx="6" fill="#ffffff" stroke="#c7d2fe" strokeWidth="1" />
      <text x="65" y="40" textAnchor="middle" fill="#334155" fontSize="10" fontWeight="600">{t("本机加密")}</text>
      <path d="M120 36 H134" stroke="#818cf8" strokeWidth="1.5" />
      <rect x="138" y="24" width="144" height="24" rx="6" fill="#ffffff" stroke="#c7d2fe" strokeWidth="1" />
      <text x="210" y="40" textAnchor="middle" fill="#334155" fontSize="10" fontWeight="600">{t("上传加密文件")}</text>
      <path d="M286 36 H300" stroke="#818cf8" strokeWidth="1.5" />
      <rect x="304" y="24" width="102" height="24" rx="6" fill="#ffffff" stroke="#c7d2fe" strokeWidth="1" />
      <text x="355" y="40" textAnchor="middle" fill="#334155" fontSize="10" fontWeight="600">{t("网盘 / NAS")}</text>

      <rect x="2" y="64" width="416" height="78" rx="10" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="1" />
      <text x="14" y="79" fill="#64748b" fontSize="11" fontWeight="700">{t("填写位置参考")}</text>
      <rect x="14" y="88" width="392" height="20" rx="5" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1" />
      <text x="22" y="102" fill="#4f46e5" fontSize="10.5" fontWeight="700">①</text>
      <text x="36" y="102" fill="#475569" fontSize="10.5">{t("https://.../文件夹/ （服务器地址）")}</text>
      <rect x="14" y="114" width="190" height="20" rx="5" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1" />
      <text x="22" y="128" fill="#4f46e5" fontSize="10.5" fontWeight="700">②</text>
      <text x="36" y="128" fill="#475569" fontSize="10.5">{t("账号 / 邮箱")}</text>
      <rect x="214" y="114" width="192" height="20" rx="5" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1" />
      <text x="222" y="128" fill="#4f46e5" fontSize="10.5" fontWeight="700">③</text>
      <text x="236" y="128" fill="#475569" fontSize="10.5">{t("应用专用密码 / 授权码")}</text>
    </svg>
  );
}

const INPUT_CLASS =
  "w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-lg px-3 py-1.5 text-xs text-slate-800 outline-none transition";
const OUTLINE_BTN =
  "px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed";

export default function WebDavCard({ webdav }: WebDavCardProps) {
  const {
    loading, hasSavedPassword, configured, form, setForm,
    autoSync, toggleAutoSync, lastSyncedAt, busy,
    handleTest, handleSave, handleSync, handleDisconnect,
  } = webdav;

  const [guideOpen, setGuideOpen] = useState(false);
  const [serviceTab, setServiceTab] = useState<(typeof SERVICE_TABS)[number]["id"]>("generic");
  // 仅「立即同步」自身的进行中状态：避免测试/保存时同步按钮文字与宽度抖动
  const [syncing, setSyncing] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const tab = SERVICE_TABS.find((s) => s.id === serviceTab) ?? SERVICE_TABS[0];

  const lastSyncLabel = useMemo(() => {
    if (!lastSyncedAt) return "";
    try {
      return new Date(lastSyncedAt).toLocaleString();
    } catch {
      return lastSyncedAt;
    }
  }, [lastSyncedAt]);

  const normalizedPreview = normalizeWebdavUrl(form.url);
  const urlFilled = form.url.trim().length > 0;

  return (
    <div className="p-5 space-y-4">
      {/* 头部：标题 + 状态胶囊 + 自动同步 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Cloud className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-xs font-bold text-slate-900">{t("WebDAV 云端同步")}</p>
              {configured ? (
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[10px] font-medium">
                  {t("已连接")}
                </span>
              ) : (
                <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-medium">
                  {t("未配置")}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">{t("在多台设备间加密同步密码，支持手机与电脑双向同步，兼容主流网盘或私有 NAS。")}</p>
          </div>
        </div>
        <div
          className="flex items-center gap-2 bg-slate-50 border border-slate-200/70 rounded-lg px-2.5 py-1"
          title={t("启动或修改凭证后自动与云端保持一致")}
        >
          <span className="text-[11px] font-medium text-slate-600">{t("自动同步")}</span>
          <button
            type="button"
            role="switch"
            aria-checked={autoSync}
            onClick={toggleAutoSync}
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${autoSync ? "bg-indigo-600" : "bg-slate-300"}`}
            title={autoSync ? t("点击关闭自动同步") : t("点击开启自动同步")}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${autoSync ? "translate-x-4" : "translate-x-0.5"}`}
            />
          </button>
        </div>
      </div>

      {/* 常用服务参考格式 + 图文指引开关 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100/90 p-0.5 rounded-lg">
          {SERVICE_TABS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setServiceTab(s.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                serviceTab === s.id
                  ? "bg-white text-indigo-600 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t(s.labelKey)}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setGuideOpen((v) => !v)}
          className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
        >
          <span>{guideOpen ? t("收起图文指引") : t("不知道怎么填？查看通用图文指引")}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${guideOpen ? "rotate-180" : ""}`} />
        </button>
      </div>

      {/* 图文指引（默认收起） */}
      {guideOpen && (
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-6 bg-white border border-slate-200/70 rounded-xl p-2.5">
            <SetupGuideSvg />
          </div>
          <ol className="md:col-span-6 space-y-2 text-xs text-slate-600 leading-relaxed">
            <li className="flex gap-2">
              <span className="font-bold text-indigo-600">1.</span>
              <span>{t("在网盘或 NAS 后台开启 WebDAV 并复制 https:// 地址（只需填文件夹地址，会自动保存加密同步文件）。")}</span>
            </li>
            <li className="flex gap-2">
              <span className="font-bold text-indigo-600">2.</span>
              <span>{t("在网盘「安全设置 / 第三方应用」生成应用专用密码或授权码（多数网盘禁止直接用登录密码连接）。")}</span>
            </li>
            <li className="flex gap-2">
              <span className="font-bold text-indigo-600">3.</span>
              <span>{t("多端填写相同地址并使用相同主密码，即可双向同步。")}</span>
            </li>
          </ol>
        </div>
      )}

      {/* 表单 */}
      <div className="space-y-3">
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">{t("服务器地址")}</label>
          <input
            type="text"
            value={form.url}
            onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
            placeholder={isZh ? tab.placeholderZh : tab.placeholderEn}
            className={INPUT_CLASS}
            spellCheck={false}
          />
          {/* 单行动态提示：地址非空显示实际同步文件，否则显示当前预设提示 */}
          <p className="mt-1 text-[11px] text-slate-400 truncate" title={urlFilled ? normalizedPreview : t(tab.hintKey)}>
            {urlFilled ? (
              <>
                {t("实际同步文件：")}
                <span className="font-mono text-slate-600">{normalizedPreview}</span>
              </>
            ) : (
              t(tab.hintKey)
            )}
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">{t("用户名")}</label>
            <input
              type="text"
              value={form.username}
              onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
              placeholder={t("用户名")}
              className={INPUT_CLASS}
              spellCheck={false}
              autoComplete="off"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">{t("应用专用密码")}</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                placeholder={hasSavedPassword ? t("留空则沿用已保存的密码") : t("应用专用密码")}
                className={`${INPUT_CLASS} pr-9`}
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                title={showPassword ? t("隐藏密码") : t("显示密码")}
              >
                {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 操作按钮栏 */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              setSyncing(true);
              try {
                await handleSync();
              } finally {
                setSyncing(false);
              }
            }}
            disabled={busy || loading || !configured}
            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:cursor-not-allowed"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{t("立即同步")}</span>
          </button>
          <button type="button" onClick={handleSave} disabled={busy || loading} className={OUTLINE_BTN}>
            {t("保存配置")}
          </button>
          <button type="button" onClick={handleTest} disabled={busy || loading} className={OUTLINE_BTN}>
            {t("测试连接")}
          </button>
          {/* 操作进行中状态（同步 / 保存 / 测试连接）：出现在按钮行末尾，不影响卡片高度 */}
          {(syncing || busy) && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>{t("正在同步...")}</span>
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {configured ? (
            <>
              {lastSyncLabel && (
                <span className="text-xs text-slate-400 font-mono hidden sm:inline">
                  {t("上次同步: ")}{lastSyncLabel}
                </span>
              )}
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={busy}
                className="px-2 py-1 rounded-lg text-xs font-semibold text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {t("断开同步")}
              </button>
            </>
          ) : (
            <span className="text-xs text-slate-400">{t("填写并保存配置后即可开启同步")}</span>
          )}
        </div>
      </div>

    </div>
  );
}
