import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'MindTask Calendar',
  description: 'Mind map, tasks, and calendar in one',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh-CN">
      <body className="transition-theme">
        {children}
      </body>
    </html>
  )
}