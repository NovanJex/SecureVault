<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { withBase } from 'vitepress'

const props = defineProps<{ lang: 'zh' | 'en' }>()

const active = ref(0)
const paused = ref(false)
const lightboxSrc = ref('')

const slides = computed(() =>
  props.lang === 'zh'
    ? [
        {
          src: withBase('/images/securevault-main.png'),
          alt: '主界面与动态验证码',
          caption: '账号、卡券、备忘与动态验证码集中管理'
        },
        {
          src: withBase('/images/securevault-generator.png'),
          alt: '智能密码生成器',
          caption: '一键生成强随机密码或易记词组，自带历史记录'
        },
        {
          src: withBase('/images/securevault-audit.png'),
          alt: '密码安全检查',
          caption: '自动找出太简单、重复使用或长期未换的密码'
        },
        {
          src: withBase('/images/securevault-extension.png'),
          alt: '配套浏览器扩展',
          caption: '一键打包配套浏览器扩展，网页登录更顺手'
        },
        {
          src: withBase('/images/securevault-settings.png'),
          alt: '网盘同步与本地备份',
          caption: '连接自己的坚果云或私有网盘同步，本地保留最近 5 份备份'
        },
        {
          src: withBase('/images/securevault-lock.png'),
          alt: '主密码锁定保护',
          caption: '离开电脑自动上锁，主密码仅在本地解锁'
        }
      ]
    : [
        {
          src: withBase('/images/securevault-main-en.png'),
          alt: 'Vault details & 2FA codes',
          caption: 'Keep logins, cards, notes, and 2FA codes in one place'
        },
        {
          src: withBase('/images/securevault-generator-en.png'),
          alt: 'Password generator',
          caption: 'Generate strong random passwords or passphrases with history'
        },
        {
          src: withBase('/images/securevault-audit-en.png'),
          alt: 'Password health check',
          caption: 'Spot weak, reused, and outdated passwords at a glance'
        },
        {
          src: withBase('/images/securevault-extension-en.png'),
          alt: 'Companion browser extension',
          caption: 'Export a ready-to-use browser extension directly from the app'
        },
        {
          src: withBase('/images/securevault-settings-en.png'),
          alt: 'Cloud sync & local backups',
          caption: 'Sync via your own cloud drive with 5 automatic local backups'
        },
        {
          src: withBase('/images/securevault-lock-en.png'),
          alt: 'Master password lock screen',
          caption: 'Locks automatically when away—unlocked only with your master password'
        }
      ]
)

function prev() {
  active.value = (active.value - 1 + slides.value.length) % slides.value.length
}

function next() {
  active.value = (active.value + 1) % slides.value.length
}

let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  timer = setInterval(() => {
    if (!paused.value) {
      active.value = (active.value + 1) % slides.value.length
    }
  }, 5000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <div
    class="sv-carousel"
    @mouseenter="paused = true"
    @mouseleave="paused = false"
  >
    <div class="sv-carousel-window" :class="lang === 'en' ? 'ratio-en' : 'ratio-zh'">
      <img
        v-for="(slide, idx) in slides"
        :key="slide.src"
        :src="slide.src"
        :alt="slide.alt"
        class="sv-carousel-img"
        :class="{ active: active === idx }"
        @click="lightboxSrc = slide.src"
      />

      <button
        type="button"
        class="sv-carousel-arrow left"
        :aria-label="lang === 'zh' ? '上一张' : 'Previous'"
        @click="prev"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
      </button>
      <button
        type="button"
        class="sv-carousel-arrow right"
        :aria-label="lang === 'zh' ? '下一张' : 'Next'"
        @click="next"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
      </button>
    </div>

    <div class="sv-carousel-foot">
      <div class="sv-carousel-dots" role="tablist">
        <button
          v-for="(slide, idx) in slides"
          :key="slide.src"
          type="button"
          class="sv-dot"
          :class="{ active: active === idx }"
          :aria-label="slide.alt"
          @click="active = idx"
        />
      </div>
      <div class="sv-carousel-caption">{{ slides[active].caption }}</div>
    </div>

    <div v-if="lightboxSrc" class="sv-lightbox" @click="lightboxSrc = ''">
      <img :src="lightboxSrc" alt="Preview" />
    </div>
  </div>
</template>
