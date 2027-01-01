---
description: Full release changelog for SecureVault Desktop from v1.0.0 to the latest version, covering HarmonyOS PC support, WebDAV encrypted sync, built-in 2FA/Steam Guard codes, KeePass interoperability, and security hardening.
---

# Changelog

Full release timeline for **SecureVault Desktop**. The desktop app checks for updates on launch and lets you install new versions directly inside the app.

## v1.10.1 (2027-01-01)

> 🎊 **Happy New Year 2027!** Thank you to everyone using and supporting SecureVault. Wishing you a safe, smooth, and joyful year ahead—with your data always staying securely in your own hands.

- **Security & Crash Hardening**: Corrected KDBX4 export Argon2id memory to a full 64 MiB, restricted Unix export permissions to `0600`, and switched auto-backups to atomic writes; blocked WebDAV `HTTPS → HTTP` redirect downgrades and capped downloads at 50 MiB; added wall-clock sleep-wake auto-lock checks; wiped both generator histories and search input on lock and blocked late async WebDAV writes; fixed UTF-8 slicing panics on non-ASCII inputs; hardened the HarmonyOS PC shell (CSP, `fileAccess(false)`, redacted logs, zeroed C++ NAPI buffers); removed plaintext `data-pass` attributes from browser extension DOM and added Enter-to-unlock.
- **WebDAV Sync, Smart Merge & Import/Export Fixes**: Fixed offline unlock failures disabling auto-upload for the session, offline edits not uploading on reconnect, email-segment WebDAV paths (e.g. Nextcloud) missing `/vault.enc`, and stale merge baselines after master password changes; restored orphaned folders and preserved unknown fields during conflict resolution; excluded Trash from KDBX export and preserved full `otpauth://` URIs; fixed JSON merge import overwriting matching IDs, Safari/1Password detection, duplicate title suffixes, and mixed-timestamp sorting.
- **Desktop Ergonomics & UI Polish**: Added a "Confirm Master Password" field on first-time setup; expanded search to cards, identities, and custom fields; added `⌘/Ctrl + S` form saving and scroll-into-view arrow navigation; added an Expired / Expiring Soon list to Security Audit and expanded the offline compromised password set; grouped 6-digit TOTP codes with a 5-second warning; fixed Emergency Kit PDF URL truncation, missing English conflict labels & `cardNumber` masking, background Tauri I/O/crypto, and `860×600` minimum window dimensions.

## v1.10.0 (2026-12-25)

- **WebDAV Entry-Level Smart Merge (1:1 Mobile Alignment)**: Disjoint edits across devices are merged automatically without data loss; only concurrent edits or delete-vs-edit conflicts on the same entry open a per-item diff dialog, with overwritten passwords preserved automatically in Password History and permanent deletes protected by tombstones.
- **Cross-Platform Desktop Keyboard Shortcuts**: Automatically adapts to macOS (`⌘`) and Windows / Linux / HarmonyOS PC (`Ctrl`) with `⌘/Ctrl + K` search, `⌘/Ctrl + N` new item, `⌘/Ctrl + L` lock vault, arrow-key list navigation, and `⌘/Ctrl + Shift + C / U` quick copy.
- **Offline Emergency Recovery Kit**: Added printable PDF and offline HTML recovery sheet generation under Settings → Import & Export with zero plaintext passwords, pre-filled WebDAV URL, and step-by-step recovery guidance.
- **Polish, Performance & Security**: Added an Official Website link to the About dialog, refined the update dialog and bilingual release notes layout, lazy-loaded secondary views for a smaller bundle, and applied dependency security updates.

## v1.9.0 (2026-12-16)

- **Native HarmonyOS PC support**: Added a native HarmonyOS PC desktop app sharing the exact same local encryption and vault format as Windows, macOS, and Linux.
- **Security & write-safety hardening**: Automatic memory clearing for sensitive buffers, atomic file writes with restricted permissions, and tighter desktop capability boundaries.
- **Safer WebDAV sync**: Flushes pending local edits before syncing and asks before overwriting remote files when version headers are missing.
- **Browser import fixes**: Preserved `OTPAuth` 2FA fields in Safari CSV imports and added clearer messages for encrypted Bitwarden JSON files.

## v1.8.5 (2026-12-05)

- Fixed the About dialog and other overlays remaining visible on the unlock screen after an automatic lock.

## v1.8.4 (2026-12-05)

- Unified step-by-step `Esc` navigation across dialogs and editors; refined input typography and splash icon styling.
- Added security policy documentation, clarified network usage, and applied dependency security updates.

## v1.8.3 (2026-12-03)

- Removed the 24-hour startup update check throttle so newly released versions appear immediately when reopening the app.

## v1.8.2 (2026-12-03)

- **Data integrity hardening**: Always reads the latest vault file on unlock and master password changes; automatically re-encrypts saved WebDAV credentials after a master password change; added stronger backup integrity checks.
- **Sync & import improvements**: Improved Bitwarden card/identity imports, preserved leading/trailing spaces in passwords, and moved heavy crypto/import operations off the UI thread.
- **Privacy & polish**: Removed remote font requests for 100% offline startup; clipboard clears automatically after 15 seconds and immediately on lock.

## v1.8.1 (2026-12-03)

- **Redesigned Settings Center & About Dialog**: Reorganized settings into Security, Sync & Backup, Import & Export, and About, with an inline drawer for changing the master password.
- **Steam Guard 2FA codes**: Added `steam://` secret support for generating 5-character Steam Guard codes.
- **UI & WebDAV polish**: Redesigned launch, create, and unlock screens with Caps Lock indicators; added WebDAV presets and live file path preview; improved KeePass field fidelity.

## v1.8.0 (2026-11-11)

- **Built-in WebDAV encrypted sync**: Sync your encrypted vault via Jianguoyun, Nextcloud, or Synology NAS with clear conflict resolution.
- **Automatic local backups**: Keeps up to 5 rotating encrypted local snapshots with one-click restore.
- **Password aging checks**: Flags passwords older than 365 days in Security Audit.

## v1.7.1 (2026-11-04)

- Added dedicated in-app update and "Up to date" dialogs with a subtle `NEW` badge on Settings when a release is available.
- Streamlined release packages across platforms.

## v1.7.0 (2026-10-31)

- Added signed in-app online updates for Windows and macOS with automatic restart.
- Localized the browser extension bundle, release notes, and error messages in Chinese and English.

## v1.6.0 (2026-10-23)

- **Password history**: Automatically keeps the last 5 previous passwords per entry with one-click copy or restore.
- **Trash bin**: Deleted entries move to Trash first and can be restored anytime before emptying.
- **Security report export & recent sorting**: Export password health reports (without plaintext passwords); added incremental update metadata to Linux AppImage builds.

## v1.5.5 (2026-10-09)

- Added automatic Chinese/English UI switching following the operating system language.

## v1.5.4 (2026-10-08)

- Fixed Linux AppImage launch permissions inside sandboxed environments and standardized AppImage filenames.

## v1.5.3 (2026-09-19)

- Session-persistent browser extension unlock: unlock once per browser session instead of re-entering your master password repeatedly; clears automatically when the browser closes.

## v1.5.2 (2026-09-16)

- Added support for 80-bit (16-character) 2FA secrets used by GitHub, GitLab, and similar services.
- Switched macOS releases to a Universal `.dmg` supporting both Apple Silicon and Intel Macs.

## v1.5.1 (2026-09-10)

- Fixed 2FA code display and secret normalization; improved KeePass field mapping and expiry display.

## v1.5.0 (2026-08-27)

- **Built-in 2FA (TOTP) codes**: View and copy 6-digit verification codes directly on desktop.
- Added custom fields and expiry reminders for cards and documents.

## v1.4.1 (2026-08-16)

- Refined sidebar alignment and release pipeline fixes.

## v1.4.0 (2026-08-12)

- **KeePass (`.kdbx`) import & export**: Interoperate directly with KeePass and KeePassXC databases.

## v1.3.1 (2026-08-08)

- Refined import labels and guidance.

## v1.3.0 (2026-08-08)

- Added one-click imports from **1Password, LastPass, Bitwarden, and Safari**.

## v1.2.0 (2026-08-07)

- Added browser CSV password import, master password change, and Chinese character encoding fixes.

## v1.1.1 (2026-08-04)

- Fixed macOS code signing issues and corrected default storage path notes.

## v1.1.0 (2026-08-02)

- Added the local Browser Extension builder and improved the Windows portable package.

## v1.0.0 (2026-07-23)

- Initial release: local encrypted vault, security audit, and smart password generator.

---

> For full commit logs or release checksums, visit [GitHub Releases](https://github.com/NovanJex/SecureVault/releases).
