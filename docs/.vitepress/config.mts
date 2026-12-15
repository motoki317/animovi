import { defineConfig, type DefaultTheme } from 'vitepress'

const siteUrl = 'https://animovi-docs.toki317.dev'
const repoUrl = 'https://github.com/motoki317/animovi'
const appUrl = 'https://animovi.toki317.dev'

type Locale = 'en' | 'ja'
type Label = Record<Locale, string>

// One sidebar for every locale, so a page added here appears in both languages.
// Each parent page holds what its children share, and each child holds one variant.
const pages: { link: string; text: Label; items?: { link: string; text: Label }[] }[] = [
  { link: 'design', text: { en: 'Design', ja: '設計' } },
  { link: 'quickstart', text: { en: 'Quickstart', ja: 'クイックスタート' } },
  { link: 'streaming', text: { en: 'Streaming', ja: '配信' } },
  { link: 'settings', text: { en: 'Settings', ja: '設定' } },
  {
    link: 'avatars/',
    text: { en: 'Avatars', ja: 'アバター' },
    items: [
      { link: 'avatars/vrm-export', text: { en: 'Export from VRChat', ja: 'VRChatから書き出す' } },
      { link: 'avatars/perfect-sync', text: { en: 'Add Perfect Sync', ja: 'パーフェクトシンクを追加' } },
    ],
  },
  {
    link: 'development/',
    text: { en: 'Development', ja: '開発' },
    items: [
      { link: 'development/architecture', text: { en: 'Architecture', ja: 'アーキテクチャ' } },
      { link: 'development/browser-testing', text: { en: 'Browser testing', ja: 'ブラウザでのテスト' } },
    ],
  },
]

const prefix: Record<Locale, string> = { en: '/', ja: '/ja/' }

const sidebar = (locale: Locale): DefaultTheme.SidebarItem[] =>
  pages.map(({ link, text, items }) => ({
    text: text[locale],
    link: prefix[locale] + link,
    items: items?.map((item) => ({ text: item.text[locale], link: prefix[locale] + item.link })),
  }))

export default defineConfig({
  title: 'animovi',
  sitemap: { hostname: siteUrl },
  head: [
    ['link', { rel: 'icon', href: '/icon.svg' }],
    // Link previews such as Slack's need an absolute image URL.
    ['meta', { property: 'og:image', content: `${siteUrl}/social-2x1.png` }],
    ['meta', { property: 'og:image:width', content: '1280' }],
    ['meta', { property: 'og:image:height', content: '640' }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
  ],
  transformHead: ({ title, description }) => [
    ['meta', { property: 'og:title', content: title }],
    ['meta', { property: 'og:description', content: description }],
  ],
  locales: {
    root: {
      label: 'English',
      lang: 'en-US',
      description: 'Move a VRM avatar with your webcam, right in your browser.',
      themeConfig: {
        nav: [{ text: 'Open animovi', link: appUrl }],
        sidebar: sidebar('en'),
      },
    },
    ja: {
      label: '日本語',
      lang: 'ja',
      description: 'Webカメラだけで、ブラウザ上のVRMアバターを動かせます。',
      themeConfig: {
        nav: [{ text: 'animoviを開く', link: appUrl }],
        sidebar: sidebar('ja'),
        outlineTitle: 'このページの内容',
        docFooter: { prev: '前のページ', next: '次のページ' },
        editLink: { pattern: `${repoUrl}/edit/main/docs/:path`, text: 'GitHubでこのページを編集' },
        langMenuLabel: '言語を切り替える',
        returnToTopLabel: 'ページの先頭へ',
        sidebarMenuLabel: 'メニュー',
        darkModeSwitchLabel: '外観',
        lightModeSwitchTitle: 'ライトモードに切り替える',
        darkModeSwitchTitle: 'ダークモードに切り替える',
        skipToContentLabel: '本文へ移動',
        notFound: {
          title: 'ページが見つかりません',
          quote: 'URLが変わったか、ページが削除された可能性があります。',
          linkLabel: 'ホームへ移動',
          linkText: 'ホームへ戻る',
        },
      },
    },
  },
  themeConfig: {
    logo: { light: '/logo-light.svg', dark: '/logo-dark.svg' },
    outline: [2, 3],
    search: {
      provider: 'local',
      options: {
        locales: {
          ja: {
            translations: {
              button: { buttonText: '検索', buttonAriaLabel: '検索' },
              modal: {
                displayDetails: '詳細を表示',
                resetButtonTitle: '検索をリセット',
                backButtonTitle: '検索を閉じる',
                noResultsText: '見つかりませんでした',
                footer: { selectText: '選択', navigateText: '移動', closeText: '閉じる' },
              },
            },
          },
        },
      },
    },
    socialLinks: [{ icon: 'github', link: repoUrl }],
    editLink: { pattern: `${repoUrl}/edit/main/docs/:path` },
  },
})
