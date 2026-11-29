import { NextResponse } from 'next/server';
import { hasAmapKey } from '@/lib/amap/client';
import { buildPlans, buildTaxiPlan } from '@/lib/plan/buildPlans';
import { analyzeRoute, PlanError } from '@/lib/plan/analyze';
import { recommendPlan, scorePlans } from '@/lib/plan/recommend';
import type { GeoPoint, PlanResult, Preference, TravelMode } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DISCLAIMERS = [
  '打车费用按城市计价规则估算，受路况、时段与平台计价影响，仅供参考。',
  '地铁耗时与票价以高德返回结果为准；缺失时按里程规则估算并标注。',
  '地铁运营时刻、限流与临时调整请以官方公告为准。',
];

const PREFERENCES: Preference[] = ['time', 'money', 'balance'];

function parsePoint(input: unknown): GeoPoint | null {
  if (!input || typeof input !== 'object') return null;
  const p = input as Record<string, unknown>;
  const lng = Number(p.lng);
  const lat = Number(p.lat);
  const name = typeof p.name === 'string' ? p.name.trim() : '';
  if (!name || !Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  return {
    name,
    lng,
    lat,
    address: typeof p.address === 'string' ? p.address : undefined,
    adcode: typeof p.adcode === 'string' ? p.adcode : undefined,
    cityName: typeof p.cityName === 'string' ? p.cityName : undefined,
  };
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, code: 'BAD_REQUEST', message: '请求格式有误' }, { status: 400 });
  }

  const raw = body as Record<string, unknown>;
  const origin = parsePoint(raw?.origin);
  const destination = parsePoint(raw?.destination);
  const preference = PREFERENCES.includes(raw?.preference as Preference)
    ? (raw.preference as Preference)
    : 'balance';
  const travelMode: TravelMode = raw?.travelMode === 'taxi' ? 'taxi' : 'transit';
  const passengers = Math.min(4, Math.max(1, Math.round(Number(raw?.passengers) || 1)));

  if (!origin || !destination) {
    return NextResponse.json(
      { ok: false, code: 'BAD_REQUEST', message: '起点和终点都需要名称与坐标' },
      { status: 400 },
    );
  }

  const samePoint = origin.name === destination.name &&
    Math.abs(origin.lng - destination.lng) < 1e-6 &&
    Math.abs(origin.lat - destination.lat) < 1e-6;

  if (samePoint) {
    return NextResponse.json(
      { ok: false, code: 'SAME_POINT', message: '起点和终点不能一样' },
      { status: 400 },
    );
  }

  // 接入了真实接口时，必须是下拉选中的具体地点，否则没有有效坐标
  if (hasAmapKey() && (origin.lng === 0 || destination.lng === 0)) {
    return NextResponse.json(
      { ok: false, code: 'BAD_REQUEST', message: '请从下拉列表中选择具体地点，或直接点「定位」' },
      { status: 400 },
    );
  }

  try {
    const analysis = await analyzeRoute(origin, destination, travelMode, passengers);
    const taxiPlan = buildTaxiPlan(analysis);

    let plans;
    let recommendation;
    if (travelMode === 'taxi') {
      plans = scorePlans(taxiPlan ? [taxiPlan] : [], preference);
      recommendation = recommendPlan(plans, preference);
    } else {
      // 公共交通模式下把「全程打车」也作为候选参与评分，
      // 这样「省时优先」时它会自然胜出，而不是被硬塞进地铁方案里。
      const combined = buildPlans(analysis);
      const candidates = taxiPlan && taxiPlan.feasible ? [...combined, taxiPlan] : combined;
      plans = scorePlans(candidates, preference);
      recommendation = recommendPlan(plans, preference, taxiPlan);
    }

    const result: PlanResult = {
      ok: true,
      mode: analysis.mode,
      travelMode,
      fareCity: analysis.fareCity,
      passengers,
      origin,
      destination,
      preference,
      hasMetro: analysis.hasMetro,
      routeSummary: analysis.routeSummary,
      metroStops: analysis.metroStops,
      plans,
      taxiPlan: travelMode === 'transit' ? taxiPlan : null,
      recommendation,
      notice: analysis.notice,
      warning: analysis.warning,
      disclaimers:
        passengers > 1
          ? [...DISCLAIMERS, `打车费已按 ${passengers} 人分摊，方案金额均为人均。`]
          : DISCLAIMERS,
    };

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof PlanError) {
      return NextResponse.json(
        { ok: false, code: err.code, message: err.message },
        { status: err.code === 'UPSTREAM' ? 502 : 404 },
      );
    }
    const message = err instanceof Error ? err.message : '未知错误';
    return NextResponse.json(
      { ok: false, code: 'UPSTREAM', message: `路线解析失败：${message}` },
      { status: 502 },
    );
  }
}
