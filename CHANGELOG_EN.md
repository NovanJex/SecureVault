# Changelog (English)

English release notes. Only versions with English notes are listed here (starting from v1.7.0).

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
