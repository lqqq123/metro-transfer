import type { Metadata, Viewport } from 'next';
import './globals.css';
import Analytics from '@/components/Analytics';

export const metadata: Metadata = {
  title: '地铁接驳方案对比助手',
  description: '输入起终点，对比「打车到第几站上地铁」在时间、花费与步行上的差异。',
  applicationName: '地铁接驳助手',
  appleWebApp: {
    capable: true,
    title: '地铁接驳助手',
    statusBarStyle: 'default',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#f4f7fb',
};

// 请求时渲染，保证统计 ID 从运行环境变量读取（部署后在控制台改变量即可生效）
export const dynamic = 'force-dynamic';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const clarityId = (process.env.CLARITY_ID || process.env.NEXT_PUBLIC_CLARITY_ID || '').trim();
  const baiduId = (process.env.BAIDU_ID || process.env.NEXT_PUBLIC_BAIDU_ID || '').trim();

  return (
    <html lang="zh-CN">
      <body className="antialiased">
        {children}
        <Analytics clarityId={clarityId} baiduId={baiduId} />
      </body>
    </html>
  );
}
