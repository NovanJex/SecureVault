---
description: "How SecureVault protects your credentials: local AES-256-GCM encryption, Argon2id key derivation, zero cloud lock-in, strict offline network boundaries, threat model, and private vulnerability reporting."
---

# Security & Privacy

SecureVault is a **local-first, zero-knowledge**, open-source password manager. It works completely offline and requires no account registration.

## How Your Data Is Protected

- **Local encryption**: All logins, passwords, notes, and 2FA secrets are encrypted locally on your computer with **AES-256-GCM** before touching disk. Encryption keys are derived from your master password using **Argon2id** (64 MiB), with backwards compatibility for PBKDF2-SHA256.
- **Master password never stored or sent**: Your master password is never saved to disk or uploaded anywhere. Unlocked secrets are cleared from memory when you lock the vault or when auto-lock triggers.
- **Safe writes & rotating backups**: Every save writes to a temporary file with restricted permissions and flushes to disk before replacing the vault file, protecting against power-loss corruption. Up to 5 encrypted local backups are kept automatically.
- **Encrypted-only cloud sync**: When you opt into WebDAV sync, only the locally encrypted vault file is uploaded to your own cloud drive or NAS. Without your master password, the file cannot be read.

## Network Activity & Privacy

SecureVault has no proprietary cloud servers—**no ads, no analytics, and no telemetry**. The app only makes network requests in two cases:

1. **Update checks**: On launch or when you click "Check for Updates", it checks GitHub Releases for a newer version (no personal or vault data is sent).
2. **User-configured WebDAV sync**: Connects solely to the WebDAV server you configure to sync your encrypted vault file.

Every core feature works completely offline.

## Security Boundaries

To be transparent, the following are outside the protection boundary of any local password manager:

- **A compromised operating system**: Keyloggers, rootkits, or malware running with administrator privileges on the host machine.
- **Weak or reused master passwords**: Encryption strength depends on choosing a strong, unique master password.
- **Forgotten master password**: By design, neither the app nor its maintainers can recover or reset a forgotten master password.

## Open Source & Vulnerability Reporting

All source code and release build workflows are public on GitHub. If you discover a security vulnerability, **please do not report it in a public GitHub Issue**. Contact us privately (we respond within 72 hours):

- **Email**: `NovanJex@gmail.com` with subject `[Security] SecureVault - <brief summary>`
- **Private Advisory**: [GitHub Security Advisories](https://github.com/NovanJex/SecureVault/security/advisories/new)
