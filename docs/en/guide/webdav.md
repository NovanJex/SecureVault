---
description: Configure encrypted WebDAV sync for SecureVault Desktop using Jianguoyun, Nextcloud, or Synology NAS. Sync seamlessly with SecureVault Mobile, resolve offline conflicts, and troubleshoot 401/404 errors.
---

# WebDAV Cloud Sync

SecureVault does not operate a proprietary cloud server and requires no account signup. To sync across **multiple computers** or between **desktop and mobile**, connect your own WebDAV-compatible cloud drive or private NAS.

## Can My Cloud Provider Read My Passwords?

**No.** Before anything leaves your computer, SecureVault encrypts your vault locally using your master password (AES-256-GCM). Only the encrypted `vault.enc` file is uploaded over HTTPS—even if your cloud storage account were compromised, the file cannot be read without your master password.

## Option 1: Sync with Jianguoyun (Free & Easy)

1. Sign in to [Jianguoyun Web](https://www.jianguoyun.com/) and go to **Account Info → Security → Third-Party App Management**.
2. Click **Add App**, enter a label (e.g., `SecureVault`), and click **Generate Password**.
3. **Copy the generated app password** (it is shown only once; do not use your regular Jianguoyun login password).
4. In SecureVault Desktop, open **Settings → WebDAV Cloud Sync**, choose the **Jianguoyun** preset, and fill in:
   - **Server URL**: `https://dav.jianguoyun.com/dav/SecureVault/`
   - **Username**: Your Jianguoyun email address
   - **App Password**: The app-specific password from step 3
5. Click **Test Connection**, save your settings, and optionally enable **Auto Sync**.

::: tip Create the Target Folder First
Creating a `SecureVault` folder in your cloud drive root before clicking **Test Connection** prevents `404` errors on some WebDAV providers.
:::

## Option 2: Nextcloud, Synology NAS & Custom WebDAV

| Provider | Example Server URL | Notes |
| --- | --- | --- |
| **Nextcloud** | `https://your-domain/remote.php/dav/files/username/SecureVault/` | Generate a dedicated app password in Nextcloud Security settings |
| **Synology NAS** | `https://your-host:5006/SecureVault/` | Enable WebDAV Server in Package Center; use HTTPS port `5006` |
| **Generic WebDAV** | `https://your-server/path/` | End with `/`; SecureVault reads and writes `vault.enc` inside it |

## Syncing with Mobile Devices

SecureVault Mobile (HarmonyOS, Android, and iOS) uses the exact same encrypted vault format:

1. Enter the **same WebDAV URL, username, and app password** in the mobile app.
2. Unlock with the **same master password**.
3. Edits made on desktop or mobile now sync seamlessly in both directions.

::: warning Keep Master Passwords Matching
If you change your master password on one device and sync to WebDAV, other devices will need the **new master password** after pulling the updated vault.
:::

## Handling Simultaneous Offline Edits

If your desktop and mobile device (or multiple computers) edit the vault offline at the same time, SecureVault **never silently overwrites either copy**—it runs **entry-level smart merge**:

- **Different entries edited → Automatic lossless merge**: If you edited entry A on desktop and entry B on mobile, both changes are merged automatically and synced back; permanently deleted entries are tracked via tombstones so they never resurrect.
- **Same entry edited on both sides → Per-item diff resolution**: Only genuinely conflicting entries trigger a side-by-side diff modal (with field highlights, password reveal toggle, and per-item or batch choices), and **any overwritten password is automatically saved to Password History** so nothing is ever lost.
- **Advanced override**: Full-vault **Keep Local** / **Use Remote** fallbacks remain available under the conflict modal's advanced options when needed.

## Troubleshooting Common Errors

| Issue | Likely Cause | Fix |
| --- | --- | --- |
| **401 Unauthorized** | Used account login password instead of an app password, or extra spaces in username | Generate a fresh app-specific password and re-enter credentials |
| **404 Not Found** | The target subfolder (e.g., `SecureVault`) does not exist yet | Create the folder in your cloud drive first, then test again |
| **Wrong Master Password after sync** | Remote file was encrypted with a different master password | Unlock using the master password used when that file was uploaded |
| **Changes not uploaded immediately** | Rapid edits are batched before auto-syncing | Click **Sync Now** anytime to trigger an immediate sync |
