'use client';

import type { Plan } from '@/lib/types';

interface Props {
  plan: Plan;
  recommended: boolean;
  /** 同行人数，>1 时金额按人均展示 */
  passengers?: number;
}

function Metric({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="rounded-2xl bg-ink-100/70 px-2.5 py-2">
      <div className="text-[10px] text-ink-500">{label}</div>
      <div className="tabular mt-0.5 text-[17px] font-semibold leading-tight text-ink-900">
        {value}
        {unit && <span className="ml-0.5 text-[10px] font-normal text-ink-500">{unit}</span>}
      </div>
    </div>
  );
}

export default function PlanCard({ plan, recommended, passengers = 1 }: Props) {
  const disabled = !plan.feasible;
  const isTaxi = plan.kind === 'taxi';
  const perPerson = passengers > 1;
  // 打车耗时 = 叫车等待 + 车程；地铁耗时 = 地铁在途 + 进站安检，两者相加等于总耗时
  const rideTimeMin = plan.ride.waitMin + plan.ride.durationMin;
  const metroTimeMin = Math.max(0, plan.totalTimeMin - rideTimeMin);

  return (
    <section
      className={[
        'relative overflow-hidden rounded-3xl border bg-white p-4 shadow-card transition',
        recommended
          ? 'border-brand-500/60 ring-2 ring-brand-500/10'
          : 'border-white/80',
        disabled ? 'opacity-70' : '',
      ].join(' ')}
    >
      {recommended && (
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-600 via-brand-500 to-cyan-400" />
      )}

      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className={[
              'inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-medium',
              recommended
                ? 'bg-gradient-to-r from-brand-600 to-cyan-500 text-white'
                : 'bg-ink-100 text-ink-700',
            ].join(' ')}
          >
            {isTaxi ? '全程打车' : `方案 ${plan.label}`}
          </span>
          {recommended && (
            <span className="inline-flex h-6 items-center gap-0.5 rounded-full bg-amber-50 px-2 text-[11px] font-medium text-amber-600">
              ★ 推荐
            </span>
          )}
        </div>
        <span className="mt-0.5 text-[10px] text-ink-300">{isTaxi ? '不坐地铁' : '接入站'}</span>
      </div>

      <h3 className="mt-2 text-[17px] font-semibold leading-snug text-ink-900">
        {isTaxi ? `起点 → ${plan.station.name}` : plan.station.name}
      </h3>
      <p className="mt-0.5 text-[11px] leading-relaxed text-ink-500">
        {isTaxi
          ? '全程驾车，不换乘地铁'
          : `${plan.metro.lineSummary || '地铁直达'} · 乘坐 ${plan.metro.stopCount} 站 · 换乘 ${plan.transferCount} 次`}
      </p>

      {disabled ? (
        <p className="mt-3 rounded-2xl bg-ink-100 px-3 py-2 text-xs text-ink-700">
          不参与推荐：{plan.infeasibleReason}
        </p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Metric label="打车耗时" value={String(Math.round(rideTimeMin))} unit="分" />
            <Metric label="地铁耗时" value={String(Math.round(metroTimeMin))} unit="分" />
            <Metric label="总耗时" value={String(Math.round(plan.totalTimeMin))} unit="分" />
          </div>

          <div className="mt-2.5 flex items-end justify-between rounded-2xl bg-gradient-to-r from-brand-50 to-cyan-50/60 px-3 py-2.5">
            <div>
              <div className="text-[10px] text-ink-500">{perPerson ? '人均花费' : '总花费'}</div>
              <div className="tabular mt-0.5 text-[22px] font-bold leading-none text-ink-900">
                <span className="mr-0.5 text-sm font-semibold">¥</span>
                {plan.totalCost}
              </div>
            </div>
            <div className="text-right text-[11px] text-ink-500">
              {isTaxi ? (
                <>总里程 <span className="tabular text-ink-700">{plan.totalDistanceKm} 公里</span></>
              ) : (
                <>步行 <span className="tabular text-ink-700">{plan.walkingM} 米</span></>
              )}
            </div>
          </div>

          <div className="mt-2.5 space-y-1.5 text-[11px] leading-relaxed text-ink-500">
            {isTaxi ? (
              <>
                <div className="flex justify-between gap-2">
                  <span>全程驾车 起点 → 终点</span>
                  <span className="tabular shrink-0 text-ink-700">
                    {plan.ride.distanceKm} 公里 · {plan.ride.durationMin} 分钟
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>含叫车等待 · {perPerson ? '人均车费' : '预估车费'}</span>
                  <span className="tabular shrink-0 text-ink-700">
                    {plan.ride.waitMin} 分钟 · 约 ¥{plan.ride.fare}
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="flex justify-between gap-2">
                  <span>打车 起点 → {plan.station.name}</span>
                  <span className="tabular shrink-0 text-ink-700">
                    {plan.ride.distanceKm} 公里 · {plan.ride.durationMin} 分钟 ·{' '}
                    {perPerson ? '人均约 ' : '约 '}¥{plan.ride.fare}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>地铁 {plan.station.name} → 终点</span>
                  <span className="tabular shrink-0 text-ink-700">
                    {plan.metro.distanceKm} 公里 · {plan.metro.durationMin} 分钟 · ¥
                    {plan.metro.cost}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>叫车等待 + 进站安检</span>
                  <span className="tabular shrink-0 text-ink-700">
                    {plan.ride.waitMin} +{' '}
                    {Math.round(plan.totalTimeMin - rideTimeMin - plan.metro.durationMin)} 分钟
                  </span>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
