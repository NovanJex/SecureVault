<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import HeroShowcase from './HeroShowcase.vue'

const props = defineProps<{ lang: 'zh' | 'en' }>()

type OsKey = 'mac' | 'win' | 'linux' | 'harmony'

interface AssetItem {
  labelZh: string
  labelEn: string
  url: string
}

interface PlatformRelease {
  key: OsKey
  nameZh: string
  nameEn: string
  primaryLabelZh: string
  primaryLabelEn: string
  shortPrimaryZh: string
  shortPrimaryEn: string
  primaryUrl: string
  metaZh: string
  metaEn: string
  extras: AssetItem[]
}

declare const __APP_VERSION__: string

const currentYear = new Date().getFullYear()
const FALLBACK_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.9.0'
const FALLBACK_BASE = `https://github.com/NovanJex/SecureVault/releases/download/v${FALLBACK_VERSION}`

const version = ref(FALLBACK_VERSION)
const selectedOs = ref<OsKey>('mac')
const mobileMenuOpen = ref(false)
const openFaq = ref<number>(0)

// Interactive states
const samplePlain = ref(
  props.lang === 'zh'
    ? '常用邮箱 · name@example.com · MyPass#2026'
    : 'Personal Email · name@example.com · MyPass#2026'
)
const cipherPreview = ref('a504a01e641c073c0ddd90b8622b58fea1c01b647c9c47d1bf4d2385853308ec')

const totpSec = ref(21)
const totpCode = ref('492 831')
const copiedTotp = ref(false)

const genLength = ref(18)
const useUpper = ref(true)
const useNumbers = ref(true)
const useSymbols = ref(true)
const generatedPwd = ref('K7#mP9@qL2!vX4$rN8')
const copiedPwd = ref(false)

const releaseAssets = ref<Record<OsKey, PlatformRelease>>({
  mac: {
    key: 'mac',
    nameZh: 'macOS',
    nameEn: 'macOS',
    primaryLabelZh: '下载 macOS 通用版',
    primaryLabelEn: 'Download for macOS',
    shortPrimaryZh: '下载通用安装包 (.dmg)',
    shortPrimaryEn: 'Universal (.dmg)',
    primaryUrl: `${FALLBACK_BASE}/SecureVault_v${FALLBACK_VERSION}_macOS_universal.dmg`,
    metaZh: '支持 Apple 芯片与 Intel 机型',
    metaEn: 'Apple Silicon & Intel',
    extras: []
  },
  win: {
    key: 'win',
    nameZh: 'Windows',
    nameEn: 'Windows',
    primaryLabelZh: '下载 Windows 版',
    primaryLabelEn: 'Download for Windows',
    shortPrimaryZh: '安装版 (.exe)',
    shortPrimaryEn: 'Installer (.exe)',
    primaryUrl: `${FALLBACK_BASE}/SecureVault_v${FALLBACK_VERSION}_Windows_x64-setup.exe`,
    metaZh: 'Windows 10 / 11 64 位',
    metaEn: 'Windows 10 / 11 64-bit',
    extras: [
      {
        labelZh: '绿色便携版 (.zip)',
        labelEn: 'Portable (.zip)',
        url: `${FALLBACK_BASE}/SecureVault_v${FALLBACK_VERSION}_Windows_Portable.zip`
      },
      {
        labelZh: 'MSI 安装包 (.msi)',
        labelEn: 'MSI (.msi)',
        url: `${FALLBACK_BASE}/SecureVault_v${FALLBACK_VERSION}_Windows_x64_zh-CN.msi`
      }
    ]
  },
  linux: {
    key: 'linux',
    nameZh: 'Linux',
    nameEn: 'Linux',
    primaryLabelZh: '下载 Linux 版',
    primaryLabelEn: 'Download for Linux',
    shortPrimaryZh: 'AppImage 通用版',
    shortPrimaryEn: 'AppImage',
    primaryUrl: `${FALLBACK_BASE}/SecureVault-${FALLBACK_VERSION}-x86_64.AppImage`,
    metaZh: '64 位通用',
    metaEn: '64-bit Universal',
    extras: [
      {
        labelZh: 'Debian / Ubuntu (.deb)',
        labelEn: '.deb',
        url: `${FALLBACK_BASE}/SecureVault_${FALLBACK_VERSION}_amd64.deb`
      },
      {
        labelZh: 'Fedora / RHEL (.rpm)',
        labelEn: '.rpm',
        url: `${FALLBACK_BASE}/SecureVault-${FALLBACK_VERSION}-1.x86_64.rpm`
      }
    ]
  },
  harmony: {
    key: 'harmony',
    nameZh: 'HarmonyOS PC',
    nameEn: 'HarmonyOS PC',
    primaryLabelZh: '下载 HarmonyOS PC 版',
    primaryLabelEn: 'Download for HarmonyOS PC',
    shortPrimaryZh: '下载安装包 (.hap)',
    shortPrimaryEn: 'Package (.hap)',
    primaryUrl: `${FALLBACK_BASE}/SecureVault_v${FALLBACK_VERSION}_HarmonyOS_PC_Unsigned.hap`,
    metaZh: '鸿蒙电脑',
    metaEn: 'Desktop (.hap)',
    extras: []
  }
})

const platformOrder: OsKey[] = ['mac', 'win', 'linux', 'harmony']
const currentPlatform = computed(() => releaseAssets.value[selectedOs.value])
const platformList = computed(() => platformOrder.map((k) => releaseAssets.value[k]))
const homeLink = computed(() => withBase(props.lang === 'zh' ? '/' : '/en/'))
const altLangLink = computed(() => withBase(props.lang === 'zh' ? '/en/' : '/'))
const docsInstallLink = computed(() => withBase(props.lang === 'zh' ? '/guide/install' : '/en/guide/install'))
const docsWebdavLink = computed(() => withBase(props.lang === 'zh' ? '/guide/webdav' : '/en/guide/webdav'))
const docsMigrationLink = computed(() => withBase(props.lang === 'zh' ? '/guide/migration' : '/en/guide/migration'))
const docsSecurityLink = computed(() => withBase(props.lang === 'zh' ? '/guide/security' : '/en/guide/security'))
const docsFaqLink = computed(() => withBase(props.lang === 'zh' ? '/guide/faq' : '/en/guide/faq'))
const docsChangelogLink = computed(() => withBase(props.lang === 'zh' ? '/guide/changelog' : '/en/guide/changelog'))
const logoUrl = withBase('/logo.png')

const text = computed(() =>
  props.lang === 'zh'
    ? {
        nav: [
          { label: '核心功能', href: '#features' },
          { label: '安全架构', href: '#security' },
          { label: '常见问题', href: '#faq' }
        ],
        navDocs: '使用文档',
        langSwitch: 'EN',
        headerCta: '免费下载',
        heroBadge: '开源免费 · 本地加密',
        heroTitle: '装在自己电脑上的免费密码管理器',
        heroSub: '无需注册账号，没有年费订阅，断网照样用。可导入浏览器密码，也支持连接自己的坚果云或私有网盘加密同步。',
        docsLink: '查看使用文档',
        platformsLine: ['Windows', 'macOS', 'Linux', 'HarmonyOS PC'],
        pillars: [
          {
            icon: 'shield',
            title: '纯本地强加密',
            desc: '所有密码只在你的电脑本地加密，绝不上传明文'
          },
          {
            icon: 'code',
            title: '永久免费开源',
            desc: 'MIT 开源协议，无订阅付费、无广告、无数据追踪'
          },
          {
            icon: 'devices',
            title: '全桌面平台覆盖',
            desc: '原生支持 Windows、macOS、Linux 与 HarmonyOS PC'
          },
          {
            icon: 'cloud',
            title: '自己的网盘同步',
            desc: '直连坚果云、群晖 NAS 或 Nextcloud，随时导入导出'
          }
        ],
        featEyebrow: '核心功能',
        featHeading: '日常管理密码，顺手更安心',
        featSub: '把繁琐的记密码、查验证码和换强密码，都收进一个清爽的本地保险箱。',
        wideTitle: '你的数据，只在本地加密',
        wideDesc: '保存文件或同步到网盘之前，内容都会先用你的主密码在电脑本地加密。即使网盘账号泄露，没有主密码也无法还原其中的任何信息。',
        wideInLabel: '试试输入任意账号或密码',
        wideOutLabel: '保存到硬盘或网盘后的加密内容',
        wideOutHint: '无法直接阅读',
        totpTitle: '内置动态验证码，不用再掏手机',
        totpDesc: '账号密码和两步验证码放在同一处，兼容 Steam 令牌，登录时点一下就能复制。',
        totpCopy: '点击复制',
        totpCopied: '已复制',
        genTitle: '内置密码生成器',
        genDesc: '注册新网站时直接生成难猜的随机密码，告别所有网站共用一个密码。',
        genRefresh: '换一个',
        genCopy: '复制',
        genCopied: '已复制',
        genLen: '长度',
        optUpper: '大写字母',
        optNum: '数字',
        optSym: '特殊符号',
        secEyebrow: '安全与透明',
        secHeading: '安全不是口号，全部代码公开可查',
        secSub: '没有云端黑盒，没有隐藏后门。你的主密码与数据始终完全由你自己掌控。',
        secCta: '阅读安全与隐私说明',
        trust: [
          {
            title: '主密码只由你掌握',
            desc: '软件不会保存也不会上传你的主密码，仅在打开时于本地解锁；离开电脑或超时后会自动上锁，别人无法查看。'
          },
          {
            title: '防损坏保存与本地自动备份',
            desc: '每次修改都会先写完整再替换旧文件，避免意外断电损坏；本地自动保留最近 5 份加密备份，改错密码也能找回最近 5 次的旧密码。'
          },
          {
            title: '完全免费，无广告也不收集数据',
            desc: '全部代码与构建流程公开在 GitHub 可随时查阅，没有订阅付费、没有广告推送，也不做任何后台数据收集。'
          }
        ],
        dlEyebrow: '立即获取',
        dlTitle: '全部平台下载',
        dlMeta: `当前版本 v${version.value} · 免费开源`,
        currentOsTag: '当前系统',
        mobileNote: '移动端支持 HarmonyOS、Android 和 iOS，与桌面端数据同步。',
        mobileLink: '前往移动端官网 ›',
        faqEyebrow: '常见问题',
        faqTitle: '下载前你可能想了解',
        faqMore: '查看全部常见问题',
        faqs: [
          {
            q: '完全断网可以使用吗？',
            a: '可以。查看、编辑、生成密码、查看动态验证码与安全体检全部在本地离线运行。软件仅在你主动配置网盘同步或检查软件更新时才会联网。'
          },
          {
            q: '忘记主密码还能找回吗？',
            a: '无法找回。SecureVault 采用纯本地加密，主密码不会保存在硬盘上，也不会上传到任何服务器，软件和作者都无法帮你重置，请务必妥善保管。'
          },
          {
            q: '桌面端和手机端数据互通吗？',
            a: '完全互通。移动端「锁匣」（支持 HarmonyOS、Android 和 iOS）与桌面端使用同一套加密格式，可通过同一网盘自动同步，或通过加密备份与 KeePass 文件离线互导。'
          },
          {
            q: '永久免费吗？以后会突然改成订阅制吗？',
            a: '永久免费开源。基于 MIT 协议发布，没有订阅费、没有广告、没有数据收集；你的数据始终保存在本地并支持随时导出，不会被任何软件绑定。'
          }
        ],
        footerBrand: 'SecureVault',
        footerDesc: '专注本地安全与长期可用的开源桌面密码管理器。代码公开透明，不绑定云端账号，让每一条密码始终由你自己掌控。',
        footerCols: [
          {
            title: '产品',
            links: [
              { label: '安全与隐私', href: docsSecurityLink.value },
              { label: '更新日志', href: docsChangelogLink.value },
              { label: '常见问题', href: docsFaqLink.value }
            ]
          },
          {
            title: '使用指南',
            links: [
              { label: '安装与首次打开', href: docsInstallLink.value },
              { label: '网盘跨设备同步', href: docsWebdavLink.value },
              { label: '导入导出与备份', href: docsMigrationLink.value }
            ]
          },
          {
            title: '更多',
            links: [
              { label: '移动端官网', href: 'https://novanjex.github.io/SecureVault-Mobile/', external: true },
              { label: 'GitHub 源码', href: 'https://github.com/NovanJex/SecureVault', external: true },
              { label: '问题反馈', href: 'https://github.com/NovanJex/SecureVault/issues', external: true }
            ]
          }
        ],
        copyright: `© ${currentYear} NovanJex · SecureVault`,
        license: '无广告 · 无数据收集 · MIT 开源协议'
      }
    : {
        nav: [
          { label: 'Features', href: '#features' },
          { label: 'Security', href: '#security' },
          { label: 'FAQ', href: '#faq' }
        ],
        navDocs: 'Docs',
        langSwitch: '中文',
        headerCta: 'Download Free',
        heroBadge: 'Open Source · Local Encryption',
        heroTitle: 'A free password manager built for your computer',
        heroSub: 'No account required, no yearly subscription, and works completely offline. Import browser passwords and sync through your own cloud drive or NAS.',
        docsLink: 'Read Documentation',
        platformsLine: ['Windows', 'macOS', 'Linux', 'HarmonyOS PC'],
        pillars: [
          {
            icon: 'shield',
            title: 'Local Encryption',
            desc: 'Encrypted on your device before saving—plaintext never leaves'
          },
          {
            icon: 'code',
            title: 'Free & Open Source',
            desc: 'MIT licensed with zero subscriptions, ads, or telemetry'
          },
          {
            icon: 'devices',
            title: 'Cross-Platform Desktop',
            desc: 'Native apps for Windows, macOS, Linux, and HarmonyOS PC'
          },
          {
            icon: 'cloud',
            title: 'Your Own Cloud Sync',
            desc: 'Sync via Nextcloud, Synology NAS, or Jianguoyun anytime'
          }
        ],
        featEyebrow: 'Features',
        featHeading: 'Everyday password security, simplified',
        featSub: 'Manage logins, 2FA verification codes, and strong passwords in one calm, offline-ready vault.',
        wideTitle: 'Encrypted locally before anything is saved',
        wideDesc: 'Everything is encrypted on your computer with your master password before writing to disk or syncing to your cloud drive. Without your master password, the file cannot be read.',
        wideInLabel: 'Type any sample login or password',
        wideOutLabel: 'Encrypted output',
        wideOutHint: 'Unreadable without password',
        totpTitle: 'Built-in 2FA codes on desktop',
        totpDesc: 'Keep passwords and one-time verification codes side by side, including Steam Guard—click to copy.',
        totpCopy: 'Click to copy',
        totpCopied: 'Copied',
        genTitle: 'Built-in password generator',
        genDesc: 'Create strong random passwords for every new account instead of reusing old ones.',
        genRefresh: 'New',
        genCopy: 'Copy',
        genCopied: 'Copied',
        genLen: 'Length',
        optUpper: 'Uppercase',
        optNum: 'Numbers',
        optSym: 'Symbols',
        secEyebrow: 'Security & Transparency',
        secHeading: 'Security you can verify, not just trust',
        secSub: 'No proprietary cloud black box. Every line of source code and every release build is public on GitHub.',
        secCta: 'Read Security & Privacy',
        trust: [
          {
            title: 'Only you know the master password',
            desc: 'Never stored or uploaded—used only locally to unlock your vault. Auto-lock clears unlocked data from memory right away.'
          },
          {
            title: 'Safe saving & automatic local backups',
            desc: 'Files are written completely before replacing the old copy, with up to 5 automatic local encrypted backups and 5 password history versions.'
          },
          {
            title: 'MIT open source, zero ads or tracking',
            desc: 'Full source code and release builds are public on GitHub—no subscriptions, no ads, and no telemetry.'
          }
        ],
        dlEyebrow: 'Get SecureVault',
        dlTitle: 'Download SecureVault Desktop',
        dlMeta: `Version v${version.value} · Free & Open Source`,
        currentOsTag: 'Your OS',
        mobileNote: 'Mobile apps for HarmonyOS, Android, and iOS, with desktop sync.',
        mobileLink: 'Visit Mobile Website ›',
        faqEyebrow: 'FAQ',
        faqTitle: 'Quick answers before you start',
        faqMore: 'View all FAQs',
        faqs: [
          {
            q: 'Does SecureVault work completely offline?',
            a: 'Yes. Viewing, editing, generating passwords, 2FA codes, and security audits all run 100% locally. Network access only happens when you configure WebDAV sync or check for updates.'
          },
          {
            q: 'Can I recover a forgotten master password?',
            a: 'No. SecureVault uses local-only encryption—your master password is never stored on disk or uploaded anywhere, so neither the app nor its developers can reset it.'
          },
          {
            q: 'Does Desktop sync with SecureVault Mobile?',
            a: 'Yes, 100%. SecureVault Mobile (HarmonyOS, Android, and iOS) shares the exact same encrypted vault format via WebDAV sync, encrypted JSON backups, or standard KeePass (.kdbx) files.'
          },
          {
            q: 'Is it really free? Will it ever switch to a subscription?',
            a: 'Free and open source under the MIT License—no subscriptions, no ads, and no telemetry. Your data stays local and can be exported anytime with zero lock-in.'
          }
        ],
        footerBrand: 'SecureVault',
        footerDesc: 'An open-source desktop password manager built for local privacy and long-term reliability. Transparent code, no cloud lock-in.',
        footerCols: [
          {
            title: 'Product',
            links: [
              { label: 'Security & Privacy', href: docsSecurityLink.value },
              { label: 'Changelog', href: docsChangelogLink.value },
              { label: 'FAQ', href: docsFaqLink.value }
            ]
          },
          {
            title: 'Guides',
            links: [
              { label: 'Installation Guide', href: docsInstallLink.value },
              { label: 'Cloud Sync', href: docsWebdavLink.value },
              { label: 'Import, Export & Backups', href: docsMigrationLink.value }
            ]
          },
          {
            title: 'More',
            links: [
              { label: 'Mobile Website', href: 'https://novanjex.github.io/SecureVault-Mobile/', external: true },
              { label: 'GitHub Source', href: 'https://github.com/NovanJex/SecureVault', external: true },
              { label: 'Report an Issue', href: 'https://github.com/NovanJex/SecureVault/issues', external: true }
            ]
          }
        ],
        copyright: `© ${currentYear} NovanJex · SecureVault`,
        license: 'No ads · No tracking · MIT License'
      }
)

async function updateCipher(val: string) {
  const input = val || ' '
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const data = new TextEncoder().encode(input)
      const hash = await window.crypto.subtle.digest('SHA-256', data)
      cipherPreview.value = Array.from(new Uint8Array(hash))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
      return
    } catch {
      // Fallback below
    }
  }
  let acc = 2166136261
  for (let i = 0; i < input.length; i++) {
    acc ^= input.charCodeAt(i)
    acc = Math.imul(acc, 16777619)
  }
  cipherPreview.value = `${(acc >>> 0).toString(16).padStart(8, '0')}9f4a2c8e1b7d3065a1c01b647c9c47d1bf4d2385853308ec`
}

function regeneratePassword() {
  let charset = 'abcdefghijkmnopqrstuvwxyz'
  if (useUpper.value) charset += 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  if (useNumbers.value) charset += '23456789'
  if (useSymbols.value) charset += '!@#$%^&*-_'
  const len = genLength.value
  const buf = new Uint32Array(len)
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(buf)
  } else {
    for (let i = 0; i < len; i++) buf[i] = Math.floor(Math.random() * charset.length)
  }
  let out = ''
  for (let i = 0; i < len; i++) {
    out += charset[buf[i] % charset.length]
  }
  generatedPwd.value = out
}

function copyText(val: string, target: 'totp' | 'pwd') {
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    navigator.clipboard.writeText(val).catch(() => {})
  }
  if (target === 'totp') {
    copiedTotp.value = true
    setTimeout(() => { copiedTotp.value = false }, 1400)
  } else {
    copiedPwd.value = true
    setTimeout(() => { copiedPwd.value = false }, 1400)
  }
}

watch(samplePlain, (val) => updateCipher(val))
watch([genLength, useUpper, useNumbers, useSymbols], () => regeneratePassword())

let timer: ReturnType<typeof setInterval> | undefined

onMounted(async () => {
  const ua = navigator.userAgent.toLowerCase()
  if (ua.includes('win')) selectedOs.value = 'win'
  else if (ua.includes('linux')) selectedOs.value = 'linux'
  else selectedOs.value = 'mac'

  updateCipher(samplePlain.value)
  regeneratePassword()

  timer = setInterval(() => {
    totpSec.value -= 1
    if (totpSec.value <= 0) {
      totpSec.value = 30
      const a = String(Math.floor(100 + Math.random() * 900))
      const b = String(Math.floor(100 + Math.random() * 900))
      totpCode.value = `${a} ${b}`
    }
  }, 1000)

  try {
    const res = await fetch('https://api.github.com/repos/NovanJex/SecureVault/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' }
    })
    if (!res.ok) return
    const data = await res.json()
    const tag = typeof data.tag_name === 'string' ? data.tag_name.replace(/^v/, '') : ''
    const assets: Array<{ name: string; browser_download_url: string }> = Array.isArray(data.assets) ? data.assets : []
    const findUrl = (predicate: (name: string) => boolean) =>
      assets.find((a) => predicate(a.name))?.browser_download_url

    if (tag) version.value = tag

    const macDmg = findUrl((n) => n.endsWith('.dmg'))
    const winExe = findUrl((n) => n.endsWith('-setup.exe'))
    const winZip = findUrl((n) => n.includes('Portable') && n.endsWith('.zip'))
    const winMsi = findUrl((n) => n.endsWith('.msi'))
    const linuxApp = findUrl((n) => n.endsWith('.AppImage'))
    const linuxDeb = findUrl((n) => n.endsWith('.deb'))
    const linuxRpm = findUrl((n) => n.endsWith('.rpm'))
    const harmonyHap = findUrl((n) => n.endsWith('.hap'))

    if (macDmg) releaseAssets.value.mac.primaryUrl = macDmg
    if (winExe) releaseAssets.value.win.primaryUrl = winExe
    if (winZip) releaseAssets.value.win.extras[0].url = winZip
    if (winMsi) releaseAssets.value.win.extras[1].url = winMsi
    if (linuxApp) releaseAssets.value.linux.primaryUrl = linuxApp
    if (linuxDeb) releaseAssets.value.linux.extras[0].url = linuxDeb
    if (linuxRpm) releaseAssets.value.linux.extras[1].url = linuxRpm
    if (harmonyHap) releaseAssets.value.harmony.primaryUrl = harmonyHap
  } catch {
    // Keep fallback v1.9.0 direct links silently.
  }
})

function scrollToSection(href: string, event: MouseEvent) {
  if (!href.startsWith('#')) return
  const target = document.querySelector(href)
  if (!target) return
  event.preventDefault()
  mobileMenuOpen.value = false
  target.scrollIntoView({ behavior: 'smooth', block: 'start' })
  if (window.location.hash) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
  }
}

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <div class="sv-page">
    <!-- Dedicated Bitwarden-Style Product Header -->
    <header class="sv-header">
      <div class="sv-wrap sv-header-inner">
        <a :href="homeLink" class="sv-brand">
          <img :src="logoUrl" alt="SecureVault" class="sv-brand-logo" />
          <span class="sv-brand-name">SecureVault</span>
        </a>

        <nav class="sv-nav" aria-label="Primary">
          <a
            v-for="item in text.nav"
            :key="item.label"
            :href="item.href"
            class="sv-nav-link"
            @click="scrollToSection(item.href, $event)"
          >
            {{ item.label }}
          </a>
        </nav>

        <div class="sv-header-actions">
          <a :href="altLangLink" class="sv-lang-btn">{{ text.langSwitch }}</a>
          <a :href="docsInstallLink" class="sv-nav-link sv-header-docs">{{ text.navDocs }}</a>
          <a href="#download" class="sv-btn-nav" @click="scrollToSection('#download', $event)">{{ text.headerCta }}</a>
          <button
            type="button"
            class="sv-menu-btn"
            :aria-label="lang === 'zh' ? '菜单' : 'Menu'"
            @click="mobileMenuOpen = !mobileMenuOpen"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <line v-if="!mobileMenuOpen" x1="4" y1="7" x2="20" y2="7" />
              <line v-if="!mobileMenuOpen" x1="4" y1="12" x2="20" y2="12" />
              <line v-if="!mobileMenuOpen" x1="4" y1="17" x2="20" y2="17" />
              <line v-if="mobileMenuOpen" x1="6" y1="6" x2="18" y2="18" />
              <line v-if="mobileMenuOpen" x1="18" y1="6" x2="6" y2="18" />
            </svg>
          </button>
        </div>
      </div>

      <div v-if="mobileMenuOpen" class="sv-mobile-drawer">
        <a
          v-for="item in text.nav"
          :key="item.label"
          :href="item.href"
          class="sv-mobile-link"
          @click="scrollToSection(item.href, $event)"
        >
          {{ item.label }}
        </a>
        <a :href="docsInstallLink" class="sv-mobile-link" @click="mobileMenuOpen = false">
          {{ text.navDocs }}
        </a>
        <div class="sv-mobile-drawer-foot">
          <a :href="altLangLink" class="sv-lang-btn">{{ text.langSwitch }}</a>
          <a href="#download" class="sv-btn-nav" @click="scrollToSection('#download', $event)">{{ text.headerCta }}</a>
        </div>
      </div>
    </header>

    <!-- 1. Bitwarden-Style Split Hero -->
    <section class="sv-hero">
      <div class="sv-wrap sv-hero-grid">
        <div class="sv-hero-copy">
          <span class="sv-hero-badge">{{ text.heroBadge }}</span>
          <h1 class="sv-hero-title">{{ text.heroTitle }}</h1>
          <p class="sv-hero-sub">{{ text.heroSub }}</p>

          <div class="sv-hero-actions">
            <a class="sv-btn-primary" :href="currentPlatform.primaryUrl">
              {{ lang === 'zh' ? currentPlatform.primaryLabelZh : currentPlatform.primaryLabelEn }}
            </a>
            <a class="sv-btn-outline" :href="docsInstallLink">{{ text.docsLink }}</a>
          </div>

          <div class="sv-hero-platforms">
            <span v-for="os in text.platformsLine" :key="os" class="sv-platform-chip">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              {{ os }}
            </span>
          </div>
        </div>

        <div class="sv-hero-visual">
          <HeroShowcase :lang="lang" />
        </div>
      </div>
    </section>

    <!-- 2. Ice-Blue Trust Pillars Band -->
    <section class="sv-pillars-band">
      <div class="sv-wrap sv-pillars-grid">
        <div v-for="item in text.pillars" :key="item.title" class="sv-pillar">
          <div class="sv-pillar-icon" aria-hidden="true">
            <svg v-if="item.icon === 'shield'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            <svg v-else-if="item.icon === 'code'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
            <svg v-else-if="item.icon === 'devices'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
            <svg v-else width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>
          </div>
          <div>
            <h3>{{ item.title }}</h3>
            <p>{{ item.desc }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- 3. Features & Interactive Experience (Crisp White Band) -->
    <section id="features" class="sv-bento-sec">
      <div class="sv-wrap">
        <div class="sv-sec-head">
          <span class="sv-eyebrow">{{ text.featEyebrow }}</span>
          <h2>{{ text.featHeading }}</h2>
          <p>{{ text.featSub }}</p>
        </div>

        <div class="sv-bento-grid">
          <!-- Wide Tile: Local Encryption Interactive -->
          <div class="sv-tile sv-tile-wide">
            <div>
              <h3>{{ text.wideTitle }}</h3>
              <p>{{ text.wideDesc }}</p>
            </div>
            <div class="sv-widget">
              <div class="sv-widget-label">
                <span>{{ text.wideInLabel }}</span>
              </div>
              <input v-model="samplePlain" type="text" class="sv-widget-input" />
              <div class="sv-widget-label" style="margin-top: 6px">
                <span>{{ text.wideOutLabel }}</span>
                <span>{{ text.wideOutHint }}</span>
              </div>
              <div class="sv-cipher-out">{{ cipherPreview }}</div>
            </div>
          </div>

          <!-- Left Tile: Live 2FA -->
          <div class="sv-tile">
            <div>
              <h3>{{ text.totpTitle }}</h3>
              <p>{{ text.totpDesc }}</p>
            </div>
            <button type="button" class="sv-totp-card" @click="copyText(totpCode.replace(/\s+/g, ''), 'totp')">
              <div class="sv-totp-top">
                <span class="sv-totp-digits">{{ totpCode }}</span>
                <span class="sv-totp-meta">{{ copiedTotp ? text.totpCopied : text.totpCopy }} · {{ totpSec }}s</span>
              </div>
              <div class="sv-totp-track">
                <div class="sv-totp-bar" :style="{ width: `${(totpSec / 30) * 100}%` }" />
              </div>
            </button>
          </div>

          <!-- Right Tile: Password Generator -->
          <div class="sv-tile">
            <div>
              <h3>{{ text.genTitle }}</h3>
              <p>{{ text.genDesc }}</p>
            </div>
            <div class="sv-widget">
              <div class="sv-gen-row">
                <span class="sv-gen-val">{{ generatedPwd }}</span>
                <div class="sv-gen-actions">
                  <button type="button" class="sv-chip-btn" @click="regeneratePassword">{{ text.genRefresh }}</button>
                  <button type="button" class="sv-chip-btn" @click="copyText(generatedPwd, 'pwd')">
                    {{ copiedPwd ? text.genCopied : text.genCopy }}
                  </button>
                </div>
              </div>
              <div class="sv-range-row">
                <span>{{ text.genLen }} {{ genLength }}</span>
                <input v-model.number="genLength" type="range" min="10" max="28" class="sv-range" />
              </div>
              <div class="sv-opt-row">
                <button type="button" class="sv-opt-tag" :class="{ active: useUpper }" @click="useUpper = !useUpper">{{ text.optUpper }}</button>
                <button type="button" class="sv-opt-tag" :class="{ active: useNumbers }" @click="useNumbers = !useNumbers">{{ text.optNum }}</button>
                <button type="button" class="sv-opt-tag" :class="{ active: useSymbols }" @click="useSymbols = !useSymbols">{{ text.optSym }}</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 4. Signature Bitwarden Deep Navy Security Authority Band -->
    <section id="security" class="sv-navy-band">
      <div class="sv-wrap">
        <div class="sv-navy-head">
          <div>
            <span class="sv-eyebrow-dark">{{ text.secEyebrow }}</span>
            <h2>{{ text.secHeading }}</h2>
            <p>{{ text.secSub }}</p>
          </div>
          <a :href="docsSecurityLink" class="sv-btn-ghost-dark">{{ text.secCta }} →</a>
        </div>

        <div class="sv-trust-grid">
          <div v-for="(item, idx) in text.trust" :key="item.title" class="sv-trust-card">
            <span class="sv-trust-num">0{{ idx + 1 }}</span>
            <h3>{{ item.title }}</h3>
            <p>{{ item.desc }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- 5. High-Frequency FAQ Band (Crisp White) -->
    <section id="faq" class="sv-faq-sec">
      <div class="sv-wrap">
        <div class="sv-faq-head">
          <div>
            <span class="sv-eyebrow">{{ text.faqEyebrow }}</span>
            <h2>{{ text.faqTitle }}</h2>
          </div>
          <a :href="docsFaqLink" class="sv-faq-more">{{ text.faqMore }} →</a>
        </div>

        <div class="sv-faq-list">
          <div
            v-for="(item, idx) in text.faqs"
            :key="item.q"
            class="sv-faq-item"
            :class="{ open: openFaq === idx }"
          >
            <button
              type="button"
              class="sv-faq-q"
              :aria-expanded="openFaq === idx"
              @click="openFaq = openFaq === idx ? -1 : idx"
            >
              <span>{{ item.q }}</span>
              <svg class="sv-faq-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
            </button>
            <div v-show="openFaq === idx" class="sv-faq-a">
              <p>{{ item.a }}</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 6. Ice-Blue All-Platforms Download Section -->
    <section id="download" class="sv-dl-sec">
      <div class="sv-wrap">
        <div class="sv-dl-head">
          <div>
            <span class="sv-eyebrow">{{ text.dlEyebrow }}</span>
            <h2>{{ text.dlTitle }}</h2>
          </div>
          <span class="sv-dl-meta">{{ text.dlMeta }}</span>
        </div>

        <div class="sv-dl-list">
          <div
            v-for="item in platformList"
            :key="item.key"
            class="sv-dl-row"
            :class="{ current: item.key === selectedOs }"
          >
            <div class="sv-dl-name">
              <strong>{{ lang === 'zh' ? item.nameZh : item.nameEn }}</strong>
              <span v-if="item.key === selectedOs" class="sv-os-badge">{{ text.currentOsTag }}</span>
              <span class="sv-dl-sub">{{ lang === 'zh' ? item.metaZh : item.metaEn }}</span>
            </div>
            <div class="sv-dl-links">
              <a class="sv-dl-primary" :href="item.primaryUrl">
                {{ lang === 'zh' ? item.shortPrimaryZh : item.shortPrimaryEn }}
              </a>
              <a
                v-for="extra in item.extras"
                :key="extra.url"
                class="sv-dl-secondary"
                :href="extra.url"
              >
                {{ lang === 'zh' ? extra.labelZh : extra.labelEn }}
              </a>
            </div>
          </div>
        </div>

        <div class="sv-mobile-note">
          <span>{{ text.mobileNote }}</span>
          <a href="https://novanjex.github.io/SecureVault-Mobile/" target="_blank" rel="noopener">
            {{ text.mobileLink }}
          </a>
        </div>
      </div>
    </section>

    <!-- 6. Deep Navy Product Website Footer -->
    <footer class="sv-footer">
      <div class="sv-wrap">
        <div class="sv-footer-top">
          <div class="sv-footer-brand">
            <div class="sv-footer-brand-head">
              <img :src="logoUrl" alt="SecureVault" class="sv-footer-logo" />
              <strong>{{ text.footerBrand }}</strong>
            </div>
            <p>{{ text.footerDesc }}</p>
          </div>
          <div v-for="col in text.footerCols" :key="col.title" class="sv-footer-col">
            <h4>{{ col.title }}</h4>
            <ul>
              <li v-for="link in col.links" :key="link.label">
                <a
                  :href="link.href"
                  :target="link.external ? '_blank' : undefined"
                  :rel="link.external ? 'noopener' : undefined"
                >
                  {{ link.label }}
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div class="sv-footer-bottom">
          <span>{{ text.copyright }}</span>
          <span>{{ text.license }}</span>
        </div>
      </div>
    </footer>
  </div>
</template>
