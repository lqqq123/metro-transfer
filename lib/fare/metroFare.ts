import type { CityFareConfig } from '@/lib/config/cities';

type MetroFareRule = Pick<CityFareConfig, 'metroTiers' | 'metroExtra'>;

/** 按城市的地铁里程阶梯计价，超出最高阶梯按「每 N 公里加 X 元」递增 */
export function estimateMetroFare(distanceKm: number, rule: MetroFareRule): number {
  const tiers = rule.metroTiers;
  if (distanceKm <= 0) return tiers[0]?.fare ?? 2;

  for (const tier of tiers) {
    if (distanceKm <= tier.upToKm) return tier.fare;
  }

  const last = tiers[tiers.length - 1];
  const extra = Math.ceil((distanceKm - last.upToKm) / rule.metroExtra.perKm);
  return last.fare + extra * rule.metroExtra.fare;
}
