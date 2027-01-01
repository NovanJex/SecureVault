import assert from "node:assert/strict";
import test from "node:test";
import { getModKeyLabel, isMacPlatform, resolveDesktopShortcut } from "./shortcuts.ts";

const baseCtx = {
  isMac: false,
  isLocked: false,
  anyModalOpen: false,
  inDetailView: false,
  inFormView: false,
  inListView: true,
  isEditable: false,
  isSearchInput: false,
};

const baseEvent = {
  key: "",
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  isComposing: false,
};

test("platform detection and modifier label", () => {
  assert.equal(isMacPlatform("MacIntel"), true);
  assert.equal(isMacPlatform("Win32"), false);
  assert.equal(isMacPlatform("Linux aarch64"), false);
  assert.equal(getModKeyLabel(true), "⌘");
  assert.equal(getModKeyLabel(false), "Ctrl");
});

test("Cmd on macOS and Ctrl on Windows/Linux/HarmonyOS trigger K/N/L", () => {
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "k", metaKey: true }, { ...baseCtx, isMac: true }),
    "focus-search"
  );
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "K", ctrlKey: true }, { ...baseCtx, isMac: false }),
    "focus-search"
  );
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "n", ctrlKey: true }, baseCtx),
    "new-item"
  );
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "l", metaKey: true }, { ...baseCtx, isMac: true }),
    "lock-vault"
  );
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "s", ctrlKey: true }, { ...baseCtx, inFormView: true }),
    "save-form"
  );
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "k", ctrlKey: true }, { ...baseCtx, inFormView: true }),
    null
  );
});

test("blocks shortcuts when locked, modal open, or IME composing", () => {
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "k", ctrlKey: true }, { ...baseCtx, isLocked: true }),
    null
  );
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "n", ctrlKey: true }, { ...baseCtx, anyModalOpen: true }),
    null
  );
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "k", ctrlKey: true, isComposing: true }, baseCtx),
    null
  );
});

test("detail view Shift+Mod+C/U copies password and username", () => {
  const detailCtx = { ...baseCtx, inListView: false, inDetailView: true };
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "C", ctrlKey: true, shiftKey: true }, detailCtx),
    "copy-password"
  );
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "u", metaKey: true, shiftKey: true }, { ...detailCtx, isMac: true }),
    "copy-username"
  );
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "c", ctrlKey: true, shiftKey: true }, baseCtx),
    null
  );
});

test("list arrow navigation works in list and search input, but not other inputs", () => {
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "ArrowDown" }, { ...baseCtx, isEditable: true, isSearchInput: true }),
    "list-next"
  );
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "ArrowUp" }, baseCtx),
    "list-prev"
  );
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "Enter" }, baseCtx),
    "list-open"
  );
  assert.equal(
    resolveDesktopShortcut({ ...baseEvent, key: "ArrowDown" }, { ...baseCtx, isEditable: true, isSearchInput: false }),
    null
  );
});
