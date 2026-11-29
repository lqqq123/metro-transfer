type TrackValue = string | number | boolean;

/**
 * 统一埋点入口：
 * - Microsoft Clarity：热图/录屏 + 自定义事件
 * - 百度统计：访问量、来源、停留时长
 * - 未配置时只在开发环境打印，方便本地调试
 */
export function track(event: string, props: Record<string, TrackValue | undefined> = {}) {
  if (typeof window === 'undefined') return;
  const entries = Object.entries(props).filter(([, v]) => v !== undefined);
  const payload = Object.fromEntries(entries);

  const w = window as unknown as {
    clarity?: (cmd: string, ...args: unknown[]) => void;
    _hmt?: unknown[][];
    dataLayer?: unknown[];
  };

  try {
    w.clarity?.('event', event);
    entries.forEach(([key, value]) => w.clarity?.('set', key, String(value)));
    w._hmt?.push(['_trackEvent', 'metro', event, JSON.stringify(payload)]);
    w.dataLayer?.push({ event, ...payload });
  } catch {
    // 埋点失败不影响主流程
  }

  if (process.env.NODE_ENV !== 'production') {
    console.debug('[track]', event, payload);
  }
}
