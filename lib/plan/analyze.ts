import { AmapError, hasAmapKey, planDriving, planTransit, regeocode } from '@/lib/amap/client';
import {
  buildItinerary,
  buildTransitLeg,
  extractMetroStops,
  firstBoardingIndex,
  parseDriving,
  pickTransitRoute,
} from '@/lib/amap/parse';
import {
  DEFAULT_CONSTRAINTS,
  MAX_TAXI_KM,
  MAX_WALK_TO_STATION_M,
  MIN_STATION_GAP_KM,
  NATIONAL_DEFAULT,
  resolveCityConfig,
} from '@/lib/config/cities';
import type { CityFareConfig } from '@/lib/config/cities';
import { buildRideSegment } from '@/lib/fare/taxiFare';
import { toCityAdcode } from '@/lib/geo/adcode';
import { haversineKm } from '@/lib/geo/distance';
import { buildMockAnalysis } from '@/lib/mock/shenyang';
import type {
  GeoPoint,
  ItineraryLeg,
  MetroLeg,
  MetroStop,
  PlanConstraints,
  RideSegment,
  RouteAnalysis,
  TransitCandidate,
  TravelMode,
} from '@/lib/types';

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
  busCount: 0,
  busDistanceKm: 0,
  busCost: 0,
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
    candidates: [],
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
function pickStationB(stops: MetroStop[]): MetroStop | null {
  if (stops.length < 2) return null;
  const a = stops[0];
  const gap = (s: MetroStop) => haversineKm(a, s);
  const later = stops.slice(1);

  const transfer = later.find(
    (s) => s.isTransfer && gap(s) >= MIN_STATION_GAP_KM && gap(s) <= MAX_TAXI_KM,
  );
  return transfer ?? later.find((s) => gap(s) >= MIN_STATION_GAP_KM) ?? null;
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

/** 起点到接驳站的步行距离（路网系数 1.3 修正直线距离） */
function walkDistanceM(origin: GeoPoint, station: MetroStop): number {
  return Math.round(haversineKm(origin, station) * 1000 * 1.3);
}

function buildTaxiLeg(from: string, to: string, ride: RideSegment): ItineraryLeg {
  return {
    kind: 'taxi',
    title: '打车',
    from,
    to,
    distanceKm: ride.distanceKm,
    durationMin: Math.round(ride.waitMin + ride.durationMin),
    cost: ride.fare,
  };
}

/**
 * 统一入口：把「起点 + 终点」变成带候选接驳站的结构化路线分析。
 * 城市由起点坐标决定，计价参数按起点城市匹配；allowBus 决定是否接受公交段。
 */
export async function analyzeRoute(
  origin: GeoPoint,
  destination: GeoPoint,
  travelMode: TravelMode = 'transit',
  passengers = 1,
  constraints: PlanConstraints = DEFAULT_CONSTRAINTS,
): Promise<RouteAnalysis> {
  if (!hasAmapKey()) {
    const mock = buildMockAnalysis(origin, destination, travelMode);
    if (passengers > 1) {
      mock.directRide = splitRide(mock.directRide, passengers);
      mock.candidates = mock.candidates.map((c) => ({
        ...c,
        ride: splitRide(c.ride, passengers),
      }));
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

  const needTaxi = constraints.taxiStrategy !== 'none';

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

  const route = pickTransitRoute(transitJson, { allowBus: constraints.allowBus });
  if (!route) {
    return emptyAnalysis(
      origin,
      destination,
      travelMode,
      fareCity,
      constraints.allowBus
        ? '这条路线没有可用的公共交通方案，可以切到「直接打车」看看全程打车。'
        : '没有找到纯地铁方案。可以打开「可坐公交」再试，或切到「直接打车」。',
    );
  }

  const metroStops = extractMetroStops(route);
  if (metroStops.length === 0) {
    return emptyAnalysis(
      origin,
      destination,
      travelMode,
      fareCity,
      '这条路线没有可用的地铁方案，可以切到「直接打车」看看全程打车。',
    );
  }

  const boardIndex = firstBoardingIndex(route);
  const metroFromA = buildTransitLeg(route, {
    startIndex: boardIndex,
    useApiCost: true,
    fareRule: config,
  });
  const fullItinerary = buildItinerary(route, 0);

  const candidateA = metroStops[0];
  const candidateB = pickStationB(metroStops);

  const [driveA, driveB, driveDirect] = await Promise.all([
    needTaxi ? safeDrive(origin, candidateA, city) : Promise.resolve(null),
    needTaxi && candidateB ? safeDrive(origin, candidateB, city) : Promise.resolve(null),
    needTaxi ? safeDrive(origin, destination, city) : Promise.resolve(null),
  ]);

  const candidates: TransitCandidate[] = [];

  // A：打车到第一个地铁站
  if (needTaxi && driveA) {
    const ride = splitRide(
      buildRideSegment(driveA.distanceKm, driveA.durationMin, config),
      passengers,
    );
    candidates.push({
      key: 'A',
      station: candidateA,
      ride,
      walkToStationM: 0,
      metro: metroFromA,
      itinerary: ride
        ? [
            buildTaxiLeg(origin.name, candidateA.name, ride),
            ...buildItinerary(route, boardIndex, { skipLeadingWalk: true }),
          ]
        : buildItinerary(route, 0),
    });
  }

  // B：打车到换乘站，换乘更少
  let metroFromB: MetroLeg | null = null;
  if (candidateB) {
    try {
      const transitB = await planTransit(candidateB, destination, city);
      const routeB = pickTransitRoute(transitB, { allowBus: constraints.allowBus });
      if (routeB) {
        metroFromB = buildTransitLeg(routeB, {
          startIndex: firstBoardingIndex(routeB),
          useApiCost: true,
          fareRule: config,
        });
        const rideB = driveB
          ? splitRide(buildRideSegment(driveB.distanceKm, driveB.durationMin, config), passengers)
          : null;
        if (rideB) {
          candidates.push({
            key: 'B',
            station: candidateB,
            ride: rideB,
            walkToStationM: 0,
            metro: metroFromB,
            itinerary: [
              buildTaxiLeg(origin.name, candidateB.name, rideB),
              ...buildItinerary(routeB, 0, { skipLeadingWalk: true }),
            ],
          });
        }
      }
    } catch {
      metroFromB = null;
    }
  }

  // WALK：不打车，步行 + 公共交通
  const firstWalk = fullItinerary.find((leg) => leg.kind === 'walk');
  const walkToStationM = firstWalk?.distanceKm
    ? Math.round(firstWalk.distanceKm * 1000)
    : walkDistanceM(origin, candidateA);

  candidates.push({
    key: 'WALK',
    station: candidateA,
    ride: null,
    walkToStationM,
    metro: buildTransitLeg(route, {
      startIndex: 0,
      useApiCost: true,
      fareRule: config,
    }),
    itinerary: fullItinerary,
  });

  const directRide = driveDirect
    ? splitRide(buildRideSegment(driveDirect.distanceKm, driveDirect.durationMin, config), passengers)
    : null;

  const busCount = metroFromA.busCount;
  const routeSummary = `${metroFromA.lineSummary}，共 ${metroStops.length} 站，换乘 ${metroFromA.transferCount} 次${
    busCount > 0 ? `，含 ${busCount} 段公交` : ''
  }`;

  let notice: string | undefined;
  if (metroStops.length === 1) {
    notice = '这条线路只有 1 个地铁站（无需换乘），仅展示单方案。';
  }

  let warning: string | undefined;
  if (walkToStationM > MAX_WALK_TO_STATION_M) {
    warning = `距离最近的地铁站约 ${(walkToStationM / 1000).toFixed(1)} 公里，步行方案时间较长，建议打车接驳。`;
  }

  return {
    mode: 'live',
    travelMode,
    fareCity,
    origin,
    destination,
    hasMetro: true,
    metroStops,
    transferCount: metroFromA.transferCount,
    candidates,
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
