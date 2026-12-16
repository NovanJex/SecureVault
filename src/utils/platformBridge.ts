// 跨平台原生桥接层：自动在 Tauri (macOS / Windows / Linux) 与 HarmonyOS PC (ArkWeb) 之间路由
// 保持前端 UI、交互与业务代码 100% 一致，零回退逻辑

import { invoke as tauriInvoke } from '@tauri-apps/api/core';
import { getVersion as tauriGetVersion } from '@tauri-apps/api/app';
import { writeText as tauriWriteText } from '@tauri-apps/plugin-clipboard-manager';
import { save as tauriSave, open as tauriOpen } from '@tauri-apps/plugin-dialog';
import { open as tauriShellOpen } from '@tauri-apps/plugin-shell';
import { check as tauriCheckUpdate, type DownloadEvent } from '@tauri-apps/plugin-updater';
import { relaunch as tauriRelaunch } from '@tauri-apps/plugin-process';

export interface DialogFilter {
  name: string;
  extensions: string[];
}

export interface SaveDialogOptions {
  filters?: DialogFilter[];
  defaultPath?: string;
}

export interface OpenDialogOptions {
  filters?: DialogFilter[];
  multiple?: boolean;
}

interface HarmonyBridgeProxy {
  postMessage: (reqId: string, action: string, payloadJson: string) => void;
}

declare global {
  interface Window {
    __HARMONY_BRIDGE__?: HarmonyBridgeProxy;
    __harmonyResolve?: (reqId: string, responseJson: string) => void;
  }
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
}

const pendingRequests = new Map<string, PendingRequest>();
let reqSeq = 0;

if (typeof window !== 'undefined') {
  window.__harmonyResolve = (reqId: string, responseJson: string) => {
    const entry = pendingRequests.get(reqId);
    if (!entry) return;
    pendingRequests.delete(reqId);
    clearTimeout(entry.timer);
    try {
      const parsed = JSON.parse(responseJson) as { ok: boolean; data?: unknown; error?: string };
      if (parsed.ok) {
        entry.resolve(parsed.data);
      } else {
        entry.reject(parsed.error || 'ERR_HARMONY_BRIDGE');
      }
    } catch (e) {
      entry.reject(`ERR_BRIDGE_PARSE: ${String(e)}`);
    }
  };
}

export function isHarmonyOS(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.__HARMONY_BRIDGE__?.postMessage === 'function'
  );
}

function harmonyCall<T>(action: string, payload: Record<string, unknown>, timeoutMs = 120_000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const proxy = window.__HARMONY_BRIDGE__;
    if (!proxy || typeof proxy.postMessage !== 'function') {
      reject('ERR_HARMONY_UNAVAILABLE');
      return;
    }
    const reqId = `hb_${++reqSeq}_${Date.now()}`;
    const timer = setTimeout(() => {
      pendingRequests.delete(reqId);
      reject(`ERR_BRIDGE_TIMEOUT: ${action}`);
    }, timeoutMs);
    pendingRequests.set(reqId, {
      resolve: resolve as (v: unknown) => void,
      reject,
      timer,
    });
    try {
      proxy.postMessage(reqId, action, JSON.stringify(payload));
    } catch (e) {
      pendingRequests.delete(reqId);
      clearTimeout(timer);
      reject(`ERR_BRIDGE_SEND: ${String(e)}`);
    }
  });
}

/** 调用 Rust 核心命令（Tauri invoke / 鸿蒙 NAPI 异步分发） */
export function platformInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (isHarmonyOS()) {
    return harmonyCall<T>('invoke', { cmd, args: args ?? {} });
  }
  return tauriInvoke<T>(cmd, args);
}

/** 写入系统剪贴板（传空字符串时清空剪贴板） */
export function platformWriteClipboard(text: string): Promise<void> {
  if (isHarmonyOS()) {
    return harmonyCall<void>('writeClipboard', { text });
  }
  return tauriWriteText(text);
}

/** 弹出系统“另存为”文件选择器 */
export function platformSaveDialog(options?: SaveDialogOptions): Promise<string | null> {
  if (isHarmonyOS()) {
    // 长时间等待用户选文件，不设短超时
    return harmonyCall<string | null>('dialogSave', (options ?? {}) as Record<string, unknown>, 600_000);
  }
  return tauriSave(options);
}

/** 弹出系统“打开文件”选择器 */
export function platformOpenDialog(options?: OpenDialogOptions): Promise<string | string[] | null> {
  if (isHarmonyOS()) {
    return harmonyCall<string | null>('dialogOpen', (options ?? {}) as Record<string, unknown>, 600_000);
  }
  return tauriOpen(options);
}

/** 用系统默认浏览器打开外部链接 */
export function platformOpenUrl(url: string): Promise<void> {
  if (isHarmonyOS()) {
    return harmonyCall<void>('openUrl', { url });
  }
  return tauriShellOpen(url);
}

/** 获取当前应用版本号 */
export function platformGetVersion(): Promise<string> {
  if (isHarmonyOS()) {
    return harmonyCall<string>('getVersion', {});
  }
  return tauriGetVersion();
}

/** 比较 semver 版本号：a > b 返回正数 */
function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export interface PlatformUpdateInfo {
  version: string;
  body?: string;
  downloadAndInstall?: (onEvent?: (event: DownloadEvent) => void) => Promise<void>;
}

/** 检查应用更新（Tauri 走 updater 插件；鸿蒙 PC 走 GitHub Releases 检查并跳转下载） */
export async function platformCheckUpdate(): Promise<PlatformUpdateInfo | null> {
  if (isHarmonyOS()) {
    const [currentVer, latest] = await Promise.all([
      platformGetVersion(),
      platformInvoke<{ version: string; body?: string }>('check_github_latest_release'),
    ]);
    if (latest?.version && compareSemver(latest.version, currentVer) > 0) {
      return {
        version: latest.version,
        body: latest.body || '',
      };
    }
    return null;
  }
  return tauriCheckUpdate();
}

/** 重启应用（仅 Tauri 自动更新后使用） */
export async function platformRelaunch(): Promise<void> {
  if (isHarmonyOS()) return;
  await tauriRelaunch();
}
