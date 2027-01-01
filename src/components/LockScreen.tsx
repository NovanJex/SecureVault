// LockScreen — 保险箱锁定界面（创建主密码 / 解锁）


import React from "react";
import { Lock, LockKeyhole, KeyRound, Unlock, ShieldAlert, RefreshCw, Eye, EyeOff } from "lucide-react";
import { motion, useAnimationControls } from "motion/react";
import { t } from "../i18n";
import { calculateStrength } from "../hooks/useSecurityAudit";

export interface LockScreenProps {
  isFirstTime: boolean;
  isDeriving: boolean;
  derivationProgress: string;
  unlockError: string;
  enteredPassword: string;
  setEnteredPassword: (v: string) => void;
  selectedKdf: "argon2id" | "pbkdf2";
  setSelectedKdf: (v: "argon2id" | "pbkdf2") => void;
  showForceResetConfirm: boolean;
  setShowForceResetConfirm: (v: boolean) => void;
  onCreateMasterPassword: (e: React.FormEvent) => void;
  onUnlockVault: (e: React.FormEvent) => void;
  onForceReset: () => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({
  isFirstTime,
  isDeriving,
  derivationProgress,
  unlockError,
  enteredPassword,
  setEnteredPassword,
  selectedKdf,
  setSelectedKdf,
  showForceResetConfirm,
  setShowForceResetConfirm,
  onCreateMasterPassword,
  onUnlockVault,
  onForceReset,
}) => {
  const [showRegisterPassword, setShowRegisterPassword] = React.useState(false);
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [confirmError, setConfirmError] = React.useState("");
  const [showUnlockPassword, setShowUnlockPassword] = React.useState(false);
  const [capsLockOn, setCapsLockOn] = React.useState(false);
  const shakeControls = useAnimationControls();
  const lastUnlockErrorRef = React.useRef("");

  // 首次创建：实时密码强度（3 格强度条）
  const pwLength = enteredPassword.length;
  const pwStrength = calculateStrength(enteredPassword);
  const pwTooShort = pwLength > 0 && pwLength < 8;
  const strengthHint =
    pwLength === 0 ? t("至少 8 位字符")
    : pwTooShort ? t("至少需要 8 位")
    : pwStrength === "strong" ? t("非常安全")
    : pwStrength === "medium" ? t("强度良好")
    : t("强度较弱");
  const seg1 =
    pwLength === 0 ? "bg-slate-200"
    : pwTooShort ? "bg-rose-500"
    : pwStrength === "weak" ? "bg-amber-500"
    : pwStrength === "medium" ? "bg-blue-500"
    : "bg-emerald-500";
  const seg2 =
    pwLength >= 8 && (pwStrength === "medium" || pwStrength === "strong")
      ? (pwStrength === "strong" ? "bg-emerald-500" : "bg-blue-500")
      : "bg-slate-200";
  const seg3 = pwLength >= 8 && pwStrength === "strong" ? "bg-emerald-500" : "bg-slate-200";

  const runShake = React.useCallback(() => {
    void shakeControls.start({ x: [0, -6, 6, -4, 4, 0], transition: { duration: 0.32 } });
  }, [shakeControls]);

  // 解锁失败时轻量水平抖动；错误文案清空后再次输错可重复触发
  React.useEffect(() => {
    if (unlockError) {
      if (unlockError !== lastUnlockErrorRef.current) {
        lastUnlockErrorRef.current = unlockError;
        runShake();
      }
    } else {
      lastUnlockErrorRef.current = "";
    }
  }, [unlockError, runShake]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (enteredPassword && enteredPassword !== confirmPassword) {
      setConfirmError(t("两次输入的主密码不一致"));
      runShake();
      return;
    }
    setConfirmError("");
    onCreateMasterPassword(e);
  };

  const handleUnlockSubmit = (e: React.FormEvent) => {
    // 空密码提交不会改变错误文案，本地补一次抖动反馈
    if (!enteredPassword.trim()) runShake();
    onUnlockVault(e);
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6 bg-slate-50 relative overflow-hidden transition-colors duration-1000">
      {/* Ambient Glow Orbs */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
        {isFirstTime ? (
          <>
            <div className="absolute w-[360px] h-[360px] rounded-full bg-indigo-200/40 filter blur-[90px] -top-12 -left-12 animate-float-1 transition-all duration-1000" />
            <div className="absolute w-[360px] h-[360px] rounded-full bg-emerald-100/50 filter blur-[100px] -bottom-20 -right-12 animate-float-2 transition-all duration-1000" />
            <div className="absolute w-[280px] h-[280px] rounded-full bg-purple-100/30 filter blur-[80px] top-1/2 left-1/3 -translate-y-1/2 -translate-x-1/2 animate-pulse transition-all duration-1000" />
          </>
        ) : (
          <>
            <div className="absolute w-[360px] h-[360px] rounded-full bg-blue-200/40 filter blur-[90px] -top-12 -left-12 animate-float-1 transition-all duration-1000" />
            <div className="absolute w-[360px] h-[360px] rounded-full bg-violet-100/40 filter blur-[100px] -bottom-20 -right-12 animate-float-2 transition-all duration-1000" />
            <div className="absolute w-[280px] h-[280px] rounded-full bg-sky-100/30 filter blur-[80px] top-1/2 left-1/3 -translate-y-1/2 -translate-x-1/2 animate-pulse transition-all duration-1000" />
          </>
        )}
      </div>

      {/* Matrix grid background */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f0_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f0_1px,transparent_1px)] bg-[size:2rem_2rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] opacity-50 z-0 pointer-events-none" />

      {/* Glowing Tech Intersection Nodes */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0 opacity-80">
        <div className="absolute w-2 h-2 rounded-full bg-indigo-500/80 shadow-[0_0_8px_#6366f1] animate-node-blink" style={{ left: '20%', top: '30%', '--blink-duration': '3.2s' } as React.CSSProperties} />
        <div className="absolute w-2 h-2 rounded-full bg-emerald-500/80 shadow-[0_0_8px_#10b981] animate-node-blink" style={{ right: '25%', top: '20%', '--blink-duration': '4.5s' } as React.CSSProperties} />
        <div className="absolute w-1.5 h-1.5 rounded-full bg-purple-500/60 shadow-[0_0_6px_#a855f7] animate-node-blink" style={{ left: '15%', bottom: '25%', '--blink-duration': '5s' } as React.CSSProperties} />
        <div className="absolute w-2 h-2 rounded-full bg-blue-500/70 shadow-[0_0_8px_#3b82f6] animate-node-blink" style={{ right: '15%', bottom: '35%', '--blink-duration': '3.8s' } as React.CSSProperties} />
        <div className="absolute w-1.5 h-1.5 rounded-full bg-indigo-400/60 shadow-[0_0_6px_#818cf8] animate-node-blink" style={{ left: '40%', top: '15%', '--blink-duration': '6s' } as React.CSSProperties} />
        <div className="absolute w-2 h-2 rounded-full bg-teal-400/70 shadow-[0_0_8px_#2dd4bf] animate-node-blink" style={{ right: '45%', bottom: '15%', '--blink-duration': '4.2s' } as React.CSSProperties} />
      </div>

      {/* Security Scanning Beam */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <div className="w-[150%] h-[3px] bg-gradient-to-r from-transparent via-indigo-500/20 to-transparent -left-[25%] absolute transform rotate-12 animate-tech-scan" />
      </div>

      <div className="bg-white/95 backdrop-blur-md max-w-md w-full rounded-2xl border border-slate-200/80 shadow-2xl shadow-slate-200/50 z-10 relative flex flex-col overflow-hidden">
        {/* 顶部动感流光线条 */}
        <div className="h-[4.5px] w-full shrink-0 overflow-hidden relative">
          <div className={`w-full h-full ${isFirstTime ? "animated-gradient-create" : "animated-gradient-unlock"}`} />
        </div>

        <div className="p-8 text-center">
          <div className="inline-flex bg-blue-50 p-4 rounded-full text-blue-600 mb-6 border border-blue-100 shadow-inner">
            <Lock className="w-8 h-8 text-blue-600 animate-pulse" />
          </div>

          {isFirstTime ? (
            /* ===== 创建主密码 ===== */
            <div>
              <h2 className="text-xl font-bold text-slate-800 mb-2 font-sans tracking-tight">{t("创建安全保险箱")}</h2>
              <p className="text-xs text-slate-500 mb-6 leading-relaxed">
                {t("欢迎使用 SecureVault！请设置主密码，它仅保存在本机且无法找回，请务必牢记。")}
              </p>

              <form onSubmit={handleCreateSubmit} noValidate className="space-y-4 text-left">
                <div className="space-y-2.5">
                  <div className="relative">
                    <LockKeyhole className="w-4 h-4 absolute left-3 top-3.5 text-slate-400" />
                    <input
                      type={showRegisterPassword ? "text" : "password"}
                      autoFocus
                      disabled={isDeriving}
                      placeholder={t("设置至少 8 位主密码")}
                      value={enteredPassword}
                      onChange={(e) => { setEnteredPassword(e.target.value); if (confirmError) setConfirmError(""); }}
                      onKeyDown={(e) => setCapsLockOn(e.getModifierState?.("CapsLock") ?? false)}
                      onKeyUp={(e) => setCapsLockOn(e.getModifierState?.("CapsLock") ?? false)}
                      onBlur={() => setCapsLockOn(false)}
                      className={`w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 py-3 text-xs text-slate-800 placeholder:text-slate-400/70 outline-none focus:border-blue-500/80 focus:ring-1 focus:ring-blue-500/30 transition-all font-sans disabled:opacity-60 disabled:cursor-not-allowed ${capsLockOn ? "pr-20" : "pr-10"}`}
                    />
                    {capsLockOn && (
                      <span className="absolute right-9 top-3.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 text-[9px] font-bold leading-none select-none">
                        {t("大写")}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowRegisterPassword(!showRegisterPassword)}
                      className="absolute right-3 top-3.5 text-slate-400 hover:text-blue-600 transition-colors focus:outline-none cursor-pointer flex items-center justify-center"
                      title={showRegisterPassword ? t("隐藏密码") : t("显示密码")}
                    >
                      {showRegisterPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* 确认主密码（零知识无法找回，防止首次手误） */}
                  <div className="relative">
                    <LockKeyhole className="w-4 h-4 absolute left-3 top-3.5 text-slate-400" />
                    <input
                      type={showRegisterPassword ? "text" : "password"}
                      disabled={isDeriving}
                      placeholder={t("请再次输入主密码确认")}
                      value={confirmPassword}
                      onChange={(e) => { setConfirmPassword(e.target.value); if (confirmError) setConfirmError(""); }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-10 py-3 text-xs text-slate-800 placeholder:text-slate-400/70 outline-none focus:border-blue-500/80 focus:ring-1 focus:ring-blue-500/30 transition-all font-sans disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                  </div>

                  {/* 3 格实时密码强度条 */}
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex-1 grid grid-cols-3 gap-1">
                      <span className={`h-1 rounded-full transition-colors ${seg1}`} />
                      <span className={`h-1 rounded-full transition-colors ${seg2}`} />
                      <span className={`h-1 rounded-full transition-colors ${seg3}`} />
                    </div>
                    <span className="text-[10px] text-slate-400 shrink-0 min-w-[56px] text-right whitespace-nowrap">{strengthHint}</span>
                  </div>
                </div>

                <div className="pt-1">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold text-slate-500 tracking-wider uppercase">{t("保护强度")}</span>
                    <span className="text-[10px] text-slate-400 font-mono">{selectedKdf === "argon2id" ? "Argon2id" : "PBKDF2-SHA256"}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedKdf("argon2id")}
                      className={`text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                        selectedKdf === "argon2id"
                          ? "border-blue-600 ring-1 ring-blue-600 bg-blue-50/50"
                          : "border-slate-200 ring-1 ring-transparent bg-slate-50 hover:border-blue-400/50"
                      }`}
                    >
                      <span className="flex items-center space-x-1.5">
                        <span className="text-xs font-bold text-slate-800">{t("高强度")}</span>
                        <span className="text-[9px] font-bold text-blue-600 bg-blue-100 rounded px-1.5 py-0.5 leading-none">{t("推荐")}</span>
                      </span>
                      <span className="block text-[10px] text-slate-500 mt-1.5 leading-relaxed">{t("抗暴力破解更强，解锁稍慢")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedKdf("pbkdf2")}
                      className={`text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                        selectedKdf === "pbkdf2"
                          ? "border-blue-600 ring-1 ring-blue-600 bg-blue-50/50"
                          : "border-slate-200 ring-1 ring-transparent bg-slate-50 hover:border-blue-400/50"
                      }`}
                    >
                      <span className="flex items-center space-x-1.5">
                        <span className="text-xs font-bold text-slate-800">{t("标准兼容")}</span>
                      </span>
                      <span className="block text-[10px] text-slate-500 mt-1.5 leading-relaxed">{t("兼容老旧设备，解锁更快")}</span>
                    </button>
                  </div>
                </div>

                {(confirmError || unlockError) && (
                  <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
                    className="bg-rose-50 border border-rose-100 rounded-xl px-3.5 py-2.5 text-rose-600 text-[11px] font-medium flex items-center space-x-2">
                    <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />
                    <span className="leading-relaxed">{confirmError || unlockError}</span>
                  </motion.div>
                )}

                <button type="submit" disabled={isDeriving}
                  className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none text-white font-semibold py-3 px-4 rounded-xl text-xs transition-colors flex items-center justify-center space-x-1.5 shadow-md cursor-pointer disabled:cursor-not-allowed">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{t("创建保险箱")}</span>
                </button>

                {isDeriving && derivationProgress && (
                  <div className="mt-3 p-3 bg-slate-50 border border-slate-200/60 rounded-xl flex items-start space-x-2 text-[10px] text-left text-slate-500 font-mono animate-pulse">
                    <RefreshCw className="w-3.5 h-3.5 text-indigo-500 animate-spin shrink-0 mt-0.5" />
                    <span className="leading-relaxed break-all">{derivationProgress}</span>
                  </div>
                )}
              </form>
            </div>
          ) : (
            /* ===== 解锁保险箱 ===== */
            <div>
              <h2 className="text-xl font-bold text-slate-800 mb-1 font-sans tracking-tight">{t("安全保险箱已锁定")}</h2>
              <p className="text-xs text-slate-500 mb-6">{t("所有凭证均已加密保护")}</p>
              <form onSubmit={handleUnlockSubmit} noValidate className="space-y-4 text-left">
                <motion.div animate={shakeControls}>
                  <div className="relative">
                    <LockKeyhole className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showUnlockPassword ? "text" : "password"}
                      autoFocus
                      disabled={isDeriving}
                      placeholder={t("输入主密码")}
                      value={enteredPassword} onChange={(e) => setEnteredPassword(e.target.value)}
                      onKeyDown={(e) => setCapsLockOn(e.getModifierState?.("CapsLock") ?? false)}
                      onKeyUp={(e) => setCapsLockOn(e.getModifierState?.("CapsLock") ?? false)}
                      onBlur={() => setCapsLockOn(false)}
                      className={`w-full h-[42px] py-0 leading-normal bg-slate-50 border border-slate-200 rounded-xl pl-9 text-xs text-slate-800 placeholder:text-slate-400/75 outline-none focus:border-blue-500/80 focus:ring-1 focus:ring-blue-500/30 transition-all font-sans disabled:opacity-60 disabled:cursor-not-allowed ${capsLockOn ? "pr-20" : "pr-10"}`} />
                    {capsLockOn && (
                      <span className="absolute right-9 top-1/2 -translate-y-1/2 bg-amber-50 text-amber-600 border border-amber-200/80 rounded px-1.5 py-0.5 text-[10px] leading-none font-medium select-none pointer-events-none">
                        {t("大写")}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowUnlockPassword(!showUnlockPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600 transition-colors focus:outline-none cursor-pointer flex items-center justify-center"
                      title={showUnlockPassword ? t("隐藏密码") : t("显示密码")}
                    >
                      {showUnlockPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </motion.div>

                {unlockError && (
                  <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
                    className="bg-rose-50 border border-rose-100 rounded-xl px-3.5 py-2.5 text-rose-600 text-[11px] font-medium flex items-center space-x-2">
                    <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />
                    <span className="leading-relaxed">{unlockError}</span>
                  </motion.div>
                )}

                <button type="submit" disabled={isDeriving}
                  className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none text-white font-semibold py-3 px-4 rounded-xl text-xs transition-all duration-150 flex items-center justify-center space-x-1.5 shadow-lg shadow-blue-100 active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed">
                  <Unlock className="w-3.5 h-3.5" />
                  <span>{t("解锁保险箱")}</span>
                </button>

                {isDeriving && derivationProgress && (
                  <div className="mt-3 p-3 bg-slate-50 border border-slate-200/60 rounded-xl flex items-start space-x-2 text-[10px] text-left text-slate-500 font-mono animate-pulse">
                    <RefreshCw className="w-3.5 h-3.5 text-blue-500 animate-spin shrink-0 mt-0.5" />
                    <span className="leading-relaxed break-all">{derivationProgress}</span>
                  </div>
                )}
              </form>

              {/* 忘记密码 / 强制重置 */}
              <details className="mt-6 text-left">
                <summary className="text-[11px] font-medium text-slate-400 hover:text-blue-600 transition-colors cursor-pointer select-none outline-none flex items-center justify-center space-x-1">
                  <span>{t("忘了主密码怎么办？")}</span>
                </summary>
                <div className="mt-3 space-y-3 text-[11px] text-slate-500 leading-relaxed">
                  <div className="p-2.5 bg-slate-50 border border-slate-100 rounded">
                    <span className="font-semibold text-slate-700">{t("第一步：仔细回想与核对")}</span>
                    <p className="mt-0.5 text-slate-500 leading-normal">{t("主密码是唯一凭证，请务必记录在纸上或安全的地方。")}</p>
                  </div>

                  <div className="p-2.5 bg-rose-50 border border-rose-100 rounded text-rose-800">
                    <span className="font-semibold text-rose-900">{t("实在找不到？只能进行强制重置")}</span>
                    <p className="mt-0.5 text-rose-700/90 leading-normal">{t("如果主密码确实丢失，只能通过「强制重置保险箱」重新开始。这会永久删除本机所有数据，且无法恢复。")}</p>

                    {!showForceResetConfirm ? (
                      <button type="button" onClick={() => setShowForceResetConfirm(true)}
                        className="mt-2.5 text-[9px] bg-rose-100 hover:bg-rose-200 text-rose-700 border border-rose-200 rounded px-2.5 py-1.5 font-semibold transition-colors cursor-pointer">
                        {t("💥 强制初始化重置保险箱")}
                      </button>
                    ) : (
                      <div className="mt-2.5 p-2.5 bg-rose-100/50 rounded border border-rose-200 space-y-2">
                        <p className="text-[10px] text-rose-800 font-bold leading-normal">
                          {t("⚠️ 重置将永久删除本机所有凭证，且无法恢复。确认继续？")}
                        </p>
                        <div className="flex space-x-2">
                          <button type="button" onClick={onForceReset}
                            className="text-[9px] bg-rose-600 hover:bg-rose-700 text-white font-bold rounded px-2.5 py-1.5 transition-colors cursor-pointer">
                            {t("确认彻底清除")}
                          </button>
                          <button type="button" onClick={() => setShowForceResetConfirm(false)}
                            className="text-[9px] bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold rounded px-2.5 py-1.5 transition-colors cursor-pointer">
                            {t("取消")}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </details>
            </div>
          )}
        </div>
      </div>

      {/* 底部状态脚标（仅解锁页） */}
      {!isFirstTime && (
        <div className="mt-5 z-10 flex items-center justify-center gap-2 text-[11px] text-slate-400 select-none">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
          <span>{t("本地加密存储 · 离线保护中")}</span>
        </div>
      )}
    </div>
  );
};
