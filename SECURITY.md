# Security Policy / 安全策略

## Supported Versions / 支持的版本

Only the latest minor release series receives security updates.

仅最新次版本系列提供安全更新：

| Version | Supported |
| ------- | --------- |
| 1.10.x   | ✅ Yes    |
| < 1.10.0 | ❌ No     |

## Reporting a Vulnerability / 报告安全漏洞

**Please do not report security vulnerabilities through public GitHub Issues.**

**请勿通过公开的 GitHub Issue 提交安全漏洞。**

If you discover a security issue (such as cryptographic weaknesses, key/plaintext leakage, backup/sync bypasses, or browser extension vulnerabilities), please report it privately using either of the following channels:

1. **GitHub Private Vulnerability Reporting** (Recommended): Open a private advisory under the repository's **Security → Advisories → Report a vulnerability** page.
2. **Email**: Send details to `NovanJex@gmail.com` with the subject `[Security] SecureVault - <brief summary>`.

Please include:
- A clear description of the vulnerability and its potential impact
- Steps to reproduce or a proof-of-concept
- Affected version(s) and operating system

We will acknowledge receipt within **72 hours** and work with you on a coordinated fix and disclosure timeline.

## Security Model & Scope / 安全模型与范围

SecureVault is a local-first, zero-knowledge password manager:
- Vault data is encrypted locally with **AES-256-GCM** using keys derived via **Argon2id** (64 MiB) or **PBKDF2-SHA256** (100,000 iterations).
- The master password is never stored or transmitted; only encrypted ciphertext is uploaded when WebDAV sync is enabled.

### Out of Scope / 不在保护范围内
- A compromised host operating system (keyloggers, rootkits, memory dumpers with administrator privileges)
- Weak or reused master passwords chosen by the user
- Recovery of a forgotten master password (by design, data cannot be decrypted without it)
