---
description: "Frequently asked questions about SecureVault Desktop: master password recovery, macOS Gatekeeper and Windows SmartScreen prompts, offline usage, syncing with SecureVault Mobile, and MIT open-source licensing."
---

# Frequently Asked Questions

Answers to the most common questions about installation, syncing, security, and everyday use.

## Master Password & Security

### Can I recover a forgotten master password?

**No.** SecureVault uses zero-knowledge local encryption—your master password is never saved to disk or uploaded anywhere. Neither the app nor its developers can reset or decrypt your vault without it.

::: warning Practical Tip
Right after creating your master password, write it down on paper and keep it in a secure physical spot at home (you can also print a blank template under **Settings → Import & Export → Offline Emergency Recovery Kit**) rather than storing a screenshot in your photo library or chat apps.
:::

### What happens to cloud sync and old backups if I change my master password?

- **WebDAV Sync**: After saving your new master password under **Settings → Change Master Password**, click **Sync Now** once. Your remote file is re-encrypted with the new password, and other devices will use the **new password** after syncing.
- **Older Exports**: Previously exported backup files remain encrypted with the password active at the time of export. Export a fresh backup after changing your master password.

### Can I recover a password I edited by mistake or an item I deleted?

- **Old passwords**: Open the entry and expand **Password History**—SecureVault automatically keeps the last **5 previous passwords** for one-click copy or restore.
- **Deleted entries**: Deleted items move to **Trash** first and can be restored anytime until you empty Trash.
- **Larger mistakes**: Use **Settings → Local Auto Backups** to restore an earlier full vault snapshot.

## Installation & OS Security Prompts

### Why does macOS say "Unidentified Developer" or "App is Damaged"?

Apple requires a paid annual Developer Program membership and notarization to suppress Gatekeeper warnings. SecureVault is a free, community-driven open-source project, and all official installers are built directly from public source code via GitHub Actions.

Follow [Installation & First Launch](/en/guide/install#macos) to allow it in **System Settings → Privacy & Security**, or run `xattr -cr /Applications/SecureVault.app` in Terminal.

### Why does Windows show "Windows protected your PC"?

For the same reason—free open-source builds do not carry a commercial EV code-signing certificate. Click **More info → Run anyway** in the SmartScreen prompt.

## Syncing, Mobile & Switching Devices

### Does Desktop sync with SecureVault Mobile?

**Yes, 100%.** SecureVault Mobile (HarmonyOS, Android, and iOS) shares the exact same encrypted vault format. You can sync or transfer via:

- WebDAV cloud sync using the same server URL and master password;
- Encrypted `.json` backup files offline;
- Standard KeePass (`.kdbx`) files offline.

### Does it work completely offline?

**Yes.** Viewing, editing, generating passwords, 2FA codes, and security audits all run 100% locally. Network access only happens when you configure WebDAV sync or when checking for app updates.

### How do I move my vault to a new computer?

If WebDAV sync is enabled, simply configure the same WebDAV server on the new computer and unlock with your master password. Otherwise, export an encrypted JSON backup from your old computer and import it on the new one. See [Moving to a New Computer](/en/guide/migration#moving-to-a-new-computer).

## Pricing, Privacy & Feedback

### Is SecureVault free? Will it ever become a paid subscription?

**Free and open source under the MIT License.** There are no subscriptions, no ads, and no telemetry—your data stays local and can be exported anytime with zero lock-in.

### Where should I report bugs or suggest features?

- **Bugs & feature requests**: Open an issue on [GitHub Issues](https://github.com/NovanJex/SecureVault/issues) with your OS and steps to reproduce.
- **Security vulnerabilities**: Please do not post publicly—use the private contact channels listed on [Security & Privacy](/en/guide/security#open-source-vulnerability-reporting).
