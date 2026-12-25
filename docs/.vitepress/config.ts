import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vitepress'

const ROOT_DIR = resolve(__dirname, '../..')
const ROOT_PKG_PATH = resolve(ROOT_DIR, 'package.json')
const APP_VERSION: string = (() => {
  try {
    const pkg = JSON.parse(readFileSync(ROOT_PKG_PATH, 'utf-8'))
    return typeof pkg.version === 'string' && pkg.version ? pkg.version : '1.9.0'
  } catch {
    return '1.9.0'
  }
})()

function extractNewerChangelogSections(rootFile: string, existingLatestTag: string): string {
  try {
    const raw = readFileSync(resolve(ROOT_DIR, rootFile), 'utf-8').replace(/\r\n/g, '\n')
    const firstSecIdx = raw.search(/^## v\d+\.\d+\.\d+/m)
    if (firstSecIdx === -1) return ''
    const body = raw.slice(firstSecIdx)
    const stopRe = new RegExp(`^## ${existingLatestTag.replace(/\./g, '\\.')}\\b`, 'm')
    const stopIdx = body.search(stopRe)
    if (stopIdx <= 0) return ''
    return body.slice(0, stopIdx).replace(/\n---\s*$/, '').trim()
  } catch {
    return ''
  }
}

const SITE_ORIGIN = 'https://novanjex.github.io'
const SITE_BASE = '/SecureVault'
const SITE_URL = `${SITE_ORIGIN}${SITE_BASE}`

const SOFTWARE_LD_ZH = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'SecureVault',
  alternateName: 'SecureVault 桌面端',
  applicationCategory: 'SecurityApplication',
  operatingSystem: 'Windows, macOS, Linux, HarmonyOS PC',
  softwareVersion: APP_VERSION,
  license: 'https://opensource.org/licenses/MIT',
  isAccessibleForFree: true,
  url: `${SITE_URL}/`,
  downloadUrl: 'https://github.com/NovanJex/SecureVault/releases/latest',
  codeRepository: 'https://github.com/NovanJex/SecureVault',
  sameAs: ['https://github.com/NovanJex/SecureVault'],
  relatedLink: 'https://novanjex.github.io/SecureVault-Mobile/',
  screenshot: `${SITE_URL}/images/securevault-main.png`,
  description:
    '开源免费的跨平台本地密码管理器，无需注册账号、无年费订阅，完全离线可用。支持 Windows、macOS、Linux 与 HarmonyOS PC（鸿蒙电脑），支持坚果云/NAS WebDAV 加密同步、内置两步验证码与 KeePass (.kdbx) 导入导出。',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'CNY'
  },
  featureList: [
    '本地 AES-256-GCM 与 Argon2id 强加密，主密码不落盘、不上传',
    '无需注册云端账号，完全离线可用，永久免费开源（MIT 协议）',
    '原生支持 Windows、macOS、Linux 与 HarmonyOS PC（鸿蒙电脑）',
    '支持坚果云、群晖 NAS、Nextcloud 等 WebDAV 加密跨设备同步',
    '内置动态验证码（TOTP / Steam 令牌）、密码生成器与安全体检',
    '支持 Chrome / Edge / Firefox / Safari / 1Password / Bitwarden / KeePass (.kdbx) 导入导出'
  ]
}

const SOFTWARE_LD_EN = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'SecureVault',
  alternateName: 'SecureVault Desktop',
  applicationCategory: 'SecurityApplication',
  operatingSystem: 'Windows, macOS, Linux, HarmonyOS PC',
  softwareVersion: APP_VERSION,
  license: 'https://opensource.org/licenses/MIT',
  isAccessibleForFree: true,
  url: `${SITE_URL}/en/`,
  downloadUrl: 'https://github.com/NovanJex/SecureVault/releases/latest',
  codeRepository: 'https://github.com/NovanJex/SecureVault',
  sameAs: ['https://github.com/NovanJex/SecureVault'],
  relatedLink: 'https://novanjex.github.io/SecureVault-Mobile/en/',
  screenshot: `${SITE_URL}/images/securevault-main-en.png`,
  description:
    'Free, open-source cross-platform local password manager for Windows, macOS, Linux, and HarmonyOS PC. Works completely offline with no account or subscription, featuring AES-256-GCM + Argon2id encryption, WebDAV cloud sync, built-in 2FA/TOTP codes, and KeePass (.kdbx) interoperability.',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD'
  },
  featureList: [
    'Local AES-256-GCM and Argon2id encryption with zero cloud lock-in',
    'Free and open source under MIT License with no subscriptions, ads, or telemetry',
    'Native desktop builds for Windows, macOS, Linux, and HarmonyOS PC',
    'Encrypted WebDAV sync via Nextcloud, Synology NAS, or Jianguoyun',
    'Built-in 2FA (TOTP & Steam Guard), password generator, and offline security audit',
    'Import/export support for Chrome, Edge, Firefox, Safari, 1Password, Bitwarden, and KeePass (.kdbx)'
  ]
}

const FAQ_LD_ZH = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'SecureVault 完全断网可以使用吗？',
      acceptedAnswer: {
        '@type': 'Answer',
        text: '可以。查看、编辑、生成密码、查看动态验证码与安全体检全部在本地离线运行。软件仅在你主动配置网盘同步或检查软件更新时才会联网。'
      }
    },
    {
      '@type': 'Question',
      name: '忘记主密码还能找回吗？',
      acceptedAnswer: {
        '@type': 'Answer',
        text: '无法找回。SecureVault 采用纯本地加密，主密码不会保存在硬盘上，也不会上传到任何服务器，软件和作者都无法帮你重置，请务必妥善保管。'
      }
    },
    {
      '@type': 'Question',
      name: 'SecureVault 桌面端和手机端数据互通吗？',
      acceptedAnswer: {
        '@type': 'Answer',
        text: '完全互通。移动端「锁匣」（支持 HarmonyOS、Android 和 iOS）与桌面端使用同一套加密格式，可通过同一网盘自动同步，或通过加密备份与 KeePass 文件离线互导。'
      }
    },
    {
      '@type': 'Question',
      name: 'SecureVault 永久免费吗？以后会改成订阅制吗？',
      acceptedAnswer: {
        '@type': 'Answer',
        text: '永久免费开源。基于 MIT 协议发布，没有订阅费、没有广告、没有数据收集；你的数据始终保存在本地并支持随时导出，不会被任何软件绑定。'
      }
    }
  ]
}

const FAQ_LD_EN = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'Does SecureVault work completely offline?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. Viewing, editing, generating passwords, 2FA codes, and security audits all run 100% locally. Network access only happens when you configure WebDAV sync or check for updates.'
      }
    },
    {
      '@type': 'Question',
      name: 'Can I recover a forgotten master password?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'No. SecureVault uses local-only encryption—your master password is never stored on disk or uploaded anywhere, so neither the app nor its developers can reset it.'
      }
    },
    {
      '@type': 'Question',
      name: 'Does Desktop sync with SecureVault Mobile?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes, 100%. SecureVault Mobile (HarmonyOS, Android, and iOS) shares the exact same encrypted vault format via WebDAV sync, encrypted JSON backups, or standard KeePass (.kdbx) files.'
      }
    },
    {
      '@type': 'Question',
      name: 'Is SecureVault really free? Will it ever switch to a subscription?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Free and open source under the MIT License—no subscriptions, no ads, and no telemetry. Your data stays local and can be exported anytime with zero lock-in.'
      }
    }
  ]
}

function normalizeRoutePath(relativePath: string): string {
  const withoutExt = relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')
  return withoutExt ? `/${withoutExt}` : '/'
}

export default defineConfig({
  base: '/SecureVault/',
  vite: {
    define: {
      __APP_VERSION__: JSON.stringify(APP_VERSION)
    }
  },
  markdown: {
    config(md) {
      md.core.ruler.before('block', 'sync-root-changelog', (state) => {
        const relPath: string = state.env?.relativePath || ''
        if (relPath !== 'guide/changelog.md' && relPath !== 'en/guide/changelog.md') return
        const firstVerMatch = state.src.match(/^## (v\d+\.\d+\.\d+)/m)
        if (!firstVerMatch || firstVerMatch.index === undefined) return
        const rootFile = relPath.startsWith('en/') ? 'CHANGELOG_EN.md' : 'CHANGELOG.md'
        const newer = extractNewerChangelogSections(rootFile, firstVerMatch[1])
        if (!newer) return
        state.src =
          state.src.slice(0, firstVerMatch.index) +
          newer +
          '\n\n' +
          state.src.slice(firstVerMatch.index)
      })
    }
  },
  title: 'SecureVault',
  titleTemplate: ':title - SecureVault',
  description:
    '开源免费的本地密码管理器，无需注册账号、无年费订阅，完全离线可用。支持 Windows、macOS、Linux 与 HarmonyOS PC（鸿蒙电脑），支持坚果云/NAS WebDAV 加密同步与 KeePass (.kdbx) 互通。',
  cleanUrls: true,
  lastUpdated: true,

  sitemap: {
    hostname: `${SITE_URL}/`
  },

  head: [
    ['link', { rel: 'icon', type: 'image/png', href: `${SITE_BASE}/favicon.png` }],
    ['meta', { name: 'theme-color', content: '#175DDC' }],
    ['meta', { name: 'google-site-verification', content: 'oPx82KEtfIKjN_Qig2tjmX1rewfpQSQECjsO_9ekY34' }],
    ['meta', { name: 'msvalidate.01', content: '6738C01B7FE04F73F3CDB99DC5F00A0F' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'SecureVault' }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }]
  ],

  transformHead({ pageData }) {
    const routePath = normalizeRoutePath(pageData.relativePath)
    const isEn = routePath === '/en/' || routePath.startsWith('/en/')
    const zhPath = isEn ? routePath.replace(/^\/en/, '') || '/' : routePath
    const enPath = zhPath === '/' ? '/en/' : `/en${zhPath}`

    const canonicalUrl = `${SITE_URL}${routePath}`
    const zhUrl = `${SITE_URL}${zhPath}`
    const enUrl = `${SITE_URL}${enPath}`
    const ogTitle =
      pageData.frontmatter.titleTemplate === false
        ? pageData.title
        : `${pageData.title} - SecureVault`
    const ogDesc =
      pageData.description ||
      (isEn
        ? 'Free, open-source local password manager for Windows, macOS, Linux, and HarmonyOS PC.'
        : '开源免费的本地密码管理器，支持 Windows、macOS、Linux 与 HarmonyOS PC（鸿蒙电脑）。')
    const ogImage = `${SITE_URL}/${isEn ? 'og-cover-en.png' : 'og-cover.png'}`
    const ogImageAlt = isEn
      ? 'SecureVault — Free Open-Source Local Password Manager for Windows, macOS, Linux, and HarmonyOS PC'
      : 'SecureVault — 开源免费的跨平台本地密码管理器（Windows / macOS / Linux / 鸿蒙电脑）'
    const keywords = isEn
      ? 'SecureVault, free password manager, open source password manager, offline password manager, local password manager, WebDAV sync, KeePass kdbx, 2FA TOTP, Windows, macOS, Linux, HarmonyOS PC'
      : 'SecureVault,免费密码管理器,开源密码管理器,本地密码管理器,离线密码管理器,鸿蒙电脑密码管理器,HarmonyOS PC,坚果云 WebDAV 同步,KeePass kdbx,两步验证码 TOTP,Windows,macOS,Linux'

    const head: Array<[string, Record<string, string>, string?]> = [
      ['link', { rel: 'canonical', href: canonicalUrl }],
      ['link', { rel: 'alternate', hreflang: 'zh-CN', href: zhUrl }],
      ['link', { rel: 'alternate', hreflang: 'en', href: enUrl }],
      ['link', { rel: 'alternate', hreflang: 'x-default', href: zhUrl }],
      ['meta', { name: 'keywords', content: keywords }],
      ['meta', { property: 'og:title', content: ogTitle }],
      ['meta', { property: 'og:description', content: ogDesc }],
      ['meta', { property: 'og:url', content: canonicalUrl }],
      ['meta', { property: 'og:locale', content: isEn ? 'en_US' : 'zh_CN' }],
      ['meta', { property: 'og:image', content: ogImage }],
      ['meta', { property: 'og:image:width', content: '1200' }],
      ['meta', { property: 'og:image:height', content: '630' }],
      ['meta', { property: 'og:image:alt', content: ogImageAlt }],
      ['meta', { name: 'twitter:title', content: ogTitle }],
      ['meta', { name: 'twitter:description', content: ogDesc }],
      ['meta', { name: 'twitter:image', content: ogImage }]
    ]

    if (routePath === '/' || routePath === '/en/') {
      head.push([
        'script',
        { type: 'application/ld+json' },
        JSON.stringify(isEn ? SOFTWARE_LD_EN : SOFTWARE_LD_ZH)
      ])
      head.push([
        'script',
        { type: 'application/ld+json' },
        JSON.stringify(isEn ? FAQ_LD_EN : FAQ_LD_ZH)
      ])
    }

    return head
  },

  themeConfig: {
    logo: '/logo.png',
    search: {
      provider: 'local',
      options: {
        locales: {
          root: {
            translations: {
              button: { buttonText: '搜索文档', buttonAriaLabel: '搜索文档' },
              modal: {
                noResultsText: '没有找到相关内容',
                resetButtonTitle: '清除条件',
                footer: { selectText: '选择', navigateText: '切换', closeText: '关闭' }
              }
            }
          }
        }
      }
    },
    socialLinks: [
      { icon: 'github', link: 'https://github.com/NovanJex/SecureVault' }
    ]
  },

  locales: {
    root: {
      label: '简体中文',
      lang: 'zh-CN',
      title: 'SecureVault',
      titleTemplate: ':title - SecureVault',
      description:
        '开源免费的本地密码管理器，无需注册账号、无年费订阅，完全离线可用。支持 Windows、macOS、Linux 与 HarmonyOS PC（鸿蒙电脑），支持坚果云/NAS WebDAV 加密同步与 KeePass (.kdbx) 互通。',
      themeConfig: {
        siteTitle: 'SecureVault',
        nav: [
          { text: '首页', link: '/' },
          { text: '下载', link: '/#download', activeMatch: '^$' },
          { text: '文档', link: '/guide/install', activeMatch: '/guide/' }
        ],
        sidebar: {
          '/guide/': [
            {
              text: '使用文档',
              items: [
                { text: '安装与首次打开', link: '/guide/install' },
                { text: '快速上手与常用功能', link: '/guide/getting-started' },
                { text: 'WebDAV 跨设备同步', link: '/guide/webdav' },
                { text: '导入导出与备份', link: '/guide/migration' },
                { text: '安全与隐私', link: '/guide/security' },
                { text: '常见问题', link: '/guide/faq' },
                { text: '更新日志', link: '/guide/changelog' }
              ]
            }
          ]
        },
        outline: { label: '本页目录' },
        docFooter: { prev: '上一篇', next: '下一篇' },
        lastUpdated: { text: '最后更新' },
        returnToTopLabel: '回到顶部',
        sidebarMenuLabel: '菜单',
        darkModeSwitchLabel: '外观'
      }
    },
    en: {
      label: 'English',
      lang: 'en-US',
      link: '/en/',
      title: 'SecureVault',
      titleTemplate: ':title - SecureVault',
      description:
        'Free, open-source cross-platform local password manager for Windows, macOS, Linux, and HarmonyOS PC. Works offline with no account or subscription, featuring encrypted WebDAV sync and KeePass (.kdbx) support.',
      themeConfig: {
        siteTitle: 'SecureVault',
        nav: [
          { text: 'Home', link: '/en/' },
          { text: 'Download', link: '/en/#download', activeMatch: '^$' },
          { text: 'Docs', link: '/en/guide/install', activeMatch: '/en/guide/' }
        ],
        sidebar: {
          '/en/guide/': [
            {
              text: 'Documentation',
              items: [
                { text: 'Installation & First Launch', link: '/en/guide/install' },
                { text: 'Getting Started', link: '/en/guide/getting-started' },
                { text: 'WebDAV Sync', link: '/en/guide/webdav' },
                { text: 'Import, Export & Backups', link: '/en/guide/migration' },
                { text: 'Security & Privacy', link: '/en/guide/security' },
                { text: 'FAQ', link: '/en/guide/faq' },
                { text: 'Changelog', link: '/en/guide/changelog' }
              ]
            }
          ]
        }
      }
    }
  }
})
