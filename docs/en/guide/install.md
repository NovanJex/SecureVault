---
description: Step-by-step installation guide for SecureVault Desktop on Windows (.exe, portable .zip, .msi), macOS Universal (.dmg), Linux (AppImage, .deb, .rpm), and HarmonyOS PC, including first-launch security prompts and local vault paths.
---

# Installation & First Launch

Direct download links for every platform are available on the [home page](/en/#download). Once installed, SecureVault works completely offline with no account signup required.

## Windows

Choose the package format that fits how you work:

| Format | Best For | Highlights |
| --- | --- | --- |
| **Installer (`.exe`)** | Most Windows PCs (recommended) | Guided setup with built-in one-click online updates |
| **Portable (`.zip`)** | Zero-install or no admin rights | Extract and run directly without system installation (vault data stays in your PC's app data folder) |
| **MSI Package (`.msi`)** | Standard Windows Installer workflows | Clean install and uninstall via Windows Installer |

### Running the Portable Edition

1. Extract the `.zip` archive to a regular folder (**do not double-click inside the compressed preview window**).
2. Open the extracted folder and launch `SecureVault_vX.X.X_Windows_Portable.exe`.

::: tip Seeing a Windows SmartScreen prompt?
Because this free open-source project does not purchase a commercial EV code-signing certificate, Windows may show "Windows protected your PC" on first launch. Click **More info → Run anyway**. Every official release binary is built automatically by GitHub Actions from public source code.
:::

## macOS

Download the **Universal (`.dmg`)** installer—one build supports both Apple Silicon (M1–M4) and Intel Macs natively.

1. Double-click the downloaded `.dmg` file.
2. Drag **SecureVault** into the **Applications** folder and wait for the copy to finish.
3. Launch SecureVault from **Applications** or Spotlight (**do not run directly from the mounted disk image**).

### "Unidentified Developer" or "App is Damaged" on First Open?

Free open-source builds are not notarized through a paid Apple Developer account, so macOS Gatekeeper may block the first launch. Allow it with either option:

- **Option 1 (System Settings)**: Open **System Settings → Privacy & Security**, scroll down to the SecureVault notice, and click **Open Anyway**.
- **Option 2 (Terminal, instant)**: Open **Terminal**, run the command below, and launch the app again:

```bash
xattr -cr /Applications/SecureVault.app
```

## Linux

- **AppImage (recommended, universal)**: Make the file executable and run it directly. Built-in update metadata supports incremental updates via AppImageUpdate:

```bash
chmod +x SecureVault-X.X.X-x86_64.AppImage
./SecureVault-X.X.X-x86_64.AppImage
```

::: info Missing `libfuse2` on Ubuntu 24.04 or newer?
Run with `--appimage-extract-and-run`—no extra system packages required:

```bash
./SecureVault-X.X.X-x86_64.AppImage --appimage-extract-and-run
```
:::

- **Debian / Ubuntu (`.deb`)**: `sudo apt install ./SecureVault_X.X.X_amd64.deb`
- **Fedora / RHEL (`.rpm`)**: `sudo dnf install ./SecureVault-X.X.X-1.x86_64.rpm`

## HarmonyOS PC

1. Download `SecureVault_vX.X.X_HarmonyOS_PC_Unsigned.hap` from the home page.
2. Sign and install it with your personal debug certificate using DevEco Studio or a HarmonyOS sideloading tool.
3. The vault format is 100% compatible with Windows, macOS, Linux, and SecureVault Mobile.

## First Launch & Creating Your Master Password

The first time you open SecureVault, you will create a **Master Password**—the single key that unlocks your encrypted vault.

::: warning Remember Your Master Password
SecureVault uses zero-knowledge local encryption. **Your master password is never stored on disk or sent to any server.** If you forget it, neither the app nor its developers can reset or recover your vault.

Use a memorable passphrase of 12+ characters (for example, 3–4 unrelated words with numbers and symbols) and write a paper backup stored in a safe place—you can also print a blank recovery sheet anytime under **Settings → Import & Export → Offline Emergency Recovery Kit**.
:::

## In-App Updates

The Windows installer and macOS versions support **in-app online updates**:

- SecureVault checks for new releases on launch and shows a subtle badge when an update is ready.
- You can also check manually anytime under **Settings → Software Update**.
- Updating only replaces the app binary—**your encrypted vault and WebDAV sync settings stay untouched**.

## Local Data Location

Your encrypted vault and automatic local backups are stored in your operating system's standard app data directory:

| Platform | Default Directory |
| --- | --- |
| Windows | `%APPDATA%\com.securevault.desktop` |
| macOS | `~/Library/Application Support/com.securevault.desktop` |
| Linux | `~/.local/share/com.securevault.desktop` |
| HarmonyOS PC | App local sandbox directory |
