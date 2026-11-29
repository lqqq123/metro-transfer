'use client';

import { diffPlans } from '@/lib/plan/buildPlans';
import type { Plan } from '@/lib/types';

interface Props {
  plans: Plan[];
  /** 同行人数，>1 时金额按人均展示 */
  passengers?: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export default function CompareTable({ plans, passengers = 1 }: Props) {
  const a = plans.find((p) => p.label === 'A');
  const b = plans.find((p) => p.label === 'B');
  const diff = diffPlans(plans);
  if (!a || !b || !diff) return null;

  const diffText = (value: number, unit: string, lowerIsBetter: boolean) => {
    if (Math.abs(value) < 0.05) return <span className="text-ink-500">持平</span>;
    const better = lowerIsBetter ? value < 0 : value > 0;
    const word = lowerIsBetter ? (value < 0 ? '少' : '多') : value > 0 ? '多' : '少';
    const abs = Math.abs(value);
    return (
      <span className={better ? 'text-emerald-600' : 'text-rose-500'}>
        B {word} {abs}
        {unit}
      </span>
    );
  };

  const rideTime = (p: Plan) => Math.round(p.ride.waitMin + p.ride.durationMin);
  const metroTime = (p: Plan) => Math.max(0, Math.round(p.totalTimeMin) - rideTime(p));

  const rows = [
    {
      label: '打车耗时',
      a: `${rideTime(a)} 分钟`,
      b: `${rideTime(b)} 分钟`,
      diff: diffText(rideTime(b) - rideTime(a), ' 分钟', true),
    },
    {
      label: '地铁耗时',
      a: `${metroTime(a)} 分钟`,
      b: `${metroTime(b)} 分钟`,
      diff: diffText(metroTime(b) - metroTime(a), ' 分钟', true),
    },
    {
      label: '总耗时',
      a: `${Math.round(a.totalTimeMin)} 分钟`,
      b: `${Math.round(b.totalTimeMin)} 分钟`,
      diff: diffText(diff.timeMin, ' 分钟', true),
    },
    {
      label: passengers > 1 ? '人均花费' : '总花费',
      a: `¥${a.totalCost}`,
      b: `¥${b.totalCost}`,
      diff: diffText(round1(diff.cost), ' 元', true),
    },
    {
      label: '总里程',
      a: `${a.totalDistanceKm} 公里`,
      b: `${b.totalDistanceKm} 公里`,
      diff: diffText(diff.distanceKm, ' 公里', true),
    },
    {
      label: '换乘次数',
      a: `${a.transferCount} 次`,
      b: `${b.transferCount} 次`,
      diff: diffText(diff.transfer, ' 次', true),
    },
    {
      label: '步行距离',
      a: `${a.walkingM} 米`,
      b: `${b.walkingM} 米`,
      diff: diffText(diff.walkingM, ' 米', true),
    },
  ];

  return (
    <section className="overflow-hidden rounded-3xl border border-white/80 bg-white shadow-card">
      <div className="border-b border-ink-100 px-4 py-3.5">
        <h2 className="text-[13px] font-semibold text-ink-900">关键指标对比</h2>
        <p className="mt-0.5 text-[10px] text-ink-500">差值为「方案 B − 方案 A」</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[400px] text-sm">
          <thead>
            <tr className="bg-ink-100/60 text-[10px] text-ink-500">
              <th className="whitespace-nowrap px-3 py-2 text-left font-medium">指标</th>
              <th className="whitespace-nowrap px-3 py-2 text-right font-medium">方案 A</th>
              <th className="whitespace-nowrap px-3 py-2 text-right font-medium">方案 B</th>
              <th className="whitespace-nowrap px-3 py-2 text-right font-medium">差值</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-t border-ink-100 even:bg-ink-100/30">
                <td className="whitespace-nowrap px-3 py-2.5 text-[12px] text-ink-700">
                  {row.label}
                </td>
                <td className="tabular whitespace-nowrap px-3 py-2.5 text-right text-[12px] text-ink-900">
                  {row.a}
                </td>
                <td className="tabular whitespace-nowrap px-3 py-2.5 text-right text-[12px] text-ink-900">
                  {row.b}
                </td>
                <td className="tabular whitespace-nowrap px-3 py-2.5 text-right text-[11px]">
                  {row.diff}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
