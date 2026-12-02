import {
  MAX_WALK_PLAN_M,
  MIN_STATION_GAP_KM,
  STATION_ENTRY_MIN,
  WALK_SPEED_M_PER_MIN,
  WALK_TO_STATION_KM,
} from '@/lib/config/cities';
import { haversineKm } from '@/lib/geo/distance';
import type { ItineraryLeg, MetroLeg, Plan, RouteAnalysis, TransitCandidate } from '@/lib/types';

const EMPTY_METRO: MetroLeg = {
  durationMin: 0,
  cost: 0,
  transferCount: 0,
  walkingM: 0,
  distanceKm: 0,
  stopCount: 0,
  lineSummary: '',
  fareSource: 'estimated',
  busCount: 0,
  busDistanceKm: 0,
  busCost: 0,
};

const NO_RIDE = {
  distanceKm: 0,
  durationMin: 0,
  waitMin: 0,
  fare: 0,
  feasible: true,
};

function planLabel(candidate: TransitCandidate): string {
  if (candidate.key === 'WALK') return '步行接驳';
  return `方案 ${candidate.key}`;
}

function planId(candidate: TransitCandidate): string {
  return candidate.key === 'WALK' ? 'plan-walk' : `plan-${candidate.key.toLowerCase()}`;
}

/** 步行方案的耗时与步行距离 */
function walkMinutes(meters: number): number {
  return Math.max(1, Math.round(meters / WALK_SPEED_M_PER_MIN));
}

function assemblePlan(
  candidate: TransitCandidate,
  analysis: RouteAnalysis,
): Plan {
  const { ride, metro, station, walkToStationM } = candidate;
  const isWalk = candidate.key === 'WALK';

  const totalTimeMin = isWalk
    ? walkMinutes(walkToStationM) + metro.durationMin + STATION_ENTRY_MIN
    : (ride?.waitMin ?? 0) + (ride?.durationMin ?? 0) + metro.durationMin + STATION_ENTRY_MIN;
  const totalCost = Math.round(((ride?.fare ?? 0) + metro.cost) * 10) / 10;
  const totalDistanceKm = Math.round(((ride?.distanceKm ?? 0) + metro.distanceKm) * 10) / 10;
  const walkingM = isWalk ? walkToStationM + metro.walkingM : metro.walkingM;

  let feasible = true;
  let infeasibleReason: string | undefined;

  if (isWalk) {
    if (walkToStationM > MAX_WALK_PLAN_M) {
      feasible = false;
      infeasibleReason = `步行到站约 ${(walkToStationM / 1000).toFixed(1)} 公里，太远了，建议打车接驳`;
    } else if (walkingM > MAX_WALK_PLAN_M + 600) {
      feasible = false;
      infeasibleReason = `全程步行约 ${(walkingM / 1000).toFixed(1)} 公里（含站内换乘与出站），耗时过长`;
    }
  } else if (!ride) {
    feasible = false;
    infeasibleReason = '该接驳点未能获取到打车路径';
  } else if (ride.distanceKm < WALK_TO_STATION_KM) {
    feasible = false;
    infeasibleReason = '该站距离起点不到 1 公里，步行可达，不建议打车';
  }

  if (candidate.key === 'B' && analysis.candidates[0]?.key === 'A') {
    const gap = haversineKm(analysis.candidates[0].station, station);
    if (gap < MIN_STATION_GAP_KM) {
      feasible = false;
      infeasibleReason = `与上一接驳站相距仅 ${gap.toFixed(1)} 公里，打车意义不大`;
    }
  }

  return {
    id: planId(candidate),
    label: planLabel(candidate),
    kind: isWalk ? 'walk' : 'combined',
    station,
    ride: ride ?? NO_RIDE,
    metro,
    totalTimeMin,
    totalCost,
    totalDistanceKm,
    transferCount: metro.transferCount,
    walkingM,
    walkToStationM,
    badges: [],
    itinerary: candidate.itinerary,
    score: 0,
    feasible,
    infeasibleReason,
  };
}

/** 把路线分析结果组装成多个可对比方案 */
export function buildPlans(analysis: RouteAnalysis): Plan[] {
  return analysis.candidates.map((c) => assemblePlan(c, analysis));
}

/** 全程打车方案（作为参考基线，也用于「直接打车」模式） */
export function buildTaxiPlan(analysis: RouteAnalysis): Plan | null {
  const ride = analysis.directRide;
  if (!ride) return null;

  const itinerary: ItineraryLeg[] = [
    {
      kind: 'taxi',
      title: '打车',
      from: analysis.origin.name,
      to: analysis.destination.name,
      distanceKm: ride.distanceKm,
      durationMin: Math.round(ride.waitMin + ride.durationMin),
      cost: ride.fare,
    },
  ];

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
    walkToStationM: 0,
    badges: [],
    itinerary,
    score: 0,
    feasible: ride.feasible,
    infeasibleReason: ride.feasible ? undefined : ride.note,
  };
}
