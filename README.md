<p align="center">
  <img src="screenshots/hero-zh.png" alt="数据留在本地，密码只属于你" width="840" />
</p>

<h1 align="center">锁匣 · SecureVault</h1>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.10.1-blue.svg" alt="version" />
  <img src="https://img.shields.io/badge/Tauri-v2-FFC131?logo=tauri" alt="Tauri" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react" alt="React" />
  <img src="https://img.shields.io/badge/Rust-🦀-orange?logo=rust" alt="Rust" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="license" />
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20HarmonyOS%20PC-lightgrey" alt="platform" />
</p>

<p align="center">
  <b>零知识 · 本地优先 · 跨平台桌面密码管理器</b>
</p>

<p align="center">
  基于 <b>Tauri v2 + React 19 + Rust</b> 构建的本地优先密码管理器：<b>AES-256-GCM</b> 加密、<b>Argon2id / PBKDF2</b>、<b>KeePass（.kdbx）</b>互通、<b>TOTP</b> 与 <b>WebDAV</b> 加密同步。数据默认 100% 本地存储；仅在同步或应用启动检查更新时联网，同步只传输加密数据。
</p>

<p align="center">
  🌐 <a href="https://novanjex.github.io/SecureVault/">官方网站与文档</a>
  &nbsp;·&nbsp;
  📖 <a href="README_EN.md">English Documentation</a>
  &nbsp;·&nbsp;
  📱 <a href="https://github.com/NovanJex/SecureVault-Mobile">移动端仓库</a>
</p>

---

## 📥 下载

前往 [Releases](https://github.com/NovanJex/SecureVault/releases) 页面下载最新版本：

| 平台 | 安装包 | 绿色免安装 |
| --- | --- | --- |
| Windows | `SecureVault_vX.X.X_Windows_x64-setup.exe` | `SecureVault_vX.X.X_Windows_Portable.zip`（解压即用） |
| macOS | `SecureVault_vX.X.X_macOS_universal.dmg`（Intel + M 系列通用） | 拖入 Applications 即可 |
| Linux | `SecureVault-X.X.X-x86_64.AppImage` | `chmod +x` 后直接运行 |
| HarmonyOS PC | `SecureVault_vX.X.X_HarmonyOS_PC_Unsigned.hap` | 需通过 DevEco Studio 或鸿蒙侧载工具自签安装 |

> 📦 附加格式：Windows 提供 `_Windows_x64_zh-CN.msi`（MSI 安装器）；Linux 提供 `.deb` 与 `.rpm` 包（文件名不含 `v` 前缀）。

> 🍎 **macOS 提示**：请先将 SecureVault.app 拖入「应用程序」文件夹再启动（直接从 DMG 挂载盘运行会导致每次启动都弹出安全授权）。如提示"无法验证开发者"，在「系统设置 → 隐私与安全性」点「仍要打开」，或终端执行 `xattr -cr /Applications/SecureVault.app` 后重新打开。
>
> 🐧 **Linux 提示**：老系统 (Ubuntu 20.04-) 需执行 `sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev`；新系统 (Ubuntu 24.04+) 如缺少 libfuse2，运行 `./SecureVault-X.X.X-x86_64.AppImage --appimage-extract-and-run` 即可。
>
> 🟢 **便携版提示**：解压 ZIP 后进入 `SecureVault` 文件夹，直接运行 `SecureVault_vX.X.X_Windows_Portable.exe` 即可，无需安装。

---

## 🔄 与移动端互通同步

移动端应用已发布，支持 HarmonyOS NEXT / Android / iOS：[前往移动端 Releases 下载](https://github.com/NovanJex/SecureVault-Mobile/releases)。

手机与桌面端数据格式 100% 互通：两端填写**相同的 HTTPS WebDAV 地址和相同主密码**，即可双向加密同步；也可以通过加密 `.json` 备份或 KeePass `.kdbx` 文件离线互导。

---

## 📷 界面预览

<p align="center">
  <img src="screenshots/securevault-main.png" alt="凭证详情：登录信息、TOTP 动态码与密码强度诊断" width="800" />
  <br />
  <sub><b>凭证详情</b> — 登录信息、TOTP 动态验证码、自定义字段与密码强度诊断</sub>
</p>

<details>
<summary><b>展开更多界面截图（安全审计 · 设置中心 · 应用内更新）</b></summary>

<p align="center">
  <img src="screenshots/securevault-audit.png" alt="安全审计：评分、弱密码、复用与老化检测" width="780" />
  <br />
  <sub><b>安全审计</b> — 安全评分、弱密码 / 复用 / 老化 / 泄露检测与一键修补</sub>
</p>

<p align="center">
  <img src="screenshots/securevault-settings.png" alt="设置中心：WebDAV 加密同步、本地自动备份与多格式导入导出" width="780" />
  <br />
  <sub><b>设置中心</b> — WebDAV 加密同步、本地自动备份、KeePass KDBX 与浏览器导入导出</sub>
</p>

<p align="center">
  <img src="screenshots/securevault-update.png" alt="应用内更新：minisign 签名校验与一键安装" width="780" />
  <br />
  <sub><b>应用内更新</b> — 启动自动检查、minisign 签名校验与一键下载安装</sub>
</p>

</details>

---

## 🔒 安全架构

| 层级 | 算法 | 说明 |
| --- | --- | --- |
| 密钥派生 | **Argon2id** (64MB) / **PBKDF2-SHA256** (10万次) | 双算法可选，抗 GPU/ASIC 暴力破解 |
| 数据加密 | **AES-256-GCM** | 随机 Nonce，认证加密，防篡改 |
| 文件写入 | 原子写入（`0600` 临时文件 + `sync_all` + 重命名） | 防止意外断电损坏并限制同机其他用户读取 |
| 内存安全 | **Zeroizing** 自动擦除 | 派生密钥与解密缓冲在离开作用域后自动清零 |
| 完整性校验 | **SHA-256** | 导入备份时自动验证 |
| 同步传输 | HTTPS（Basic Auth） | 仅上传本地加密后的密文，网盘服务端无法读取内容 |
| 主密码 | 不存储、不上传 | 密钥由主密码派生，遗失后无法找回 |
| 存储位置 | 系统应用数据目录 | Windows `%LOCALAPPDATA%` / macOS `Application Support` / Linux `~/.local/share` / HarmonyOS 应用沙箱 |

---

## ✨ 功能

### 🔐 保险箱管理

- **四种凭证类型** — 登录账号 / 虚拟卡券 / 安全备忘 / 密保资料
- **文件夹分类** — 自定义创建/重命名/删除文件夹
- **星标收藏** — 快速定位重要条目
- **密码历史** — 修改密码时自动保留最近 5 个旧密码，随时查看 / 复制 / 恢复
- **回收站** — 删除的条目可随时恢复，彻底清除需二次确认
- **最近使用排序** — 列表优先展示最近打开或复制过的条目
- **TOTP 两步验证码** — 内置动态验证码（Base32 密钥，兼容 80-bit 及 Steam Guard），一键复制
- **自定义字段与到期提醒** — 每条凭证可添加自定义字段，支持到期日提醒与过期标记
- **自动锁定** — 可配置空闲超时，锁定时从内存中擦除密钥和解密数据
- **桌面键盘快捷键** — 自动适配 macOS（`⌘`）与 Windows / Linux / 鸿蒙 PC（`Ctrl`）：`⌘/Ctrl + K` 搜索、`⌘/Ctrl + N` 新建、`⌘/Ctrl + L` 锁定、列表 `↑ / ↓ / Enter` 导航、详情页 `⌘/Ctrl + Shift + C / U` 快捷复制密码与账号

### 🧬 加密与备份

- **双 KDF** — Argon2id（默认推荐）或 PBKDF2-SHA256
- **加密导出** — AES-256-GCM 加密 + SHA-256 校验和
- **智能导入** — 合并或覆盖策略，自动完整性验证
- **外部密码导入** — 支持 Chrome/Edge/Firefox/Safari/1Password/LastPass/Bitwarden 的 CSV 或 JSON 文件
- **KeePass 互操作** — 一键导出/导入 KDBX 标准数据库，与 KeePass / KeePassXC 生态无缝迁移
- **离线应急恢复卡（Emergency Kit）** — 一键打印 PDF / 导出离线 HTML 恢复卡，不含任何明文密码，预填 WebDAV 地址与恢复指引

### 🔍 安全审计

- **弱密码检测** — 基于 Shannon 熵值估算
- **复用碰撞** — 跨服务密码复用检测
- **密码老化** — 检测超过 365 天未更新的密码
- **泄露匹配** — 与已知泄露密码特征对比
- **一键修补** — 自动生成高强度替换密码
- **到期凭证统计** — 汇总已过期与即将到期的凭证
- **报告导出** — 一键导出密码健康报告（CSV，兼容 Excel，不含明文密码）

### 🎲 密码生成器

- **随机模式** — 可配置长度、字符集、排除易混淆字符
- **助记词模式** — BIP39 2048 词库标准，自定义分隔符、首字母大写
- **熵值仪表** — 实时熵值估算与破译时间预测
- **历史缓存** — 最近生成的密码，一键复制

### 🌐 界面与更新

- **多语言界面** — 跟随系统语言自动切换（中文环境中文，其余英文）
- **应用内在线更新**（Windows / macOS）— 启动时自动检查并显示 NEW 徽标，设置页可手动检查；minisign 签名校验、下载安装并自动重启
- **AppImage 自动更新** — 内置更新信息（`.upd_info` + `.zsync`），支持 AppImageUpdate 增量更新
- **WebDAV 加密同步与条目级智能合并** — 内置 WebDAV 客户端（坚果云 / NAS / Nextcloud）；仅上传密文（服务端零知识），支持 3-way/2-way 条目级无损合并、墓碑防复活与逐条冲突裁决，被覆盖旧密码自动存入历史密码永不丢失
- **本地自动备份** — 每次保存自动保留最近 5 份（间隔至少 10 分钟），设置页可查看并一键恢复
- **浏览器扩展包** — 一键生成 Manifest V3 扩展 ZIP，内置免输入解锁与在线模拟器，可复制扩展同步密文
- **多语言扩展模板** — 生成的浏览器扩展包跟随界面语言（中 / 英）
- **关于与隐私说明** — 内置关于弹窗：隐私政策、安全说明、开源许可与反馈渠道

---

## ⌨️ 快捷操作

| 操作 | 方式 |
| --- | --- |
| 新建凭证 | 点击侧栏「新建凭证」按钮 |
| 查看密码明文 | 点击密码输入框旁的 👁 按钮 |
| 复制到剪贴板 | 悬停任意字段 — 复制按钮出现 |
| 锁定保险箱 | 点击侧栏底部「立即锁定保险箱」 |

---

## 🛠️ 技术栈

| 技术 | 用途 |
| --- | --- |
| `Tauri v2` | Windows / macOS / Linux 桌面壳 — 轻量、原生性能 |
| `ArkTS / ArkWeb + C++ NAPI` | HarmonyOS PC 原生壳 — 1:1 复用桌面端界面并异步桥接 Rust 核心 |
| `Rust` | 跨平台共享核心库 `src-core`（Argon2id、PBKDF2、AES-256-GCM、KDBX、TOTP、WebDAV） |
| `React 19` | UI 渲染层 |
| `TypeScript` | 类型安全的前端逻辑 |
| `Tailwind CSS v4` | 原子化样式 |
| `motion` | 动画与过渡效果 |
| `lucide-react` | 图标库 |
| `Vite 6` | 前端构建工具 |

---

## 📁 项目结构

```text
src/
├── components/          # 16 个 UI 组件
│   ├── LockScreen.tsx            # 保险箱锁定 / 主密码创建
│   ├── CredentialDetail.tsx      # 凭证详情视图（含密码历史面板）
│   ├── PasswordGenerator.tsx     # 密码与助记词生成器
│   ├── SecurityAudit.tsx         # 安全审计仪表板（含报告导出）
│   ├── SplashScreen.tsx          # 启动 Splash 动画
│   ├── WebDavCard.tsx            # WebDAV 云端同步配置
│   ├── LocalBackupCard.tsx       # 本地自动备份入口
│   ├── VaultBackupModal.tsx      # 本地备份列表与恢复
│   ├── AboutModal.tsx            # 关于 / 隐私 / 安全说明
│   ├── UpdateModal / UpToDateModal   # 应用内更新
│   └── BrowserExtensionHub / BrowserImportPreview / DatePicker / DeleteConfirmModal / ImportPasswordModal
├── hooks/               # 4 个自定义 React Hook
│   ├── useVault.ts               # 加密、CRUD、自动保存
│   ├── useWebDavSync.ts          # WebDAV 同步与自动同步
│   ├── usePasswordGenerator.ts   # 密码生成逻辑
│   └── useSecurityAudit.ts       # 审计计算逻辑
├── utils/               # 11 个工具模块
│   ├── platformBridge.ts         # 跨端桥（Tauri IPC / HarmonyOS ArkWeb）
│   ├── tauriBridge.ts            # 统一后端调用封装
│   ├── webdavSyncLogic.ts        # WebDAV 同步决策纯逻辑（含单测）
│   ├── vaultStorage.ts           # 加密存储操作
│   ├── browserImport.ts          # 浏览器 / 1Password / LastPass / Bitwarden 导入
│   ├── kdbxImport.ts             # KeePass KDBX 导入
│   ├── extensionGenerator.ts     # 浏览器扩展打包
│   ├── webdavUrl.ts              # WebDAV 地址规范化
│   ├── otp.ts                    # TOTP 密钥解析
│   ├── dateUtils.ts              # 日期与到期计算
│   └── wordlist.ts               # BIP39 2048 英文词库
├── i18n.ts              # 界面国际化（中英字典 + 后端错误码本地化）
├── types.ts             # 类型定义
├── App.tsx              # 主应用组件
├── main.tsx             # 入口
└── index.css            # 全局样式与动画
src-core/
├── src/lib.rs           # 共享 Rust 核心库（加密/存储/KDBX/TOTP/WebDAV/C-FFI）
└── Cargo.toml           # 核心依赖（cdylib + rlib）
src-tauri/
├── src/main.rs          # Windows / macOS / Linux Tauri 桌面壳（薄包装层）
├── Cargo.toml           # Tauri 壳依赖
├── capabilities/        # Tauri 最小化权限配置
└── icons/               # 应用图标（PNG, ICO, ICNS）
src-harmonyos/
└── entry/               # HarmonyOS PC 原生壳（ArkWeb + 异步 C++ NAPI）
```

---

## 🚀 本地构建

### 环境要求

- **Node.js** 20+
- **Rust**（通过 [rustup](https://rustup.rs) 安装）
- **Windows**：需要 [Visual Studio C++ 生成工具](https://visualstudio.microsoft.com/downloads/#build-tools-for-visual-studio-2022) 与 WebView2（Win10/11 已内置）
- **macOS**：需要 Xcode Command Line Tools（`xcode-select --install`）
- **Linux**：需要 WebKitGTK 与 GTK3 开发包（Ubuntu/Debian：`sudo apt install libwebkit2gtk-4.1-dev build-essential libssl-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev`）
- **HarmonyOS PC**：需 DevEco Studio / HarmonyOS SDK（`ohpm`、`hvigorw`、`aarch64-unknown-linux-ohos` Rust target），或直接通过 GitHub Actions CI 自动构建 `.hap`

### 开发调试（Windows / macOS / Linux）

```bash
# 安装依赖
npm install

# 启动 Tauri 桌面调试模式（热更新）
npm run tauri dev

# 前端类型检查与单元测试
npm run typecheck
node --test src/utils/shortcuts.test.ts src/utils/webdavSyncLogic.test.ts

# Rust 核心单元测试与桌面壳编译检查
cargo test --lib --manifest-path src-core/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
```

### 生产打包

```bash
npm run tauri build
```

产物位于 `src-tauri/target/release/bundle/` 下对应平台目录（Windows：`nsis/`、`msi/`；macOS：`dmg/`、`macos/`；Linux：`appimage/`、`deb/`、`rpm/`）。HarmonyOS PC 构建流程详见 [.github/workflows/publish.yml](.github/workflows/publish.yml)。

---

## 📝 版本历史

| 版本 | 日期 | 说明 |
| --- | --- | --- |
| `v1.10.1` | 2027-01-01 | 2027 元旦稳定与安全加固版：KDBX 64 MiB Argon2id 修正与 `otpauth://` 保留、非 ASCII 防崩溃、WebDAV 同步/邮箱路径/防降级与三方合并修复、鸿蒙 PC 壳安全加固、首次创建确认主密码及全端交互打磨 |
| `v1.10.0` | 2026-12-25 | 新增 WebDAV 条目级智能合并（与移动端 1:1 对齐）、跨平台桌面快捷键体系与离线应急恢复卡；优化更新/关于弹窗与 Release 双语排版；前端懒加载拆包与依赖安全升级 |
| `v1.9.0` | 2026-12-16 | 新增原生鸿蒙 PC（HarmonyOS PC）支持与共享 Rust 核心库；内存零化、`0600` 原子写、WebDAV 同步保护、权限最小化及浏览器导入修复 |
| `v1.8.5` | 2026-12-05 | 修复自动锁定后「关于」等弹窗残留在解锁页的问题 |
| `v1.8.4` | 2026-12-05 | Esc 逐级返回与输入框视觉优化、启动页图标对齐、文档与隐私说明修正、依赖安全更新 |
| `v1.8.3` | 2026-12-03 | 启动更新检查不再受 24 小时节流限制，发布新版本后重新打开应用即可发现更新 |
| `v1.8.2` | 2026-12-03 | 安全加固与数据完整性修复、导入兼容性完善、后台线程与交互优化；安装包元数据补全 |
| `v1.8.1` | 2026-12-03 | 全新设置中心与关于弹窗、WebDAV 体验优化、创建/解锁/启动页重设计、生成器历史按模式隔离、Steam Guard 验证码、KeePass 字段保真 |
| `v1.8.0` | 2026-11-11 | WebDAV 应用内同步、本地自动备份轮转、密码老化检测；移除自定义数据目录（由 WebDAV 同步替代） |
| `v1.7.1` | 2026-11-04 | 应用内更新弹窗、启动自动检查与 NEW 徽章、「已是最新版本」弹窗、Release 资产精简、README 界面预览 |
| `v1.7.0` | 2026-10-31 | 自定义数据目录、应用内在线更新、扩展模板多语言、Release 说明双语、后端错误消息多语言 |
| `v1.6.0` | 2026-10-23 | 密码历史版本、回收站、最近使用排序、安全报告导出、AppImage 自动更新 |
| `v1.5.5` | 2026-10-09 | 界面多语言（跟随系统语言，非中文环境自动英文）|
| `v1.5.4` | 2026-10-08 | Linux AppImage 沙箱兼容修复、命名规范化 |
| `v1.5.3` | 2026-09-19 | 浏览器扩展会话级免输入解锁、文档中文化 |
| `v1.5.2` | 2026-09-16 | TOTP 80-bit 密钥支持、macOS 通用二进制 |
| `v1.5.1` | 2026-09-10 | TOTP 功能修复、KDBX 字段映射修复、到期语义统一 |
| `v1.5.0` | 2026-08-27 | TOTP 两步验证码、自定义字段、到期提醒 |
| `v1.4.1` | 2026-08-16 | 侧边栏视觉对齐、CI 发布修复 |
| `v1.4.0` | 2026-08-12 | KeePass KDBX 导入导出、窗口居中 |
| `v1.3.1` | 2026-08-08 | 导入区文案更新、README 补充 |
| `v1.3.0` | 2026-08-08 | 浏览器密码导入二期（1Password/LastPass/Bitwarden/Safari）、侧边栏优化 |
| `v1.2.0` | 2026-08-07 | 浏览器密码导入、修改主密码、设置页重组、GBK 编码修复 |
| `v1.1.1` | 2026-08-04 | macOS 签名修复、README 存储路径更正 |
| `v1.1.0` | 2026-08-02 | 浏览器扩展中心、Argon2id 扩展支持、便携包修复、备份 kdf 标注 |
| `v1.0.0` | 2026-07-23 | 首次发布 — 完整保险箱、双 KDF、审计、密码生成器 |

> 详见 [CHANGELOG.md](CHANGELOG.md)

---

## 🤝 参与贡献

欢迎提交 Issue 和 Pull Request。

> 详见 [CONTRIBUTING.md](CONTRIBUTING.md)

## 📄 开源许可

本项目采用 [MIT License](LICENSE) — 可自由使用、修改和分发。

---

## ⭐ Star History

如果你觉得这个项目有用，请给一个 Star ⭐ 支持一下！

[![Star History Chart](https://api.star-history.com/chart?repos=NovanJex/SecureVault&type=date&legend=top-left&sealed_token=j-LP3Za1NF8uKv185Fk0HBfPRc1PkHa9KUMjzBEP4Al0DVFhbdBeUH2NVxayGNNd6kfaJ2-lAWwOajpp6CKR7vSM65nCkHcZVdRZ8xxeSojCHc-qDr9YgIRcNS4rniOjXNp9jJlQiSgtqegMsX-s__iGMwSNxkaD7wJF0ySfbGL-sOxNMVjQaglHRGgd)](https://www.star-history.com/?repos=NovanJex%2FSecureVault&type=date&legend=top-left)
