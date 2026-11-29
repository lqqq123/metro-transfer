import AccountBar from '@/components/AccountBar';
import Planner from '@/components/Planner';

export default function HomePage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-md px-4 pb-32 pt-3 sm:max-w-2xl sm:px-6 sm:pb-16 sm:pt-8">
      <div className="safe-top" />
      <header>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-cyan-500 text-white shadow-float">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden>
                <rect x="5" y="3.5" width="14" height="13" rx="4" stroke="currentColor" strokeWidth="1.7" />
                <path d="M5 11h14" stroke="currentColor" strokeWidth="1.7" />
                <circle cx="9" cy="7.5" r="1" fill="currentColor" />
                <circle cx="15" cy="7.5" r="1" fill="currentColor" />
                <path d="M8 16.5 6 21M16 16.5 18 21" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
            </span>
            <div>
              <div className="text-[15px] font-semibold leading-tight text-ink-900">
                地铁接驳助手
              </div>
              <div className="text-[11px] text-ink-500">打车 + 地铁 · 全国</div>
            </div>
          </div>
          <AccountBar />
        </div>

        <div className="mt-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-medium text-brand-600 ring-1 ring-brand-100">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            完全免费 · 不限次数
          </span>
          <h1 className="mt-3 text-[28px] font-bold leading-[1.25] tracking-tight text-ink-900 sm:text-[32px]">
            打车到第几站
            <span className="block bg-gradient-to-r from-brand-600 to-cyan-500 bg-clip-text text-transparent">
              上地铁最划算？
            </span>
          </h1>
          <p className="mt-2 max-w-md text-[13px] leading-relaxed text-ink-500">
            自动解析地铁路线与换乘，把「打车到首站」和「打车到下一站」放在一起比时间、花费和步行。
          </p>
        </div>
      </header>

      <Planner />
    </main>
  );
}
