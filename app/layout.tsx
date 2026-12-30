import type { Metadata, Viewport } from 'next'
import { Geist, Noto_Serif_SC } from 'next/font/google'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' })
const notoSerifSC = Noto_Serif_SC({
  weight: ['500', '900'],
  variable: '--font-noto-serif-sc',
  preload: false,
})

export const metadata: Metadata = {
  title: '课堂点名',
  description: '简约黑白风格的班级随机点名系统，支持空格键抽取与自定义概率。',
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: 'white' },
    { media: '(prefers-color-scheme: dark)', color: 'black' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="zh-CN" className={`${geist.variable} ${notoSerifSC.variable} bg-background`}>
      <body className="font-sans antialiased">
        {children}
      </body>
    </html>
  )
}
