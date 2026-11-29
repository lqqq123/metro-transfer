import { AmapError, hasAmapKey, planDriving, planTransit, regeocode } from '@/lib/amap/client';
import {
  buildMetroLegFromTransit,
  extractMetroStops,
  parseDriving,
  pickBestTransitRoute,
} from '@/lib/amap/parse';
import {
  MAX_TAXI_KM,
  MIN_STATION_GAP_KM,
  NATIONAL_DEFAULT,
  WALK_TO_STATION_KM,
  resolveCityConfig,
} from '@/lib/config/cities';
import type { CityFareConfig } from '@/lib/config/cities';
import { buildRideSegment } from '@/lib/fare/taxiFare';
import { toCityAdcode } from '@/lib/geo/adcode';
import { haversineKm } from '@/lib/geo/distance';
import { buildMockAnalysis } from '@/lib/mock/shenyang';
import type { GeoPoint, MetroLeg, MetroStop, RideSegment, RouteAnalysis, TravelMode } from '@/lib/types';

export class PlanError extends Error {
  code: 'NO_METRO' | 'NO_ROUTE' | 'UPSTREAM';
  constructor(code: PlanError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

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

function emptyAnalysis(
  origin: GeoPoint,
  destination: GeoPoint,
  travelMode: TravelMode,
  fareCity: string,
  notice: string,
): RouteAnalysis {
  return {
    mode: 'live',
    travelMode,
    fareCity,
    origin,
    destination,
    hasMetro: false,
    metroStops: [],
    transferCount: 0,
    metroFromA: EMPTY_METRO,
    candidateA: null,
    candidateB: null,
    rideA: null,
    rideB: null,
    metroFromB: null,
    directRide: null,
    routeSummary: '',
    notice,
  };
}

/**
 * 候选站规则：
 * A = 第一个地铁站；
 * B 优先取「第一个换乘站」（可少换乘一次，最有对比价值），
 * 若换乘站太近或太远，则退化为第一个距离 A ≥2 公里的站。
 */
function pickCandidates(stops: MetroStop[]): { a: MetroStop | null; b: MetroStop | null } {
  if (stops.length === 0) return { a: null, b: null };
  const a = stops[0];
  const gap = (s: MetroStop) => haversineKm(a, s);
  const later = stops.slice(1);

  const transfer = later.find(
    (s) => s.isTransfer && gap(s) >= MIN_STATION_GAP_KM && gap(s) <= MAX_TAXI_KM,
  );
  const b = transfer ?? later.find((s) => gap(s) >= MIN_STATION_GAP_KM) ?? null;
  return { a, b };
}

/** 起点没有 adcode 时，用逆地理编码补上城市 */
async function resolveOriginCity(point: GeoPoint): Promise<string | undefined> {
  if (point.adcode) return point.adcode;
  try {
    const json = await regeocode(point.lng, point.lat);
    const comp = (json.regeocode as { addressComponent?: { adcode?: string } } | undefined)
      ?.addressComponent;
    return toCityAdcode(comp?.adcode);
  } catch {
    return undefined;
  }
}

/** 打车费按同行人数分摊，保留一位小数 */
function splitRide(ride: RideSegment | null, passengers: number): RideSegment | null {
  if (!ride || passengers <= 1) return ride;
  return { ...ride, fare: Math.round((ride.fare / passengers) * 10) / 10 };
}

/**
 * 统一入口：把「起点 + 终点」变成带 A/B 候选站的结构化路线分析。
 * 城市由起点坐标决定，计价参数按起点城市匹配。
 */
export async function analyzeRoute(
  origin: GeoPoint,
  destination: GeoPoint,
  travelMode: TravelMode = 'transit',
  passengers = 1,
): Promise<RouteAnalysis> {
  if (!hasAmapKey()) {
    const mock = buildMockAnalysis(origin, destination, travelMode);
    if (passengers > 1) {
      mock.rideA = splitRide(mock.rideA, passengers);
      mock.rideB = splitRide(mock.rideB, passengers);
      mock.directRide = splitRide(mock.directRide, passengers);
    }
    return mock;
  }

  const adcode = await resolveOriginCity(origin);
  const config = resolveCityConfig(adcode);
  // 逆地理编码失败时，用 POI 返回的城市名兜底（高德接口支持 adcode 或城市名）
  const city = adcode || origin.cityName;
  const fareCity =
    config === NATIONAL_DEFAULT
      ? origin.cityName
        ? `${origin.cityName}（按全国默认运价）`
        : config.cityName
      : config.cityName;

  // 直接打车：只需驾车路径
  if (travelMode === 'taxi') {
    const drive = await safeDrive(origin, destination, city);
    if (!drive) throw new PlanError('UPSTREAM', '未能获取驾车路线，请稍后重试');
    const analysis = emptyAnalysis(origin, destination, travelMode, fareCity, '');
    analysis.directRide = splitRide(
      buildRideSegment(drive.distanceKm, drive.durationMin, config),
      passengers,
    );
    return analysis;
  }

  let transitJson: Record<string, unknown>;
  try {
    transitJson = await planTransit(origin, destination, city);
  } catch (err) {
    const message = err instanceof AmapError ? err.message : '公共交通规划请求失败';
    throw new PlanError('UPSTREAM', message);
  }

  const bestRoute = pickBestTransitRoute(transitJson);
  if (!bestRoute) {
    return emptyAnalysis(
      origin,
      destination,
      travelMode,
      fareCity,
      '这条路线没有可用的地铁方案，暂时无法做接驳对比。可以切到「直接打车」看看全程打车。',
    );
  }

  const metroStops = extractMetroStops(bestRoute);
  const metroFromA = buildMetroLegFromTransit(bestRoute, config);
  const { a, b } = pickCandidates(metroStops);
  const transferCount = metroFromA.transferCount;

  if (!a) {
    return emptyAnalysis(
      origin,
      destination,
      travelMode,
      fareCity,
      '这条路线没有可用的地铁方案，暂时无法做接驳对比。可以切到「直接打车」看看全程打车。',
    );
  }

  const [driveA, driveB, driveDirect] = await Promise.all([
    safeDrive(origin, a, city),
    b ? safeDrive(origin, b, city) : Promise.resolve(null),
    safeDrive(origin, destination, city),
  ]);

  const rideA = driveA
    ? splitRide(buildRideSegment(driveA.distanceKm, driveA.durationMin, config), passengers)
    : null;
  const rideB = driveB
    ? splitRide(buildRideSegment(driveB.distanceKm, driveB.durationMin, config), passengers)
    : null;
  const directRide = driveDirect
    ? splitRide(buildRideSegment(driveDirect.distanceKm, driveDirect.durationMin, config), passengers)
    : null;

  let metroFromB = null;
  if (b) {
    try {
      const transitB = await planTransit(b, destination, city);
      const bestB = pickBestTransitRoute(transitB);
      metroFromB = bestB ? buildMetroLegFromTransit(bestB, config) : null;
    } catch {
      metroFromB = null;
    }
  }

  const routeSummary = `${metroFromA.lineSummary}，共 ${metroStops.length} 站，换乘 ${transferCount} 次`;

  let notice: string | undefined;
  if (metroStops.length === 1) {
    notice = '这条线路只有 1 个地铁站（无需换乘），仅展示单方案。';
  }

  let warning: string | undefined;
  if (rideA && rideA.distanceKm < WALK_TO_STATION_KM) {
    warning = '首个地铁站距离起点很近，可能步行更快，打车方案仅供参考。';
  }

  return {
    mode: 'live',
    travelMode,
    fareCity,
    origin,
    destination,
    hasMetro: true,
    metroStops,
    transferCount,
    metroFromA,
    candidateA: a,
    candidateB: b,
    rideA,
    rideB,
    metroFromB,
    directRide,
    routeSummary,
    notice,
    warning,
  };
}

async function safeDrive(
  origin: GeoPoint,
  target: GeoPoint,
  city?: string,
): Promise<{ distanceKm: number; durationMin: number } | null> {
  try {
    const json = await planDriving(origin, target, city);
    return parseDriving(json);
  } catch {
    return null;
  }
}

export type { CityFareConfig };
