'use client';

import { useState } from 'react';
import type { ItineraryLeg, Plan, PlanBadge } from '@/lib/types';

interface Props {
  plan: Plan;
  recommended: boolean;
  /** 同行人数，>1 时金额按人均展示 */
  passengers?: number;
  /** 与综合最优方案的差值，用于直观对比取舍 */
  delta?: { timeMin: number; cost: number } | null;
}

const BADGE_STYLE: Record<PlanBadge, { text: string; className: string }> = {
  fastest: { text: '用时最短', className: 'bg-emerald-500 text-white' },
  cheapest: { text: '金额最少', className: 'bg-amber-500 text-white' },
  best: { text: '综合最优', className: 'bg-gradient-to-r from-brand-600 to-cyan-500 text-white' },
};

const LEG_STYLE: Record<ItineraryLeg['kind'], { label: string; dot: string; icon: string }> = {
  walk: { label: '步行', dot: 'bg-ink-300', icon: '🚶' },
  taxi: { label: '打车', dot: 'bg-brand-500', icon: '🚕' },
  bus: { label: '公交', dot: 'bg-teal-500', icon: '🚌' },
  metro: { label: '地铁', dot: 'bg-indigo-500', icon: '🚇' },
};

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

function Itinerary({ legs }: { legs: ItineraryLeg[] }) {
  if (!legs.length) {
    return <p className="text-[11px] text-ink-500">暂无详细行程数据。</p>;
  }
  return (
    <ol className="relative space-y-3 border-l border-dashed border-ink-300/70 pl-4">
      {legs.map((leg, i) => {
        const style = LEG_STYLE[leg.kind];
        return (
          <li key={`${leg.kind}-${i}`} className="relative">
            <span
              className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-2 ring-white ${style.dot}`}
            />
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[12px] font-medium text-ink-900">
                {style.icon} {leg.title}
              </span>
              <span className="tabular shrink-0 text-[10px] text-ink-500">
                {leg.durationMin} 分钟
                {leg.cost != null && leg.cost > 0 ? ` · ¥${leg.cost}` : ''}
              </span>
            </div>
            <div className="mt-0.5 text-[10px] leading-relaxed text-ink-500">
              {leg.from && leg.to ? `${leg.from} → ${leg.to}` : leg.from || leg.to || style.label}
              {leg.stopCount ? ` · ${leg.stopCount} 站` : ''}
              {leg.distanceKm ? ` · ${leg.distanceKm} 公里` : ''}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function PlanCard({ plan, recommended, passengers = 1, delta }: Props) {
  const [open, setOpen] = useState(false);
  const disabled = !plan.feasible;
  const isTaxi = plan.kind === 'taxi';
  const isWalk = plan.kind === 'walk';
  const perPerson = passengers > 1;

  const rideTimeMin = plan.ride.waitMin + plan.ride.durationMin;
  const firstLegMin = isWalk ? Math.max(1, Math.round(plan.walkToStationM / 75)) : rideTimeMin;
  const transitTimeMin = Math.max(0, plan.totalTimeMin - firstLegMin);

  const title = isTaxi ? `起点 → ${plan.station.name}` : plan.station.name;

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

      {plan.badges.length > 0 && (
        <div className="flex flex-wrap justify-end gap-1">
          {plan.badges.map((badge) => (
            <span
              key={badge}
              className={`inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold shadow-sm ${BADGE_STYLE[badge].className}`}
            >
              {BADGE_STYLE[badge].text}
            </span>
          ))}
        </div>
      )}

      <div className="mt-1 flex items-center gap-1.5">
        <span
          className={[
            'inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-medium',
            recommended
              ? 'bg-brand-50 text-brand-600 ring-1 ring-brand-100'
              : 'bg-ink-100 text-ink-700',
          ].join(' ')}
        >
          {isTaxi ? '全程打车' : isWalk ? '不打车' : `${plan.label}`}
        </span>
        {plan.metro.busCount > 0 && (
          <span className="inline-flex h-6 items-center rounded-full bg-teal-50 px-2 text-[11px] text-teal-600">
            含公交
          </span>
        )}
      </div>

      <h3 className="mt-2 text-[17px] font-semibold leading-snug text-ink-900">{title}</h3>
      <p className="mt-0.5 text-[11px] leading-relaxed text-ink-500">
        {isTaxi
          ? '全程驾车，不换乘公共交通'
          : `${plan.metro.lineSummary || '公共交通直达'} · ${plan.metro.stopCount} 站 · 换乘 ${plan.transferCount} 次`}
      </p>

      {delta && !disabled && (
        <p className="mt-2 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-ink-100/70 px-2.5 py-1.5 text-[10px] text-ink-600">
          <span>相比综合最优</span>
          <span className="tabular font-medium text-ink-900">
            {delta.timeMin === 0 ? '时间持平' : delta.timeMin > 0 ? `慢 ${delta.timeMin} 分钟` : `快 ${-delta.timeMin} 分钟`}
          </span>
          <span className="text-ink-300">·</span>
          <span className="tabular font-medium text-ink-900">
            {delta.cost === 0 ? '花费持平' : delta.cost > 0 ? `贵 ¥${delta.cost}` : `省 ¥${-delta.cost}`}
          </span>
        </p>
      )}

      {disabled ? (
        <p className="mt-3 rounded-2xl bg-ink-100 px-3 py-2 text-xs text-ink-700">
          不参与推荐：{plan.infeasibleReason}
        </p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Metric label={isWalk ? '步行耗时' : '打车耗时'} value={String(Math.round(firstLegMin))} unit="分" />
            <Metric label={isTaxi ? '全程车程' : '公共交通'} value={String(Math.round(transitTimeMin))} unit="分" />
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
                <>步行合计 <span className="tabular text-ink-700">{plan.walkingM} 米</span></>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="mt-2.5 flex w-full items-center justify-between rounded-2xl px-1 py-1 text-[11px] text-brand-600 active:opacity-70"
          >
            <span>{open ? '收起详细行程' : '查看详细行程'}</span>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              className={['transition-transform', open ? 'rotate-180' : ''].join(' ')}
              aria-hidden
            >
              <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          {open && (
            <div className="mt-1 rounded-2xl bg-ink-100/50 p-3">
              <Itinerary legs={plan.itinerary} />
            </div>
          )}
        </>
      )}
    </section>
  );
}
