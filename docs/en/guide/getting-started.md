---
description: "Get started with SecureVault Desktop: manage logins and built-in 2FA (TOTP & Steam Guard) codes, generate strong passwords, run offline security audits, load the local browser extension, and configure auto-lock."
---

# Getting Started & Daily Features

Once your vault is created, here is a quick tour of the everyday tools built into SecureVault Desktop.

## Logins & Built-In 2FA Codes

Click **+ New Item** in the top-left corner to save a login, card, secure note, or recovery info. Organize entries with custom folders and star your most-used accounts for quick access.

### Adding 2FA Verification Codes (TOTP & Steam Guard)

Keep one-time codes right alongside your passwords instead of reaching for your phone every time:

1. When turning on two-factor authentication on a website, copy the setup **Secret Key** or `otpauth://` URI.
2. Paste it into the **2FA (TOTP)** field of the matching entry in SecureVault and save.
3. The entry now displays a live 6-digit code refreshing every 30 seconds (including Steam Guard support)—click to copy.

::: tip Mistake-Proof Editing
Every time you update a password, SecureVault keeps the last **5 previous passwords** under **Password History** inside that entry. Deleted items move to **Trash** first so you can restore them anytime before emptying.
:::

## Smart Password Generator

The safest habit online is giving every site a **unique random password**. Open **Password Generator** from the sidebar:

- Customize length (16+ characters recommended) and toggle uppercase letters, numbers, and symbols.
- Switch to **Passphrase** mode when you want a strong password that is easier to type by hand.
- Copy in one click; recently generated passwords are kept in temporary history so nothing is lost before you hit save.

## Password Security Audit

Open **Security Audit** in the sidebar to run a **100% offline** check across your entire vault:

- **Weak passwords**: Highlights short or predictable passwords.
- **Reused passwords**: Flags accounts sharing the same password across sites.
- **Aged passwords**: Surfaces entries that have not been updated in over 365 days.

Click any flagged item to update it right away, or export an audit summary for your own records.

## Browser Extension Autofill

SecureVault builds a local browser extension package right inside the app—no third-party store dependency required:

1. Open **Browser Extension** in the sidebar and click **Download Extension (.zip)**. The page also includes step-by-step loading tips for Chrome, Edge, Brave, and Firefox.
2. Unzip it into a permanent folder (**keep this folder on disk**).
3. For Chrome or Edge, open `chrome://extensions` (`edge://extensions` on Edge) and enable **Developer mode**.
4. Click **Load unpacked** and select the extracted folder.

## Auto-Lock & Helpful Shortcuts

- **Auto-lock & clipboard protection**: Configure an inactivity timeout (e.g., 5 or 15 minutes) under **Settings → Auto-Lock** to lock automatically and clear unlocked memory when you step away. Copied passwords are **cleared from the clipboard automatically after 15 seconds** (and immediately on lock), or click **Lock Vault** in the bottom-left corner anytime.
- **Cross-platform keyboard shortcuts** (adapts to macOS `⌘` and Windows / Linux / HarmonyOS PC `Ctrl`):
  - `⌘/Ctrl + K`: Focus top search bar
  - `⌘/Ctrl + N`: Create a new entry
  - `⌘/Ctrl + L`: Lock the vault immediately
  - `↑ / ↓ / Enter`: Navigate the entry list and open details
  - `⌘/Ctrl + Shift + C` / `U`: Copy password / username from the detail view
  - `Esc`: Step back cleanly—closing dialogs first, then exiting edit mode or returning to the list
- **Instant search**: Filter entries by title, username, website URL, or notes right from the top bar.
