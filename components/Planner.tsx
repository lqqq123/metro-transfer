'use client';

import { useMemo, useRef, useState, type ReactNode } from 'react';
import PoiInput from '@/components/PoiInput';
import ResultView from '@/components/ResultView';
import HistoryPanel from '@/components/HistoryPanel';
import { MOCK_DESTINATION, MOCK_ORIGIN } from '@/lib/mock/shenyang';
import { recommendPlan, scorePlans } from '@/lib/plan/recommend';
import { addHistory, MAX_PASSENGERS, type HistoryItem } from '@/lib/account';
import { track } from '@/lib/analytics';
import { DEFAULT_CONSTRAINTS, TRANSFER_UNLIMITED } from '@/lib/config/cities';
import type {
  GeoPoint,
  Plan,
  PlanConstraints,
  PlanResult,
  Preference,
  TaxiStrategy,
  TravelMode,
} from '@/lib/types';

const LOADING_STEPS = ['正在解析地铁路线…', '正在估算打车接驳段…', '正在汇总对比方案…'];

const MODE_OPTIONS: { value: TravelMode; label: string; hint: string }[] = [
  { value: 'transit', label: '公共交通', hint: '打车接驳 + 地铁' },
  { value: 'taxi', label: '直接打车', hint: '全程不坐地铁' },
];

const PREF_OPTIONS: { value: Preference; label: string; hint: string }[] = [
  { value: 'time', label: '省时优先', hint: '赶时间' },
  { value: 'money', label: '省钱优先', hint: '看总价' },
  { value: 'balance', label: '均衡', hint: '时间 + 花费' },
];

const TRANSFER_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: '0 次' },
  { value: 1, label: '1 次' },
  { value: TRANSFER_UNLIMITED, label: '不限' },
];

const WALK_OPTIONS: { value: number; label: string }[] = [
  { value: 500, label: '≤500m' },
  { value: 1000, label: '≤1000m' },
  { value: 0, label: '不限' },
];

const TAXI_OPTIONS: { value: TaxiStrategy; label: string }[] = [
  { value: 'none', label: '不打车' },
  { value: 'one', label: '只打一段' },
  { value: 'any', label: '都可以' },
];

function Chip({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'flex-1 rounded-xl px-1.5 py-1.5 text-center text-[11px] transition active:scale-[.98]',
        active
          ? 'bg-white text-brand-600 font-medium shadow-sm ring-1 ring-brand-200'
          : 'bg-white/60 text-ink-500',
      ].join(' ')}
    >
      {children}
    </button>
  );
}

export default function Planner() {
  const [origin, setOrigin] = useState<GeoPoint | null>(null);
  const [destination, setDestination] = useState<GeoPoint | null>(null);
  const [preference, setPreference] = useState<Preference>('balance');
  const [travelMode, setTravelMode] = useState<TravelMode>('transit');
  const [passengers, setPassengers] = useState(1);
  const [constraints, setConstraints] = useState<PlanConstraints>(DEFAULT_CONSTRAINTS);
  const [loading, setLoading] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [error, setError] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [result, setResult] = useState<PlanResult | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const rawPlans = result?.plans ?? [];
  const plans = useMemo(() => scorePlans(rawPlans, preference), [rawPlans, preference]);
  const recommendation = useMemo(
    () => (plans.length ? recommendPlan(plans, preference, result?.taxiPlan ?? null) : null),
    [plans, preference, result?.taxiPlan],
  );

  const fillDemo = () => {
    setOrigin(MOCK_ORIGIN);
    setDestination(MOCK_DESTINATION);
    setError('');
    track('demo_fill');
  };

  const swap = () => {
    setOrigin(destination);
    setDestination(origin);
    track('swap_points');
  };

  const changePreference = (p: Preference) => {
    setPreference(p);
    track('preference_change', { preference: p });
  };

  const updateConstraints = (patch: Partial<PlanConstraints>, field: string) => {
    setConstraints((prev) => ({ ...prev, ...patch }));
    track('constraints_change', { field });
  };

  const runPlan = async (
    o: GeoPoint | null,
    d: GeoPoint | null,
    pref: Preference,
    mode: TravelMode,
    pax: number,
    limits: PlanConstraints,
    source: 'form' | 'history' = 'form',
  ) => {
    if (!o || !d) {
      setError('请先填写起点和终点');
      return;
    }
    if (o.name === d.name) {
      setError('起点和终点不能一样');
      return;
    }

    track('plan_submit', {
      mode,
      preference: pref,
      passengers: pax,
      from: source,
    });

    setError('');
    setLoading(true);
    setStepIndex(0);
    const timer = setInterval(
      () => setStepIndex((i) => Math.min(i + 1, LOADING_STEPS.length - 1)),
      900,
    );

    try {
      const res = await fetch('/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: o,
          destination: d,
          preference: pref,
          travelMode: mode,
          passengers: pax,
          constraints: limits,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.message || '方案生成失败，请稍后重试');
        setResult(null);
        track('plan_error', { type: 'api', message: json.message || 'unknown' });
      } else {
        const data = json as PlanResult;
        setResult(data);
        const best = data.recommendation?.planId
          ? (data.plans as Plan[]).find((p) => p.id === data.recommendation?.planId) ?? null
          : null;
        track('plan_success', {
          mode,
          passengers: pax,
          plan_count: data.plans.length,
          best: best ? (best.kind === 'taxi' ? 'taxi' : best.label) : 'none',
          cost: best ? best.totalCost : 0,
          time_min: best ? Math.round(best.totalTimeMin) : 0,
        });
        addHistory({
          origin: o,
          destination: d,
          preference: pref,
          travelMode: mode,
          passengers: pax,
          constraints: limits,
          totalCost: best ? best.totalCost : null,
          totalTimeMin: best ? Math.round(best.totalTimeMin) : null,
          bestLabel: best ? (best.kind === 'taxi' ? '全程打车' : best.label) : null,
          summary: data.routeSummary || (mode === 'taxi' ? '全程打车' : '路线对比'),
        });
        setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
      }
    } catch {
      setError('网络异常，请检查网络后重试');
      setResult(null);
      track('plan_error', { type: 'network' });
    } finally {
      clearInterval(timer);
      setLoading(false);
    }
  };

  const submit = () =>
    runPlan(origin, destination, preference, travelMode, passengers, constraints);

  const applyHistory = (item: HistoryItem) => {
    setOrigin(item.origin);
    setDestination(item.destination);
    setPreference(item.preference);
    setTravelMode(item.travelMode);
    setPassengers(item.passengers);
    const limits = item.constraints ?? DEFAULT_CONSTRAINTS;
    setConstraints(limits);
    setHistoryOpen(false);
    track('history_replay', { mode: item.travelMode, passengers: item.passengers });
    runPlan(
      item.origin,
      item.destination,
      item.preference,
      item.travelMode,
      item.passengers,
      limits,
      'history',
    );
  };

  return (
    <div>
      <section className="mt-5 rounded-3xl border border-white/80 bg-white p-4 shadow-card sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[13px] font-semibold text-ink-900">路线</h2>
          <button
            type="button"
            onClick={() => {
              setHistoryOpen(true);
              track('history_open');
            }}
            className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2.5 py-1 text-[11px] text-ink-700"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
              <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
              <path d="M12 7.5V12l3 1.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            历史记录
          </button>
        </div>

        <div className="mt-3 space-y-1">
          <PoiInput
            label="起点"
            dotClassName="bg-emerald-500"
            placeholder="输入起点，或点右侧定位"
            value={origin}
            onChange={setOrigin}
            allowLocation
          />
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] text-ink-300">起终点可随时交换</span>
            <button
              type="button"
              onClick={swap}
              className="rounded-full bg-ink-100 px-2.5 py-1 text-[11px] text-ink-700 active:scale-95"
            >
              交换 ↑↓
            </button>
          </div>
          <PoiInput
            label="终点"
            dotClassName="bg-rose-500"
            placeholder="输入目的地，如：北京南站"
            value={destination}
            onChange={setDestination}
          />
        </div>

        <div className="mt-5">
          <div className="text-[12px] font-semibold text-ink-700">出行方式</div>
          <div className="mt-2 grid grid-cols-2 gap-1 rounded-2xl bg-ink-100/80 p-1">
            {MODE_OPTIONS.map((opt) => {
              const active = travelMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setTravelMode(opt.value);
                    track('mode_change', { mode: opt.value });
                  }}
                  className={[
                    'rounded-xl px-2 py-2 text-center transition',
                    active ? 'bg-white shadow-sm' : 'text-ink-500',
                  ].join(' ')}
                >
                  <div className={['text-[13px] font-medium', active ? 'text-ink-900' : ''].join(' ')}>
                    {opt.label}
                  </div>
                  <div className="mt-0.5 text-[10px] text-ink-500">{opt.hint}</div>
                </button>
              );
            })}
          </div>
        </div>

        {travelMode === 'transit' ? (
          <div className="mt-4">
            <div className="text-[12px] font-semibold text-ink-700">更在意什么</div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {PREF_OPTIONS.map((opt) => {
                const active = preference === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => changePreference(opt.value)}
                    className={[
                      'rounded-2xl border px-2 py-2.5 text-center transition active:scale-[.98]',
                      active
                        ? 'border-brand-500 bg-brand-50 text-brand-600 shadow-[0_8px_20px_-14px_rgba(37,99,235,.8)]'
                        : 'border-ink-300/50 bg-white text-ink-700',
                    ].join(' ')}
                  >
                    <div className="text-[12px] font-medium">{opt.label}</div>
                    <div className="mt-0.5 text-[10px] text-ink-500">{opt.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="mt-4 rounded-2xl bg-ink-100/70 px-3.5 py-2.5 text-[11px] leading-relaxed text-ink-500">
            只计算全程驾车的时间、里程和预估车费，不再比较地铁接驳点。
          </p>
        )}

        {travelMode === 'transit' && (
          <div className="mt-4 rounded-2xl border border-ink-300/40 bg-white p-3">
            <div className="flex items-center justify-between">
              <div className="text-[12px] font-semibold text-ink-700">行程条件</div>
              <span className="text-[10px] text-ink-400">按你的习惯筛选</span>
            </div>

            <div className="mt-2.5 space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-[11px] text-ink-500">最多换乘</span>
                <div className="flex flex-1 gap-1 rounded-xl bg-ink-100/70 p-1">
                  {TRANSFER_OPTIONS.map((opt) => (
                    <Chip
                      key={opt.label}
                      active={constraints.maxTransfers === opt.value}
                      onClick={() => updateConstraints({ maxTransfers: opt.value }, 'maxTransfers')}
                    >
                      {opt.label}
                    </Chip>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-[11px] text-ink-500">公交</span>
                <div className="flex flex-1 gap-1 rounded-xl bg-ink-100/70 p-1">
                  <Chip
                    active={!constraints.allowBus}
                    onClick={() => updateConstraints({ allowBus: false }, 'allowBus')}
                  >
                    只坐地铁
                  </Chip>
                  <Chip
                    active={constraints.allowBus}
                    onClick={() => updateConstraints({ allowBus: true }, 'allowBus')}
                  >
                    可坐公交
                  </Chip>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-[11px] text-ink-500">步行上限</span>
                <div className="flex flex-1 gap-1 rounded-xl bg-ink-100/70 p-1">
                  {WALK_OPTIONS.map((opt) => (
                    <Chip
                      key={opt.label}
                      active={constraints.maxWalkM === opt.value}
                      onClick={() => updateConstraints({ maxWalkM: opt.value }, 'maxWalkM')}
                    >
                      {opt.label}
                    </Chip>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-[11px] text-ink-500">打车</span>
                <div className="flex flex-1 gap-1 rounded-xl bg-ink-100/70 p-1">
                  {TAXI_OPTIONS.map((opt) => (
                    <Chip
                      key={opt.value}
                      active={constraints.taxiStrategy === opt.value}
                      onClick={() => updateConstraints({ taxiStrategy: opt.value }, 'taxiStrategy')}
                    >
                      {opt.label}
                    </Chip>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-[11px] text-ink-500">预算上限</span>
                <div className="flex flex-1 items-center gap-1.5 rounded-xl bg-ink-100/70 px-2.5 py-1.5">
                  <span className="text-[11px] text-ink-500">¥</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    placeholder="不限"
                    value={constraints.maxBudget ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      updateConstraints(
                        { maxBudget: raw === '' ? null : Math.max(0, Number(raw) || 0) },
                        'maxBudget',
                      );
                    }}
                    className="tabular w-full bg-transparent text-[12px] text-ink-900 outline-none placeholder:text-ink-300"
                  />
                  <span className="shrink-0 text-[10px] text-ink-400">元</span>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-ink-100/70 px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-ink-700">同行人数</div>
            <div className="text-[10px] text-ink-500">打车费按人数分摊</div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const next = Math.max(1, passengers - 1);
                setPassengers(next);
                track('passengers_change', { value: next });
              }}
              disabled={passengers <= 1}
              className="grid h-8 w-8 place-items-center rounded-xl bg-white text-sm text-ink-700 shadow-sm disabled:opacity-40"
            >
              −
            </button>
            <span className="tabular w-10 text-center text-[14px] font-semibold text-ink-900">
              {passengers} 人
            </span>
            <button
              type="button"
              onClick={() => {
                const next = Math.min(MAX_PASSENGERS, passengers + 1);
                setPassengers(next);
                track('passengers_change', { value: next });
              }}
              disabled={passengers >= MAX_PASSENGERS}
              className="grid h-8 w-8 place-items-center rounded-xl bg-white text-sm text-ink-700 shadow-sm disabled:opacity-40"
            >
              +
            </button>
          </div>
        </div>
      </section>

      {error && (
        <p className="mt-3 rounded-2xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-600">{error}</p>
      )}

      {loading && (
        <div className="mt-4 space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="skeleton h-36 rounded-3xl" />
          ))}
        </div>
      )}

      {/* 移动端底部固定主按钮，桌面端回到文档流 */}
      <div className="fixed inset-x-0 bottom-0 z-30 glass border-t border-white/60 px-4 pt-3 safe-bottom sm:static sm:mt-4 sm:border-0 sm:bg-transparent sm:px-0 sm:pt-0 sm:backdrop-blur-none">
        <div className="mx-auto w-full max-w-md sm:max-w-2xl">
          <button
            type="button"
            onClick={submit}
            disabled={loading}
            className="w-full rounded-2xl bg-gradient-to-r from-brand-600 to-cyan-500 py-3.5 text-[15px] font-semibold text-white shadow-float transition active:scale-[.99] disabled:opacity-60"
          >
            {loading ? LOADING_STEPS[stepIndex] : '开始对比'}
          </button>
          <div className="mt-1.5 flex items-center justify-between pb-1 text-[11px] text-ink-500">
            <button type="button" onClick={fillDemo} className="underline underline-offset-4">
              填入示例路线
            </button>
            <span>免费 · 无限次</span>
          </div>
        </div>
      </div>

      <div ref={resultRef}>
        {result && (
          <ResultView
            result={result}
            plans={plans}
            recommendation={recommendation}
            preference={preference}
            onPreferenceChange={changePreference}
            onReset={() => {
              setResult(null);
              setOrigin(null);
              setDestination(null);
              track('plan_reset');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </div>

      <HistoryPanel open={historyOpen} onClose={() => setHistoryOpen(false)} onPick={applyHistory} />
    </div>
  );
}
