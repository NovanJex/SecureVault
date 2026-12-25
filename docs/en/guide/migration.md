---
description: Import passwords into SecureVault from Chrome, Edge, Firefox, Safari, 1Password, LastPass, Bitwarden, or KeePass. Export encrypted JSON backups or standard KeePass (.kdbx) files, migrate to a new PC, and restore local auto backups.
---

# Import, Export & Backups

Bring your existing passwords into SecureVault in minutes, and export to open standards whenever you want—your data is never locked into a single app.

## Importing from Browsers or Other Password Managers

Open **Settings → Import & Export → Import from Browser or Password Manager** and choose your exported file. SecureVault previews every detected entry before writing anything to your vault.

### Quick Export Paths

| Source | Format | Where to Export |
| --- | --- | --- |
| **Chrome** | `.csv` | Menu → Passwords and autofill → Google Password Manager → Settings → Export passwords |
| **Edge** | `.csv` | Settings → Profiles → Passwords → `…` next to Saved passwords → Export passwords |
| **Firefox** | `.csv` | Menu → Passwords → `…` (top right) → Export Logins |
| **Safari (macOS)** | `.csv` | Passwords app (or Safari Settings → Passwords) → File → Export All Passwords |
| **1Password / LastPass** | `.csv` | Use the desktop or web app's standard CSV export |
| **Bitwarden** | `.json` / `.csv` | Tools → Export Vault → choose **Unencrypted JSON** or CSV |
| **KeePass / KeePassXC** | `.kdbx` | Import your existing `.kdbx` file directly via the **KeePass (.kdbx)** option |

::: warning Delete Plaintext Exports Right After Importing
Browser `.csv` files and unencrypted `.json` exports store **every password in readable plaintext**. Once you verify your entries in SecureVault, delete the exported file immediately and **empty your Trash / Recycle Bin**.
:::

## Exporting Backups & Open Formats

Under **Settings → Import & Export**, you have two safe export options:

- **Encrypted JSON Backup (recommended for archives)**
  - Preserves all logins, folders, notes, 2FA secrets, and custom fields.
  - Encrypted with your master password (AES-256-GCM) and integrity-checked on restore.
- **KeePass Format (`.kdbx`)**
  - Exports a standard `.kdbx` database keeping groups, 2FA codes, and custom fields.
  - Opens directly in KeePass, KeePassXC, or SecureVault Mobile anytime.
- **Offline Emergency Recovery Kit**
  - Under **Settings → Import & Export → Offline Emergency Recovery Kit**, print a paper/PDF recovery sheet or save an offline HTML copy in one click.
  - Strictly zero-knowledge: never includes plaintext passwords—only your pre-filled WebDAV server URL (without password), 3-step recovery instructions, and handwritten blanks for your master password.

## Moving to a New Computer

Pick either method below to migrate in under 2 minutes:

### Option 1: Using WebDAV Sync (Fastest)

1. Click **Sync Now** on your old computer to make sure the latest vault is uploaded.
2. Install SecureVault on the new computer and enter the same WebDAV settings.
3. Pull and unlock with your existing master password.

### Option 2: Fully Offline (USB Drive / Local Transfer)

1. On your old computer, open **Settings → JSON Backup & Restore** and click **Export Backup**.
2. Copy the encrypted backup file to your new computer.
3. Install SecureVault on the new computer, open **Settings → Import Backup**, choose the file, and enter your master password.

## Automatic Local Backups

Even if you forget to back up manually, SecureVault protects your vault automatically:

- Whenever you save changes (and at least 10 minutes have passed since the last snapshot), an encrypted local backup is created automatically.
- Up to **5 recent snapshots** are kept in rotation.
- To roll back an accidental change, open **Settings → Local Auto Backups → View Backups** and restore any earlier point in one click.
