import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'JaiBotX - X.com Scraper',
  description: 'Browser Agent để lấy dữ liệu từ X.com',
}

import { LanguageProvider } from '@/contexts/LanguageContext';

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <LanguageProvider>
          {children}
        </LanguageProvider>
      </body>
    </html>
  )
}
