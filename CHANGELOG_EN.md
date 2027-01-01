# Changelog (English)

English release notes. Only versions with English notes are listed here (starting from v1.7.0).

---

## v1.10.1 (2027-01-01)

> 🎊 **Happy New Year 2027!** Thank you to everyone using and supporting SecureVault. Wishing you a safe, smooth, and joyful year ahead—with your data always staying securely in your own hands.

### 🔒 Security Hardening

- **KDBX Export KDF Fix**: Corrected KeePass KDBX4 Argon2id memory parameter to a full 64 MiB (was 64 KiB due to byte-unit mismatch); restricted Unix permissions to `0600` on exported files and switched local auto-backups to atomic writes
- **WebDAV Transport Protection**: Blocked `HTTPS → HTTP` redirect downgrades, reused a pooled HTTP client, and capped single download size at 50 MiB
- **Lock & Sleep Protection**: Added wall-clock elapsed checks to auto-lock so waking from laptop sleep locks immediately; clearing vault lock state now wipes both generator mode histories and search input and blocks late async WebDAV writes
- **HarmonyOS PC Shell Hardening**: Added matching CSP headers in ArkWeb, disabled `fileAccess`, blocked non-origin navigations, redacted console logs, prevented sandbox path overrides, and zeroed sensitive C++ NAPI buffers with status checks
- **Browser Extension**: Removed plaintext `data-pass` attributes from popup DOM, dropped unused `scripting` permission, and added Enter-to-unlock

### 🔧 Fixed

- **Crash Prevention**: Fixed UTF-8 byte-slicing panics on non-ASCII inputs in `generate_totp`, `export_kdbx`, and timestamp parsing
- **WebDAV Sync & Smart Merge**:
  - Fixed offline unlock failures disabling auto-upload for the rest of the session and offline edits not uploading on reconnect
  - Fixed WebDAV URLs ending with an email segment (e.g. Nextcloud `/files/user@example.com`) failing to append `/vault.enc`
  - Fixed post-upload `HEAD` ignoring HTTP error status, stale `vault.base.enc` after master password change/reset, and fallback conflict dialog dismissing before completion
  - Restored orphaned folders and preserved unknown fields from the losing side during conflict resolution; refined 3-way tombstone edge cases
- **Import / Export**:
  - Excluded Recycle Bin items from KDBX export and preserved existing full `otpauth://` URIs (including custom algorithm/digits/period)
  - Fixed JSON merge import overwriting existing matching IDs, cleared stale tombstones on overwrite import, normalized folders, and stopped swallowing SHA-256 integrity errors
  - Improved browser import: distinguish Safari vs 1Password via `OTPAuth`, strip duplicate suffix on merge, stop marking passwordless non-login items as weak, and unify ISO timestamps for sorting
- **Folders & Editing**: Updated item `updatedAt` on folder rename/delete, blocked reserved system folder names, normalized TOTP secrets with invalid-format warnings, and fixed password history edge cases

### ✨ Improvements

- **First-Time Vault Setup**: Added a "Confirm Master Password" field to prevent accidental typos on unrecoverable zero-knowledge setup
- **Search & Shortcuts**: Extended search to cards, identities, and custom fields; added scroll-into-view for arrow-key list navigation, `Cmd/Ctrl+S` to save forms, and blocked `Cmd/Ctrl+K` from discarding active forms
- **Detail, Audit & Modals**: Added an Expired / Expiring Soon list in Security Audit, fixed ignored-item labels, deduplicated sidebar audit badge counts, and expanded the offline compromised password list; hid copy/link buttons on empty fields, grouped 6-digit TOTP codes with 5-second warning styling, fixed password history reveal index shift; fixed truncated WebDAV URLs when printing Emergency Kit, added missing English conflict diff labels & `cardNumber` masking, unified `Escape`/busy modal guards, fixed short-window generator clipping, English SVG overflow, keyboard date clearing, and delete dialog punctuation
- **Desktop Performance & Window**: Moved heavy Tauri disk/crypto/merge commands to `spawn_blocking` and enforced `860×600` minimum window dimensions

---

## v1.10.0 (2026-12-25)

### ✨ Added

**WebDAV Entry-Level Smart Merge (1:1 Mobile Contract Alignment)**
- Added a 3-way / 2-way entry-level merge engine in the shared Rust core (`src-core/`) with encrypted merge baselines (`vault.base.enc`), permanent-delete tombstones (`tombstones` with 90-day GC), UTC millisecond `updatedAt` timestamps (backward-compatible with legacy minute format), and passthrough preservation of mobile top-level fields such as `standaloneTotps`
- Automatically merges disjoint edits across devices without data loss; only prompts a per-entry diff resolution dialog when the same item has concurrent edits or delete-vs-edit conflicts, automatically preserving overwritten passwords in `passwordHistory`
- Wired across all four desktop targets: Windows, macOS, Linux (Tauri), and HarmonyOS PC

**Cross-Platform Desktop Keyboard Shortcuts**
- Adapts automatically to macOS (`⌘`) and Windows / Linux / HarmonyOS PC (`Ctrl`): `⌘/Ctrl + K` focus search, `⌘/Ctrl + N` new credential, `⌘/Ctrl + L` lock vault
- Supports `↑ / ↓ / Enter` list navigation and `⌘/Ctrl + Shift + C / U` in credential details to copy password / username; automatically suppressed while locked, in modals, or during IME composition

**Offline Emergency Recovery Kit**
- Added an Emergency Recovery Kit entry under Settings → Import & Export with one-click bilingual printing (PDF / paper) and offline HTML export
- Strictly zero-knowledge: never includes plaintext passwords; pre-fills only the WebDAV URL (without password), 3-step recovery instructions, and handwritten master password blanks

### 🎨 Improved

- **About & Update Modals**: Added a direct Official Website button to the About modal footer; removed the external-link arrow icon from the Release Notes button in the update modal
- **Release Notes Layout**: Reordered bilingual GitHub Release notes to Chinese notes → Chinese platform tips → English notes → English platform tips

### 🔧 Engineering & Security

- **Frontend Code-Splitting**: Lazy-loaded Security Audit, Password Generator, Browser Extension Hub, and Emergency Kit via `React.lazy`, reducing the main bundle from `838 kB` to `648 kB`
- **Dependencies & CI**: Fixed moderate `semver` vulnerability (`npm audit --omit=dev`: 0 vulnerabilities); upgraded GitHub Actions (`checkout@v5`, `setup-node@v6`, `upload-artifact@v7`, `download-artifact@v8`) to clear Node 20 deprecation warnings; cleaned up stray HarmonyOS IDE files and ArkTS warnings

---

## v1.9.0 (2026-12-16)

### ✨ Added

**Native HarmonyOS PC Support**
- Extracted a shared Rust core crate (`src-core/`) powering encryption, atomic storage, KDBX, TOTP, and WebDAV sync across both Tauri (Windows / macOS / Linux) and HarmonyOS PC
- Added a HarmonyOS PC Stage Model native shell (`src-harmonyos/`, `com.novanjex.securevault.desktop`) using ArkWeb local virtual origin + async C++ NAPI to deliver 1:1 desktop UI/UX
- Added a `build-harmonyos` job to the GitHub Actions release pipeline publishing `SecureVault_v1.9.0_HarmonyOS_PC_Unsigned.hap`

### 🔒 Security & Reliability Hardening

- **Memory & file permission hardening**: Wrapped derived keys and decrypted buffers in `Zeroizing`; enforced `0600` atomic writes (`temp + sync_all + rename`) across vault saves, backup restores, and WebDAV config updates
- **WebDAV sync safety**: Flush pending debounced vault saves before syncing; stop silently overwriting remote vaults when the server omits both `ETag` and `Last-Modified`; allow syncing an emptied vault
- **Least-privilege capabilities**: Removed unused clipboard-read permission and scoped `shell:allow-open` to `https?://` URLs in Tauri capabilities

### 🔧 Fixed

- **Browser import**: Preserved Safari CSV `OTPAuth` (TOTP) secrets on import, and added an explicit bilingual error when attempting to import encrypted Bitwarden JSON exports

---

## v1.8.5 (2026-12-05)

### 🔧 Fixed

**Auto-lock overlay cleanup**
- Fixed the About dialog still covering the unlock screen after an inactivity auto-lock
- Locking now resets the About, up-to-date and in-app update dialogs, and all three are only rendered while the vault is unlocked, so no overlay can remain on the unlock screen

---

## v1.8.4 (2026-12-05)

### ✨ Improved

**Keyboard & UI interactions**
- Unified Escape navigation: close WebDAV conflict, clear-history, KDBX import/export and folder dialogs first; then close the folder dropdown, exit create/edit mode, or leave the item detail view
- Standalone dialogs no longer trigger the global navigation handler, preventing multiple layers from closing with one key press; Escape is ignored during IME composition
- The date picker handles Escape in the capture phase and closes only the calendar; renaming a folder exits rename mode only
- The splash icon now matches the unlock screen: a circular light-blue badge with the spinning ring retained
- Removed bold text from search, folder name, KDBX password and extension simulator inputs; placeholders use a consistent normal weight

**Docs & privacy wording**
- README and About now state that the app checks for updates at startup instead of claiming updates are only checked manually / the app is fully offline
- Added SECURITY.md with supported versions, private vulnerability reporting and security scope
- README corrections for Node.js 20+, portable filename, Steam Guard, component count and CHANGELOG_EN link

### 🔨 Optimized

**Dependency security updates**
- Upgraded vite 6.4.6, postcss 8.5.34, source-map-js 1.3.0, nanoid 3.3.20, browserslist 4.29.6, baseline-browser-mapping 2.11.41 and cookie 0.18.3
- Fixed 12 Dependabot security alerts (5 high / 6 medium / 1 low); `npm audit` reports 0 vulnerabilities
- One remaining glib medium alert awaits a Tauri/GTK upgrade

**Other**
- Removed the unused FolderModal component and dev-only examples
- Added RFC 6238 TOTP test vectors
- Added .gitattributes / .gitignore repository rules

---

## v1.8.3 (2026-12-03)

### 🔧 Fixed

- Startup update checks are no longer throttled to once every 24 hours; each launch performs a silent check, so the NEW badge and available update appear right after a release
- Manual checks are unchanged; Linux continues to use AppImageUpdate

---

## v1.8.2 (2026-12-03)

### 🔧 Fixed

**Vault data integrity**
- Always read the latest vault.enc from disk when unlocking or changing the master password, preventing rollback to stale in-memory ciphertext
- No longer treat vault read/parse errors as “first launch”, preventing accidental creation of a new vault over the existing file
- Atomic saves now use a unique temp file + fsync and clean up on failure; pending changes are flushed before locking
- Re-encrypt WebDAV credentials with the new master key after a password change
- JSON backup import now verifies SHA-256 and payload structure; legacy unencrypted backups are validated before overwrite; PBKDF2 backups now derive with the declared KDF

**WebDAV / sync**
- Hardened URL validation to reject forged hosts such as `http://localhost.evil.com`; frontend preview aligned
- Auto-sync uses only saved URL/credentials instead of unsaved form values
- Clear error when the remote vault salt differs (master password reset/changed on another device)

**Browser extension**
- Removed `web_accessible_resources` so web pages can no longer access the encrypted backup
- Added sender validation so only the extension’s own pages can issue privileged messages
- Fixed domain matching false positives, event-binding scope and HTML escaping; trash items are filtered out

**Passwords / audit / dates**
- Audit now calculates strength live, honors ignored items, uses the full compromised-password list, and only counts entries with passwords for aging
- Generator guarantees at least one character from each selected pool, fixes entropy/confusable pools, and shuffles with Fisher–Yates
- Reject invalid dates such as 2026-02-30; expiry is evaluated at local 23:59:59.999

**Import**
- Preserve leading/trailing spaces in passwords and notes on browser/KeePass import
- Complete Bitwarden CSV/JSON mapping for cards, identities, folders and TOTP; non-login items are no longer dropped
- Keep card fields on non-card KDBX items instead of consuming them as custom fields
- Use `crypto.randomUUID()` for imported item IDs

### ✨ Improved

- Master-key derivation and KDBX import/export run on background threads, so create/unlock/password-change/import/export no longer freeze the UI
- Auto-lock activity detection throttled to 1s and stale-closure fixed
- Viewing an item no longer marks it as recently used or triggers re-encryption/WebDAV upload; copying still updates usage
- Remember the last selected KDF across launches
- Delete/import-password/backup-restore/About dialogs support Escape and backdrop close (blocked while busy); date picker closes on Escape/scroll/resize
- WebDAV password show/hide, localized placeholders, sync status visible on narrow screens
- Denser settings layout; long titles/passwords/card numbers truncate or wrap; extension hub copies use the 15-second clipboard clear
- Removed remote Google Fonts; uses system font fallbacks (offline-friendly, fewer external requests)

### 🔨 Optimized

- Tightened CSP (no external scripts/objects; inline styles and data/blob images remain allowed)
- Removed unnecessary localhost remote capability; external links restricted to http/https
- KDBX export now protects CVV and TOTP fields with Protected encryption; Steam Guard exports standard `encoder=steam` otpauth URIs
- Clipboard clears once after 15 seconds and immediately on lock; locking wipes all sensitive form/dialog/generator state
- Completed installer metadata: publisher SecureVault, Copyright © 2026 SecureVault, homepage, Utility category, descriptions, MIT license; main binary renamed SecureVault

---

## v1.8.1 (2026-12-03)

### 🆕 New

**Redesigned Settings Center**
- Reorganized into Security / Sync & Backup / Import & Export / About
- Auto-lock and Change Master Password grouped under Security; password change is now an expandable drawer
- WebDAV sync and local backups combined; JSON / KeePass / browser import consolidated

**About SecureVault**
- New About dialog with Privacy Policy, Security, Licenses and Contact
- Desktop icon, brand info and a GitHub repository link

**Steam Guard codes**
- TOTP now accepts steam:// secrets and generates 5-character Steam Guard codes

### 🔨 Improved

**Startup / Create / Unlock screens**
- Splash card size and style aligned with the unlock screen; gradient bar and progress panel added
- Create screen: 3-segment live strength meter, Caps Lock hint, KDF as two selectable cards
- Unlock screen: encrypted-status footer, Caps Lock hint and shake feedback on wrong password

**WebDAV experience**
- Server URLs auto-complete to vault.enc with a live preview of the actual sync file
- Illustrated setup guide and service presets
- Auto-sync: check after unlock, debounced upload after save
- Validation/failure messages moved to toasts; fixed stale messages, cross-page leftovers and sync-button jitter
- Sync indicator moved after the action buttons without changing card height

**Global toasts**
- New porcelain-glass style with success / warning / error icons
- Fixed timer race between consecutive toasts and duplicated icons

**Other**
- Generator history isolated per mode (random vs. passphrase)
- Default folder standardized as “Default”; new credentials use it by default
- KeePass import/export now preserves item type, cardholder and identity fields
- Removed developer jargon; JSON backup description corrected to “encrypted”
- README now links the mobile repo and explains two-way sync (HarmonyOS NEXT / Android / iOS)

### 🔧 Fixed

- Fixed false success toasts when creating/unlocking with an empty password
- Fixed auto-lock / password-change toasts being overwritten by the default lock toast
- Fixed force reset swallowing errors and still reporting success
- Fixed toast timer race prematurely closing the next toast
- Fixed new credentials defaulting to the first custom folder instead of “Default”
- Fixed folder-delete confirmation copy not matching the actual target folder
- Fixed stale WebDAV validation messages across pages and error-row layout jumps

---

## v1.8.0 (2026-11-11)

### 🆕 New

**WebDAV In-App Sync**
- New "WebDAV Sync" section in Settings: supports Nutstore / NAS / Nextcloud and other WebDAV servers
- Upload/download the encrypted vault directly; the server only stores ciphertext (zero-knowledge)
- Smart sync: detects which side is newer; on conflict offers a 3-way choice (overwrite server / overwrite local / cancel)
- Credentials are encrypted with the master key, never stored in plaintext; https only (except local test addresses)

**Local Auto Backups**
- Keeps the 5 most recent backups on every save (at least 10 minutes apart)
- Browse and restore backups in Settings (current data is backed up before restoring)

**Password Aging**
- New "older than 1 year" dimension and statistic in the security audit

### 🔨 Optimized

**Feature Consolidation**
- Removed the custom data directory feature (overlapped with WebDAV sync, which replaces it)

---

## v1.7.1 (2026-11-04)

### 🆕 New

**In-app Update Dialog**
- A dedicated update dialog appears when a new version is found, rendering Markdown release notes with a download progress bar and automatic install & relaunch
- Includes a shortcut to the GitHub release page

**"Up to Date" Dialog**
- Checking for updates with no new version now shows a dedicated result dialog instead of inline card text

### ✨ Improved

**Update Notifications**
- The app silently checks for updates right after launch (24h throttle, failures are silent)
- A red NEW badge on the sidebar settings entry, cleared only after actually upgrading
- The "Check for Updates" button turns into "New version vX" and opens the update dialog

**Leaner Release Assets**
- Each release now ships 10 assets (redundant signature files and duplicate artifacts removed)

**README Screenshots**
- Added four preview screenshots: main UI, in-app update, settings, security audit

---

## v1.7.0 (2026-10-31)

### 🆕 New

**Custom Data Directory**
- New "Data Directory" setting: place the vault in OneDrive / Nutstore / a NAS sync folder to sync your encrypted vault across devices
- Optionally migrate existing vault data when changing the directory; migration is refused if the target already contains vault.enc (prevents overwrite)
- One-click reset to the system default directory

**In-App Updates (Windows / macOS)**
- New "Software Update" section in Settings: check for updates, view release notes, download, install, and relaunch automatically
- Update packages are verified with minisign signatures to prevent tampering
- Linux continues to update via AppImageUpdate (the .zsync metadata ships with each release)

### ✨ Improved

**Multilingual Browser Extension Template**
- Generated browser extension packages (manifest / popup UI / install guide) now follow the app's interface language (Chinese or English)

**Bilingual Release Notes**
- Every release note now includes both Chinese and English sections (English available from v1.7.0)

**Localized Backend Errors**
- The Rust backend now returns structured error codes, and the UI displays error messages in the current language

---
