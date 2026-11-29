'use client';

import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { track } from '@/lib/analytics';

interface Props {
  /** 由服务端在运行时注入，云托管改环境变量后重启即可生效，无需重新构建 */
  clarityId?: string;
  baiduId?: string;
}

/** 页面浏览埋点 + 第三方统计脚本（未配置 ID 时自动跳过） */
export default function Analytics({ clarityId = '', baiduId = '' }: Props) {
  const pathname = usePathname();

  useEffect(() => {
    track('page_view', { path: pathname });
  }, [pathname]);

  return (
    <>
      {clarityId && (
        <Script id="ms-clarity" strategy="afterInteractive">
          {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${clarityId}");`}
        </Script>
      )}
      {baiduId && (
        <Script id="baidu-stats" strategy="afterInteractive">
          {`var _hmt=_hmt||[];(function(){var hm=document.createElement("script");hm.src="https://hm.baidu.com/hm.js?${baiduId}";var s=document.getElementsByTagName("script")[0];s.parentNode.insertBefore(hm,s);})();`}
        </Script>
      )}
    </>
  );
}
