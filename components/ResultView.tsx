'use client';

import CompareTable from '@/components/CompareTable';
import PlanCard from '@/components/PlanCard';
import type { Plan, PlanResult, Preference, Recommendation } from '@/lib/types';

interface Props {
  result: PlanResult;
  plans: Plan[];
  recommendation: Recommendation | null;
  preference: Preference;
  onPreferenceChange: (p: Preference) => void;
  onReset: () => void;
}

const PREF_LABEL: Record<Preference, string> = {
  time: '省时优先',
  money: '省钱优先',
  balance: '均衡',
};

export default function ResultView({
  result,
  plans,
  recommendation,
  preference,
  onPreferenceChange,
  onReset,
}: Props) {
  const recommendedId = recommendation?.planId;
  const isTaxiMode = result.travelMode === 'taxi';
  const ordered = [...plans].sort((a, b) => {
    if (a.id === recommendedId) return -1;
    if (b.id === recommendedId) return 1;
    return b.totalTimeMin - a.totalTimeMin;
  });

  // 以「综合最优」为基准，展示每个方案的取舍
  const baseline =
    plans.find((p) => p.badges.includes('best') && p.feasible) ??
    plans.find((p) => p.feasible) ??
    null;

  const deltaOf = (plan: Plan) => {
    if (!baseline || plan.id === baseline.id || !plan.feasible) return null;
    return {
      timeMin: Math.round(plan.totalTimeMin - baseline.totalTimeMin),
      cost: Math.round((plan.totalCost - baseline.totalCost) * 10) / 10,
    };
  };

  return (
    <div className="mt-5 space-y-3.5 animate-fade-up">
      {result.mode === 'mock' && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-700">
          演示模式：{result.warning || '未配置高德 Key，当前展示内置示例数据。'}
        </div>
      )}

      {result.constraintNotice && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-700">
          {result.constraintNotice}
        </div>
      )}

      {result.notice && (
        <div className="rounded-2xl border border-white/80 bg-white px-3.5 py-2.5 text-[11px] leading-relaxed text-ink-700 shadow-card">
          {result.notice}
        </div>
      )}

      {(result.warning || result.routeSummary) && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/80 bg-white px-3.5 py-2.5 shadow-card">
          <div className="min-w-0">
            <div className="text-[10px] text-ink-500">
              {result.fareCity ? `路线 · 按${result.fareCity}计价` : '已解析路线'}
            </div>
            <div className="truncate text-[13px] font-medium text-ink-900">
              {result.routeSummary || '公共交通路线'}
            </div>
          </div>
          {!isTaxiMode && plans.length > 0 && (
            <div className="flex shrink-0 rounded-xl bg-ink-100/80 p-0.5">
              {(['time', 'money', 'balance'] as Preference[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onPreferenceChange(p)}
                  className={[
                    'rounded-lg px-2.5 py-1.5 text-[11px] transition',
                    preference === p ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500',
                  ].join(' ')}
                >
                  {PREF_LABEL[p]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {recommendation && (
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-600 to-cyan-500 p-4 text-white shadow-float">
          <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/15 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-8 h-32 w-32 rounded-full bg-cyan-200/20 blur-2xl" />
          <div className="relative flex flex-wrap items-center gap-2 text-[11px] text-white/80">
            <span className="rounded-full bg-white/20 px-2 py-0.5 font-medium text-white">结论</span>
            <span>{isTaxiMode ? '直接打车' : PREF_LABEL[preference]}</span>
            <span className="text-white/60">·</span>
            <span>
              确定性{' '}
              {recommendation.confidence === 'high'
                ? '较高'
                : recommendation.confidence === 'medium'
                  ? '中等'
                  : '较低'}
            </span>
          </div>
          <p className="relative mt-2.5 text-[15px] font-medium leading-relaxed">
            {recommendation.reason}
          </p>
          <p className="relative mt-1.5 text-[11px] leading-relaxed text-white/80">
            {recommendation.alternative}
          </p>
        </section>
      )}

      {plans.length === 0 && (
        <section className="rounded-3xl border border-white/80 bg-white p-6 text-center text-sm text-ink-500 shadow-card">
          这条路线没有可对比的方案，可以放宽筛选条件再试。
        </section>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {ordered.map((plan) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            recommended={plan.id === recommendedId}
            passengers={result.passengers}
            delta={deltaOf(plan)}
          />
        ))}
      </div>

      {!isTaxiMode && plans.filter((p) => p.feasible).length > 1 && (
        <CompareTable plans={plans} passengers={result.passengers} />
      )}

      {!isTaxiMode && result.metroStops.length > 0 && (
        <section className="rounded-3xl border border-white/80 bg-white p-4 shadow-card">
          <h2 className="text-[13px] font-semibold text-ink-900">地铁路线站点</h2>
          <p className="mt-0.5 text-[10px] text-ink-500">
            标记 A / B 的站点是本次对比的打车接驳点
          </p>
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
            {result.metroStops.map((stop) => {
              const tag =
                stop.name === plans.find((p) => p.label === '方案 A')?.station.name
                  ? 'A'
                  : stop.name === plans.find((p) => p.label === '方案 B')?.station.name
                    ? 'B'
                    : null;
              return (
                <div
                  key={`${stop.order}-${stop.name}`}
                  className={[
                    'shrink-0 rounded-2xl border px-2.5 py-2 text-center',
                    tag ? 'border-brand-500/70 bg-brand-50' : 'border-ink-300/50 bg-white',
                    stop.isTransfer ? 'border-dashed' : '',
                  ].join(' ')}
                >
                  <div className="text-[9px] text-ink-500">第 {stop.order} 站</div>
                  <div className="whitespace-nowrap text-[11px] font-medium text-ink-900">
                    {stop.name}
                  </div>
                  <div className="text-[9px] text-ink-500">
                    {tag ? `方案 ${tag}` : stop.isTransfer ? '换乘站' : stop.lines[0]}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="rounded-3xl border border-white/80 bg-white p-4">
        <h2 className="text-[11px] font-semibold text-ink-700">数据说明</h2>
        <ul className="mt-2 space-y-1">
          {result.disclaimers.map((text) => (
            <li key={text} className="text-[10px] leading-relaxed text-ink-500">
              · {text}
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={onReset}
          className="mt-3 w-full rounded-2xl bg-ink-100 py-2.5 text-[12px] font-medium text-ink-700 active:scale-[.99]"
        >
          重新查询
        </button>
      </section>
    </div>
  );
}
