import { MIN_STATION_GAP_KM, WALK_TO_STATION_KM } from '@/lib/config/cities';
import { haversineKm } from '@/lib/geo/distance';
import type { MetroLeg, MetroStop, Plan, RouteAnalysis } from '@/lib/types';

/** 进站安检 + 走到站台的时间，两方案一致 */
const STATION_ENTRY_MIN = 2;

const EMPTY_METRO: MetroLeg = {
  durationMin: 0,
  cost: 0,
  transferCount: 0,
  walkingM: 0,
  distanceKm: 0,
  stopCount: 0,
  lineSummary: '',
  fareSource: 'estimated',
};

function assemblePlan(
  label: string,
  station: MetroStop,
  ride: RouteAnalysis['rideA'],
  metro: MetroLeg,
  analysis: RouteAnalysis,
): Plan {
  const base = {
    id: `plan-${label.toLowerCase()}`,
    label,
    kind: 'combined' as const,
    station,
    metro,
    transferCount: metro.transferCount,
    walkingM: metro.walkingM,
  };

  if (!ride) {
    return {
      ...base,
      ride: { distanceKm: 0, durationMin: 0, waitMin: 0, fare: 0, feasible: false },
      totalTimeMin: 0,
      totalCost: 0,
      totalDistanceKm: 0,
      score: Number.POSITIVE_INFINITY,
      feasible: false,
      infeasibleReason: '该接驳点未能获取到打车路径',
    };
  }

  const totalTimeMin = ride.waitMin + ride.durationMin + metro.durationMin + STATION_ENTRY_MIN;
  const totalCost = Math.round((ride.fare + metro.cost) * 10) / 10;
  const totalDistanceKm = Math.round((ride.distanceKm + metro.distanceKm) * 10) / 10;

  let feasible = ride.feasible;
  let infeasibleReason: string | undefined;
  if (!ride.feasible) {
    infeasibleReason = ride.note || '该接驳点不可用';
  } else if (ride.distanceKm < WALK_TO_STATION_KM) {
    feasible = false;
    infeasibleReason = '该站距离起点不到 1 公里，步行可达，不建议打车';
  }

  if (label === 'B' && analysis.candidateA) {
    const gap = haversineKm(analysis.candidateA, station);
    if (gap < MIN_STATION_GAP_KM) {
      feasible = false;
      infeasibleReason = `与上一接驳站相距仅 ${gap.toFixed(1)} 公里，打车意义不大`;
    }
  }

  return {
    ...base,
    ride,
    totalTimeMin,
    totalCost,
    totalDistanceKm,
    score: 0,
    feasible,
    infeasibleReason,
  };
}

/** 把路线分析结果组装成 A/B 两套可对比方案 */
export function buildPlans(analysis: RouteAnalysis): Plan[] {
  const plans: Plan[] = [];
  if (!analysis.candidateA) return plans;

  plans.push(
    assemblePlan('A', analysis.candidateA, analysis.rideA, analysis.metroFromA, analysis),
  );

  if (analysis.candidateB && analysis.metroFromB) {
    plans.push(
      assemblePlan('B', analysis.candidateB, analysis.rideB, analysis.metroFromB, analysis),
    );
  }
  return plans;
}

/** 全程打车方案（作为参考基线，也用于「直接打车」模式） */
export function buildTaxiPlan(analysis: RouteAnalysis): Plan | null {
  const ride = analysis.directRide;
  if (!ride) return null;

  return {
    id: 'plan-taxi',
    label: '全程打车',
    kind: 'taxi',
    station: {
      name: analysis.destination.name,
      lng: analysis.destination.lng,
      lat: analysis.destination.lat,
      order: 0,
      lines: [],
      isTransfer: false,
    },
    ride,
    metro: EMPTY_METRO,
    totalTimeMin: ride.waitMin + ride.durationMin,
    totalCost: Math.round(ride.fare * 10) / 10,
    totalDistanceKm: Math.round(ride.distanceKm * 10) / 10,
    transferCount: 0,
    walkingM: 0,
    score: 0,
    feasible: ride.feasible,
    infeasibleReason: ride.feasible ? undefined : ride.note,
  };
}

/** 生成对比差值（B - A），供前端表格直接渲染 */
export interface PlanDiff {
  timeMin: number;
  cost: number;
  distanceKm: number;
  transfer: number;
  walkingM: number;
}

export function diffPlans(plans: Plan[]): PlanDiff | null {
  const a = plans.find((p) => p.label === 'A');
  const b = plans.find((p) => p.label === 'B');
  if (!a || !b) return null;
  return {
    timeMin: Math.round((b.totalTimeMin - a.totalTimeMin) * 10) / 10,
    cost: Math.round((b.totalCost - a.totalCost) * 10) / 10,
    distanceKm: Math.round((b.totalDistanceKm - a.totalDistanceKm) * 10) / 10,
    transfer: b.transferCount - a.transferCount,
    walkingM: b.walkingM - a.walkingM,
  };
}
