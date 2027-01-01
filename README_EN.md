<p align="center">
  <img src="screenshots/hero-en.png" alt="Local by Default, Secrets Stay Yours" width="840" />
</p>

<h1 align="center">SecureVault</h1>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.10.1-blue.svg" alt="version" />
  <img src="https://img.shields.io/badge/Tauri-v2-FFC131?logo=tauri" alt="Tauri" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react" alt="React" />
  <img src="https://img.shields.io/badge/Rust-🦀-orange?logo=rust" alt="Rust" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="license" />
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20HarmonyOS%20PC-lightgrey" alt="platform" />
</p>

<p align="center">
  <b>Zero-knowledge · Local-first · Cross-platform desktop password manager</b>
</p>

<p align="center">
  Built with <b>Tauri v2 + React 19 + Rust</b> — a local-first password manager with <b>AES-256-GCM</b> encryption, <b>Argon2id / PBKDF2</b>, <b>KeePass (KDBX)</b> import/export, <b>TOTP</b> and encrypted <b>WebDAV</b> sync. All cryptographic operations run in the Rust backend; your data stays local by default; the app connects only for sync or its startup update check, and sync transfers encrypted data only.
</p>

<p align="center">
  🌐 <a href="https://novanjex.github.io/SecureVault/en/">Official Website &amp; Docs</a>
  &nbsp;·&nbsp;
  📖 <a href="README.md">中文文档</a>
  &nbsp;·&nbsp;
  📱 <a href="https://github.com/NovanJex/SecureVault-Mobile">Mobile Repository</a>
</p>

---

## 📥 Download

Get the latest version from [Releases](https://github.com/NovanJex/SecureVault/releases):

| Platform | Installer | Portable |
| --- | --- | --- |
| Windows | `SecureVault_vX.X.X_Windows_x64-setup.exe` | `SecureVault_vX.X.X_Windows_Portable.zip` (extract and run) |
| macOS | `SecureVault_vX.X.X_macOS_universal.dmg` (Intel + Apple Silicon) | Drag to Applications |
| Linux | `SecureVault-X.X.X-x86_64.AppImage` | `chmod +x` and run |
| HarmonyOS PC | `SecureVault_vX.X.X_HarmonyOS_PC_Unsigned.hap` | Sign and deploy via DevEco Studio or sideload tool |

> 📦 Additional formats: Windows also ships `_Windows_x64_zh-CN.msi`; Linux also provides `.deb` and `.rpm` packages (names without the `v` prefix).

> 🍎 **macOS tip**: Drag SecureVault.app into the Applications folder before launching — running it straight from the mounted DMG triggers a security prompt on every launch. If macOS says the developer cannot be verified, allow it under System Settings → Privacy & Security, or run `xattr -cr /Applications/SecureVault.app` and reopen.
>
> 🐧 **Linux tip**: Older distros (Ubuntu 20.04-): `sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev`. Newer distros (Ubuntu 24.04+) missing libfuse2: run `./SecureVault-X.X.X-x86_64.AppImage --appimage-extract-and-run`.
>
> 🟢 **Portable**: Extract the ZIP, open the `SecureVault` folder, and run `SecureVault_vX.X.X_Windows_Portable.exe` directly — no installation required.

---

## 🔄 Sync with Mobile

The mobile app is now available for HarmonyOS NEXT / Android / iOS: [download from Mobile Releases](https://github.com/NovanJex/SecureVault-Mobile/releases).

Both apps share the same data format: enter the **same HTTPS WebDAV URL and the same master password** on phone and desktop for two-way encrypted sync, or move data offline via encrypted `.json` backups / KeePass `.kdbx` files.

---

## 📷 Screenshots

<p align="center">
  <img src="screenshots/securevault-main-en.png" alt="Credential detail: login info, TOTP code and password strength" width="800" />
  <br />
  <sub><b>Credential Detail</b> — Login info, built-in TOTP 2FA codes, custom fields, and password strength</sub>
</p>

<details>
<summary><b>More screenshots (Security Audit · Settings Center · In-App Update)</b></summary>

<p align="center">
  <img src="screenshots/securevault-audit-en.png" alt="Security audit: score, weak, reused and aging passwords" width="780" />
  <br />
  <sub><b>Security Audit</b> — Health score, weak / reused / aged / breached password checks and one-click fix</sub>
</p>

<p align="center">
  <img src="screenshots/securevault-settings-en.png" alt="Settings center: WebDAV encrypted sync, local auto backups and multi-format import/export" width="780" />
  <br />
  <sub><b>Settings Center</b> — Encrypted WebDAV sync, local auto backups, KeePass KDBX and browser import/export</sub>
</p>

<p align="center">
  <img src="screenshots/securevault-update-en.png" alt="In-app update: minisign verification and one-click install" width="780" />
  <br />
  <sub><b>In-App Update</b> — Startup update check, minisign signature verification, and one-click install</sub>
</p>

</details>

---

## 🔒 Security Architecture

| Layer | Algorithm | Description |
| --- | --- | --- |
| Key Derivation | **Argon2id** (64MB) / **PBKDF2-SHA256** (100K iter) | Dual KDF, user-selectable, GPU/ASIC resistant |
| Data Encryption | **AES-256-GCM** | Random 12-byte nonce, authenticated encryption, tamper-proof |
| File I/O | Atomic write (`0600` temp + `sync_all` + rename) | Prevents corruption on unexpected shutdown and restricts file access |
| Memory Hygiene | **Zeroizing** buffers | Derived keys and decrypted plaintext are wiped on drop |
| Integrity | **SHA-256** checksum | Verified on every backup import |
| Sync Transport | HTTPS (Basic Auth) | Only locally encrypted ciphertext is uploaded — the WebDAV server cannot read it |
| Master Password | Never stored or uploaded | Keys are derived from it; losing it means the vault cannot be recovered |
| Storage | OS app data directory | `%LOCALAPPDATA%` (Windows) / `Application Support` (macOS) / `~/.local/share` (Linux) / HarmonyOS app sandbox |

---

## ✨ Features

### 🔐 Vault Management

- **4 credential types** — Login / Card / Secure Note / Identity
- **Folder organization** — custom folders with rename/delete
- **Star favorites** — quick access to important items
- **Password history** — keeps the last 5 replaced passwords; view / copy / restore anytime
- **Trash** — deleted items can be restored; permanent erase requires confirmation
- **Recent-use sorting** — recently opened or copied items first
- **TOTP 2FA codes** — built-in authenticator (Base32 secrets, 80-bit & Steam Guard compatible), one-click copy
- **Custom fields & expiry reminders** — add custom fields to any item, with expiry reminders and expired markers
- **Auto-lock** — configurable idle timeout, sensitive data wiped from memory on lock
- **Desktop keyboard shortcuts** — adapts to macOS (`⌘`) and Windows / Linux / HarmonyOS PC (`Ctrl`): `⌘/Ctrl + K` search, `⌘/Ctrl + N` new item, `⌘/Ctrl + L` lock, `↑ / ↓ / Enter` list navigation, `⌘/Ctrl + Shift + C / U` copy password / username

### 🧬 Encryption & Backup

- **Dual KDF** — Argon2id (default, recommended) or PBKDF2-SHA256
- **Encrypted export** — AES-256-GCM backup with SHA-256 checksum
- **Smart import** — merge or overwrite strategies, automatic integrity verification
- **External password import** — Chrome/Edge/Firefox/Safari/1Password/LastPass/Bitwarden CSV or JSON files
- **KeePass interop** — one-click KDBX export/import, seamless migration with KeePass / KeePassXC ecosystem
- **Offline Emergency Recovery Kit** — printable PDF / offline HTML recovery sheet with zero plaintext passwords, pre-filled WebDAV URL and recovery steps

### 🔍 Security Audit

- **Weak password detection** — Shannon entropy estimation
- **Reuse collision** — cross-service password reuse detection
- **Password aging** — detects passwords not updated in over 365 days
- **Compromised check** — matches against known leaked password patterns
- **One-click fix** — auto-generate strong replacement passwords
- **Expired credentials** — summarizes expired and expiring items
- **Report export** — one-click CSV health report (Excel-friendly, no plaintext passwords)

### 🎲 Password Generator

- **Random mode** — configurable length, character sets, exclude ambiguous chars
- **Passphrase mode** — BIP39 2048-word standard, customizable separator, capitalization
- **Entropy meter** — real-time entropy estimation with crack time projection
- **History cache** — last generated passwords with one-click copy

### 🌐 Internationalization & Updates

- **Multi-language UI** — follows the system locale (Chinese, English fallback)
- **In-app updates** (Windows / macOS) — checks at startup with a NEW badge, manual check in Settings, minisign verification, download/install and relaunch
- **AppImage auto-update** — ships `.upd_info` + `.zsync` for AppImageUpdate
- **Encrypted WebDAV sync & entry-level smart merge** — built-in WebDAV client (Nutstore / NAS / Nextcloud); uploads ciphertext only (zero-knowledge server), with 3-way/2-way entry-level merge, delete tombstones, per-entry conflict resolution, and automatic `passwordHistory` preservation
- **Local auto backups** — keeps the 5 most recent backups on every save (at least 10 minutes apart), viewable and restorable from Settings
- **Browser extension package** — one-click Manifest V3 extension ZIP with session unlock and an online simulator, plus copyable encrypted sync data
- **Multilingual extension template** — generated browser extension follows the UI language (Chinese / English)
- **About & privacy** — built-in About dialog with privacy policy, security notes, open-source licenses and feedback channels

---

## ⌨️ Shortcuts

| Action | How |
| --- | --- |
| Create credential | Click **New Credential** in the sidebar |
| Toggle password visibility | Click the 👁 button on any password field |
| Copy to clipboard | Hover any field — copy button appears |
| Lock vault | Click **Lock Vault Now** in the sidebar footer |

---

## 🛠️ Tech Stack

| Technology | Usage |
| --- | --- |
| `Tauri v2` | Windows / macOS / Linux desktop shell — lightweight, native performance |
| `ArkTS / ArkWeb + C++ NAPI` | HarmonyOS PC native shell — 1:1 desktop UI bridged asynchronously to Rust core |
| `Rust` | Shared cross-platform core `src-core` (Argon2id, PBKDF2, AES-256-GCM, KDBX, TOTP, WebDAV) |
| `React 19` | UI rendering layer |
| `TypeScript` | Type-safe frontend logic |
| `Tailwind CSS v4` | Utility-first styling |
| `motion` | Animations and transitions |
| `lucide-react` | Icon library |
| `Vite 6` | Frontend bundler |

---

## 📁 Project Structure

```text
src/
├── components/          # 16 UI components
│   ├── LockScreen.tsx            # vault lock / master password creation
│   ├── CredentialDetail.tsx      # credential detail view (with password history)
│   ├── PasswordGenerator.tsx     # password & passphrase generator
│   ├── SecurityAudit.tsx         # security audit dashboard (with report export)
│   ├── SplashScreen.tsx          # startup splash animation
│   ├── WebDavCard.tsx            # WebDAV cloud sync configuration
│   ├── LocalBackupCard.tsx       # local auto-backup entry
│   ├── VaultBackupModal.tsx      # backup list and restore
│   ├── AboutModal.tsx            # about / privacy / security
│   ├── UpdateModal / UpToDateModal   # in-app updates
│   └── BrowserExtensionHub / BrowserImportPreview / DatePicker / DeleteConfirmModal / ImportPasswordModal
├── hooks/               # 4 custom React hooks
│   ├── useVault.ts               # encryption, CRUD, auto-save
│   ├── useWebDavSync.ts          # WebDAV sync and auto-sync
│   ├── usePasswordGenerator.ts   # generation logic
│   └── useSecurityAudit.ts       # audit calculation
├── utils/               # 11 utility modules
│   ├── platformBridge.ts         # cross-platform bridge (Tauri IPC / HarmonyOS ArkWeb)
│   ├── tauriBridge.ts            # unified backend wrapper
│   ├── webdavSyncLogic.ts        # pure WebDAV sync decision logic (+ unit tests)
│   ├── vaultStorage.ts           # encrypted storage operations
│   ├── browserImport.ts          # Chrome/1Password/LastPass/Bitwarden import
│   ├── kdbxImport.ts             # KeePass KDBX import
│   ├── extensionGenerator.ts     # browser extension packaging
│   ├── webdavUrl.ts              # WebDAV URL normalization
│   ├── otp.ts                    # TOTP secret parsing
│   ├── dateUtils.ts              # date & expiry helpers
│   └── wordlist.ts               # BIP39 2048 English word list
├── i18n.ts              # UI internationalization (zh/en dictionary + backend error localization)
├── types.ts             # type definitions
├── App.tsx              # main application component
├── main.tsx             # entry point
└── index.css            # global styles & animations
src-core/
├── src/lib.rs           # shared Rust core crate (crypto/storage/KDBX/TOTP/WebDAV/C-FFI)
└── Cargo.toml           # core crate dependencies (cdylib + rlib)
src-tauri/
├── src/main.rs          # Windows / macOS / Linux Tauri shell (thin wrapper)
├── Cargo.toml           # Tauri shell dependencies
├── capabilities/        # least-privilege Tauri permissions
└── icons/               # application icons (PNG, ICO, ICNS)
src-harmonyos/
└── entry/               # HarmonyOS PC native shell (ArkWeb + async C++ NAPI)
```

---

## 🚀 Build from Source

### Prerequisites

- **Node.js** 20+
- **Rust** (via [rustup](https://rustup.rs))
- **Windows**: [Visual Studio C++ Build Tools](https://visualstudio.microsoft.com/downloads/#build-tools-for-visual-studio-2022) & WebView2 (pre-installed on Win10/11)
- **macOS**: Xcode Command Line Tools (`xcode-select --install`)
- **Linux**: WebKitGTK & GTK3 dev packages (Ubuntu/Debian: `sudo apt install libwebkit2gtk-4.1-dev build-essential libssl-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev`)
- **HarmonyOS PC**: DevEco Studio / HarmonyOS SDK (`ohpm`, `hvigorw`, `aarch64-unknown-linux-ohos` Rust target), or build `.hap` via GitHub Actions CI

### Development (Windows / macOS / Linux)

```bash
# Install dependencies
npm install

# Launch Tauri desktop dev mode (hot reload)
npm run tauri dev

# TypeScript type check & unit tests
npm run typecheck
node --test src/utils/shortcuts.test.ts src/utils/webdavSyncLogic.test.ts

# Rust core unit tests & Tauri check
cargo test --lib --manifest-path src-core/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
```

### Production Build

```bash
npm run tauri build
```

Output bundles are written under `src-tauri/target/release/bundle/` per platform (Windows: `nsis/`, `msi/`; macOS: `dmg/`, `macos/`; Linux: `appimage/`, `deb/`, `rpm/`). For HarmonyOS PC build steps, see [.github/workflows/publish.yml](.github/workflows/publish.yml).

---

## 📝 Version History

| Version | Date | Notes |
| --- | --- | --- |
| `v1.10.1` | 2027-01-01 | New Year 2027 security & stability release: KDBX 64 MiB Argon2id fix & `otpauth://` preservation, UTF-8 panic fixes, WebDAV sync/email-path/redirect & merge fixes, HarmonyOS PC shell hardening, confirm master password, and desktop UX polish |
| `v1.10.0` | 2026-12-25 | Added WebDAV entry-level smart merge (1:1 mobile alignment), cross-platform desktop keyboard shortcuts, and Offline Emergency Recovery Kit; refined About/Update modals & bilingual release layout; frontend code-splitting & dependency security updates |
| `v1.9.0` | 2026-12-16 | Added native HarmonyOS PC support and shared Rust core crate; memory zeroization, `0600` atomic writes, WebDAV sync safety, least-privilege capabilities, and browser import fixes |
| `v1.8.5` | 2026-12-05 | Fixed About and other overlays remaining on the unlock screen after an auto-lock |
| `v1.8.4` | 2026-12-05 | Escape navigation and input styling, splash icon alignment, docs/privacy wording fixes, dependency security updates |
| `v1.8.3` | 2026-12-03 | Startup update check no longer throttled to 24 hours; reopen the app after a release to see it |
| `v1.8.2` | 2026-12-03 | Security hardening and data-integrity fixes, import compatibility, background-thread and UX improvements; completed package metadata |
| `v1.8.1` | 2026-12-03 | Redesigned settings center and About dialog, WebDAV UX improvements, new create/unlock/splash screens, per-mode generator history, Steam Guard codes, KeePass field fidelity |
| `v1.8.0` | 2026-11-11 | WebDAV in-app sync, local auto backups, password aging; removed custom data directory (replaced by WebDAV sync) |
| `v1.7.1` | 2026-11-04 | In-app update dialog, startup update check with NEW badge, up-to-date dialog, leaner release assets, README screenshots |
| `v1.7.0` | 2026-10-31 | Custom data directory, in-app updates, multilingual extension template, bilingual release notes, localized backend errors |
| `v1.6.0` | 2026-10-23 | Password history, trash, recent-use sorting, security reports, AppImage auto-updates |
| `v1.5.5` | 2026-10-09 | Multi-language UI (follows system locale, English fallback) |
| `v1.5.4` | 2026-10-08 | Linux AppImage sandbox fix, naming convention |
| `v1.5.3` | 2026-09-19 | Session-persistent extension unlock, Chinese docs |
| `v1.5.2` | 2026-09-16 | TOTP 80-bit key support, macOS universal binary |
| `v1.5.1` | 2026-09-10 | TOTP fixes, KDBX field mapping fixes, expiry semantics |
| `v1.5.0` | 2026-08-27 | TOTP 2FA codes, custom fields, expiry reminders |
| `v1.4.1` | 2026-08-16 | Sidebar alignment, CI publish fixes |
| `v1.4.0` | 2026-08-12 | KeePass KDBX import/export, centered window |
| `v1.3.1` | 2026-08-08 | Import labels update, README additions |
| `v1.3.0` | 2026-08-08 | Browser import phase 2 (1Password/LastPass/Bitwarden/Safari), sidebar polish |
| `v1.2.0` | 2026-08-07 | Browser password import, change master password, settings restructure |
| `v1.1.1` | 2026-08-04 | macOS codesign fix, README storage path correction |
| `v1.1.0` | 2026-08-02 | Browser extension hub, Argon2id extension support, portable fixes, backup kdf |
| `v1.0.0` | 2026-07-23 | Initial release — full vault, dual KDF, audit, generator |

> See [CHANGELOG_EN.md](CHANGELOG_EN.md) for details.

---

## 🤝 Contributing

Issues and pull requests are welcome. For major changes, please open an issue first to discuss.

> See [CONTRIBUTING.md](CONTRIBUTING.md) for details.

## 📄 License

[MIT License](LICENSE) © 2026 SecureVault — free to use, modify, and distribute.

---

## ⭐ Star History

If you find this project useful, please give it a star ⭐ to support it!

[![Star History Chart](https://api.star-history.com/chart?repos=NovanJex/SecureVault&type=date&legend=top-left&sealed_token=j-LP3Za1NF8uKv185Fk0HBfPRc1PkHa9KUMjzBEP4Al0DVFhbdBeUH2NVxayGNNd6kfaJ2-lAWwOajpp6CKR7vSM65nCkHcZVdRZ8xxeSojCHc-qDr9YgIRcNS4rniOjXNp9jJlQiSgtqegMsX-s__iGMwSNxkaD7wJF0ySfbGL-sOxNMVjQaglHRGgd)](https://www.star-history.com/?repos=NovanJex%2FSecureVault&type=date&legend=top-left)
