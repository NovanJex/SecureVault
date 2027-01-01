/**
 * Cross-platform desktop keyboard shortcut helpers (macOS Cmd / Win-Linux-HarmonyOS Ctrl).
 */

export function isMacPlatform(platform?: string): boolean {
  const p =
    platform ??
    (typeof navigator !== "undefined" ? navigator.platform || navigator.userAgent : "");
  return /Mac|iPhone|iPad|iPod/i.test(p);
}

export function getModKeyLabel(isMac: boolean): string {
  return isMac ? "⌘" : "Ctrl";
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = (el.tagName || "").toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(el.isContentEditable);
}

export type ShortcutAction =
  | "focus-search"
  | "new-item"
  | "lock-vault"
  | "save-form"
  | "copy-password"
  | "copy-username"
  | "list-next"
  | "list-prev"
  | "list-open"
  | null;

export interface ShortcutEventLike {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  isComposing?: boolean;
}

export interface ShortcutContext {
  isMac: boolean;
  isLocked: boolean;
  anyModalOpen: boolean;
  inDetailView: boolean;
  inFormView: boolean;
  inListView: boolean;
  isEditable: boolean;
  isSearchInput: boolean;
}

export function resolveDesktopShortcut(
  e: ShortcutEventLike,
  ctx: ShortcutContext
): ShortcutAction {
  if (ctx.isLocked || ctx.anyModalOpen || e.isComposing || e.altKey) {
    return null;
  }

  const mod = ctx.isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  const key = e.key.toLowerCase();

  if (mod && !e.shiftKey) {
    if (key === "k" && !ctx.inFormView) return "focus-search";
    if (key === "n" && !ctx.inFormView) return "new-item";
    if (key === "s" && ctx.inFormView) return "save-form";
    if (key === "l") return "lock-vault";
    return null;
  }

  if (mod && e.shiftKey && ctx.inDetailView && !ctx.inFormView) {
    if (key === "c") return "copy-password";
    if (key === "u") return "copy-username";
    return null;
  }

  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && ctx.inListView && (!ctx.isEditable || ctx.isSearchInput)) {
    if (e.key === "ArrowDown") return "list-next";
    if (e.key === "ArrowUp") return "list-prev";
    if (e.key === "Enter") return "list-open";
  }

  return null;
}
