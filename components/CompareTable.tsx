'use client';

import type { Plan } from '@/lib/types';

interface Props {
  plans: Plan[];
  passengers?: number;
}

function accessLabel(plan: Plan): string {
  if (plan.kind === 'taxi') return '全程打车';
  if (plan.kind === 'walk') return '步行到站';
  return '打车到站';
}

export default function CompareTable({ plans, passengers = 1 }: Props) {
  const rows: { label: string; render: (p: Plan) => string }[] = [
    { label: '总耗时', render: (p) => `${Math.round(p.totalTimeMin)} 分` },
    { label: passengers > 1 ? '人均花费' : '总花费', render: (p) => `¥${p.totalCost}` },
    { label: '换乘', render: (p) => `${p.transferCount} 次` },
    { label: '步行', render: (p) => `${p.walkingM} 米` },
    { label: '接驳', render: (p) => accessLabel(p) },
    { label: '公交段', render: (p) => (p.metro.busCount ? `${p.metro.busCount} 段` : '—') },
  ];

  return (
    <section className="overflow-hidden rounded-3xl border border-white/80 bg-white shadow-card">
      <div className="px-4 pt-3.5">
        <h2 className="text-[13px] font-semibold text-ink-900">方案对比</h2>
        <p className="mt-0.5 text-[10px] text-ink-500">左右滑动查看全部方案</p>
      </div>
      <div className="no-scrollbar mt-2 overflow-x-auto px-4 pb-3.5">
        <table className="w-full min-w-[420px] border-separate border-spacing-0 text-[11px]">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-white py-2 pr-3 text-left font-medium text-ink-500">
                指标
              </th>
              {plans.map((p) => (
                <th
                  key={p.id}
                  className={[
                    'whitespace-nowrap px-2 py-2 text-center font-medium',
                    p.feasible ? 'text-ink-900' : 'text-ink-300 line-through',
                  ].join(' ')}
                >
                  {p.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="even:bg-ink-100/40">
                <td className="sticky left-0 z-10 whitespace-nowrap bg-inherit py-2 pr-3 text-ink-500">
                  {row.label}
                </td>
                {plans.map((p) => (
                  <td
                    key={p.id}
                    className={[
                      'tabular whitespace-nowrap px-2 py-2 text-center',
                      p.feasible ? 'text-ink-900' : 'text-ink-300',
                    ].join(' ')}
                  >
                    {row.render(p)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
