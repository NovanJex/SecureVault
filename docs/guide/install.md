---
description: SecureVault 桌面端安装指南：覆盖 Windows（exe/便携版/msi）、macOS 通用版（Apple 芯片与 Intel）、Linux（AppImage/deb/rpm）与 HarmonyOS PC（鸿蒙电脑），包含首次打开拦截放行、创建主密码与本地数据目录说明。
---

# 安装与首次打开

所有平台的正式安装包均在 [官网首页](/#download) 提供直链下载，安装完成后即可完全离线使用，无需注册任何云端账号。

## Windows

Windows 提供三种格式，按你的使用习惯任选其一即可：

| 安装格式 | 适用场景 | 特点 |
| --- | --- | --- |
| **安装版（`.exe`）** | 绝大多数个人电脑（推荐） | 双击按向导安装，支持应用内一键在线更新 |
| **绿色便携版（`.zip`）** | 不想写入系统或无管理员权限 | 解压即用，无需安装（数据仍存在当前电脑应用目录） |
| **MSI 安装包（`.msi`）** | 习惯标准 Windows 安装器或批量部署 | 支持标准安装与卸载 |

### 使用绿色便携版

1. 下载 `.zip` 压缩包并完整解压到本地文件夹（**不要直接在压缩包预览窗口里双击运行**）。
2. 打开解压后的目录，双击 `SecureVault_vX.X.X_Windows_Portable.exe` 即可启动。

::: tip 遇到 Windows SmartScreen 蓝色拦截提示？
由于免费开源项目未购买商业代码签名证书，Windows 首次运行可能会弹出「Windows 已保护你的电脑」。点击提示里的 **「更多信息」→「仍要运行」** 即可。所有安装包均由 GitHub Actions 从公开源码自动编译生成。
:::

## macOS

macOS 提供**通用安装包（`.dmg`）**，一个包同时原生支持 Apple 芯片（M1/M2/M3/M4）和 Intel 机型。

1. 双击打开下载好的 `.dmg` 文件。
2. 将左侧的 **SecureVault** 图标拖进右侧的 **「应用程序（Applications）」** 文件夹，等待复制完成。
3. 从「应用程序」或启动台打开 SecureVault（**请勿直接从挂载的 `.dmg` 窗口里运行**）。

### 首次打开提示「无法验证开发者」或「已损坏」？

开源免费软件没有购买苹果付费公证服务，macOS 首次拦截属于正常现象，任选以下一种方式放行即可：

- **方式一（系统设置）**：打开「系统设置 → 隐私与安全性」，向下滚动找到被拦截的 SecureVault 提示，点击 **「仍要打开」**。
- **方式二（终端一行命令，立即可用）**：打开「终端（Terminal）」，复制粘贴下面这行命令并回车，然后重新打开应用：

```bash
xattr -cr /Applications/SecureVault.app
```

## Linux

- **AppImage（推荐，通用免安装）**：赋予执行权限后双击或命令行启动，内置增量更新信息，配合 AppImageUpdate 可直接更新：

```bash
chmod +x SecureVault-X.X.X-x86_64.AppImage
./SecureVault-X.X.X-x86_64.AppImage
```

::: info Ubuntu 24.04 及以上版本提示缺少 `libfuse2`？
不需要额外折腾系统依赖，直接加上参数启动即可：

```bash
./SecureVault-X.X.X-x86_64.AppImage --appimage-extract-and-run
```
:::

- **Debian / Ubuntu（`.deb`）**：`sudo apt install ./SecureVault_X.X.X_amd64.deb`
- **Fedora / RHEL（`.rpm`）**：`sudo dnf install ./SecureVault-X.X.X-1.x86_64.rpm`

## HarmonyOS PC（鸿蒙电脑）

1. 从首页下载 `SecureVault_vX.X.X_HarmonyOS_PC_Unsigned.hap` 安装包。
2. 使用 DevEco Studio 或鸿蒙侧载工具，以个人调试证书签名后安装到鸿蒙电脑即可。
3. 鸿蒙电脑版与 Windows、macOS、Linux 及移动端共用完全一致的加密保险箱格式，可直接通过网盘或备份文件互通。

## 首次启动与创建主密码

第一次打开 SecureVault 时，系统会引导你设置**主密码**——这是打开保险箱的唯一钥匙。

::: warning 务必牢记你的主密码
SecureVault 采用纯本地加密，**主密码既不会保存在电脑里，也不会上传到任何服务器**。如果忘记主密码，软件和开发者都无法帮你找回或重置。

建议用「3～4 个容易记住的词语 + 数字 + 符号」组成一个 12 位以上的长密码，并抄写在纸上妥善存放（也可以在「设置中心 → 导入与导出 → 离线应急恢复卡」一键生成可打印的纸质恢复卡，手写填入主密码后离线保存）。
:::

## 应用内自动更新

Windows 安装版与 macOS 版本支持**应用内在线更新**：

- 每次打开应用时会自动检查是否有新版本，有更新会在侧边栏与设置页显示提醒。
- 你也可以随时打开「设置中心 → 软件更新」点击「检查更新」。
- 更新过程只会替换程序本身，**你的本地加密保险箱数据与网盘同步配置会完整保留**。

## 本地数据存放位置

你的加密保险箱文件与本地自动备份默认存放在当前系统的应用数据目录中：

| 系统 | 默认数据目录 |
| --- | --- |
| Windows | `%APPDATA%\com.securevault.desktop` |
| macOS | `~/Library/Application Support/com.securevault.desktop` |
| Linux | `~/.local/share/com.securevault.desktop` |
| HarmonyOS PC | 应用本地沙箱目录 |
