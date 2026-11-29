import type { CityFareConfig } from '@/lib/config/cities';
import type { RideSegment } from '@/lib/types';

export interface TaxiFareBreakdown {
  baseFare: number;
  distanceFare: number;
  timeFare: number;
  total: number;
}

/**
 * 打车费估算：
 * 起步价 + max(0, 里程 - 起步里程) × 里程单价 + 车程分钟 × 时长单价
 * 结果四舍五入到 0.1 元。
 */
export function estimateTaxiFare(
  distanceKm: number,
  durationMin: number,
  config: CityFareConfig,
): TaxiFareBreakdown {
  const distanceFare = Math.max(0, distanceKm - config.baseDistanceKm) * config.pricePerKm;
  const timeFare = durationMin * config.pricePerMin;
  const total = Math.round((config.baseFare + distanceFare + timeFare) * 10) / 10;
  return {
    baseFare: config.baseFare,
    distanceFare: Math.round(distanceFare * 10) / 10,
    timeFare: Math.round(timeFare * 10) / 10,
    total,
  };
}

/** 把驾车接口返回的里程/时长包装成打车段 */
export function buildRideSegment(
  distanceKm: number,
  durationMin: number,
  config: CityFareConfig,
): RideSegment {
  const fare = estimateTaxiFare(distanceKm, durationMin, config);
  return {
    distanceKm: Math.round(distanceKm * 10) / 10,
    durationMin: Math.round(durationMin),
    waitMin: config.averageWaitMin,
    fare: fare.total,
    feasible: true,
  };
}
