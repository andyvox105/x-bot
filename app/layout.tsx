import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'NewsBot - X.com Scraper',
  description: 'Browser Agent để lấy dữ liệu từ X.com',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  )
}
