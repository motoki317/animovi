import type { ReactNode } from 'react'
import type { Metadata, Viewport } from 'next'
import { PWARegister } from '../components/pwa-register'
import { GlobalErrorHandler } from '../components/global-error-handler'
import './globals.css'

export const metadata: Metadata = {
  title: 'Animovi',
  description: 'A lightweight, web-based VTubing application',
  manifest: '/manifest.json',
  // The SVG has its own tile, so it reads on light and dark tabs; the ICO serves browsers and crawlers without SVG favicons.
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '32x32' },
      { url: '/icons/favicon.svg', type: 'image/svg+xml' },
    ],
    apple: '/icons/apple-touch-icon.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Animovi',
  },
}

export const viewport: Viewport = {
  themeColor: '#1a1a2e',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <PWARegister />
        <GlobalErrorHandler />
        {children}
      </body>
    </html>
  )
}
