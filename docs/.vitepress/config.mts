import { defineConfig } from 'vitepress'

const siteUrl = 'https://animovi-docs.toki317.dev'
const repoUrl = 'https://github.com/motoki317/animovi'

export default defineConfig({
  title: 'animovi',
  description: 'Move a VRM avatar with your webcam, right in your browser.',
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
  themeConfig: {
    logo: { light: '/logo-light.svg', dark: '/logo-dark.svg' },
    nav: [{ text: 'Open animovi', link: 'https://animovi.toki317.dev' }],
    // Each parent page holds what its children share, and each child holds one variant.
    sidebar: [
      { text: 'Design', link: '/design' },
      { text: 'Quickstart', link: '/quickstart' },
      { text: 'Streaming', link: '/streaming' },
      { text: 'Settings', link: '/settings' },
      {
        text: 'Avatars',
        link: '/avatars/',
        items: [
          { text: 'Export from VRChat', link: '/avatars/vrm-export' },
          { text: 'Add Perfect Sync', link: '/avatars/perfect-sync' },
        ],
      },
      {
        text: 'Development',
        link: '/development/',
        items: [
          { text: 'Architecture', link: '/development/architecture' },
          { text: 'Browser testing', link: '/development/browser-testing' },
        ],
      },
    ],
    outline: [2, 3],
    search: { provider: 'local' },
    socialLinks: [{ icon: 'github', link: repoUrl }],
    editLink: { pattern: `${repoUrl}/edit/main/docs/:path` },
  },
})
