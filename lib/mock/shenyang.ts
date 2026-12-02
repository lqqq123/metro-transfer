import { shenyang } from '@/lib/config/cities';
import { buildRideSegment } from '@/lib/fare/taxiFare';
import type {
  GeoPoint,
  ItineraryLeg,
  MetroLeg,
  MetroStop,
  RouteAnalysis,
  TravelMode,
} from '@/lib/types';

/** 演示用站点序列（沈阳地铁 1 号线 → 青年大街换乘 2 号线 → 沈阳北站方向） */
const MOCK_STATIONS: Omit<MetroStop, 'order' | 'isTransfer'>[] = [
  { name: '开发大道站', lng: 123.2845, lat: 41.7702, lines: ['地铁1号线'] },
  { name: '云峰北街站', lng: 123.3012, lat: 41.7758, lines: ['地铁1号线'] },
  { name: '铁西广场站', lng: 123.3187, lat: 41.7801, lines: ['地铁1号线'] },
  { name: '保工街站', lng: 123.3341, lat: 41.7826, lines: ['地铁1号线'] },
  { name: '启工街站', lng: 123.3489, lat: 41.7842, lines: ['地铁1号线'] },
  { name: '重工街站', lng: 123.3612, lat: 41.7855, lines: ['地铁1号线'] },
  { name: '沈阳站', lng: 123.4041, lat: 41.7889, lines: ['地铁1号线'] },
  { name: '太原街站', lng: 123.4152, lat: 41.7892, lines: ['地铁1号线'] },
  { name: '南市场站', lng: 123.4231, lat: 41.7891, lines: ['地铁1号线'] },
  { name: '青年大街站', lng: 123.4321, lat: 41.789, lines: ['地铁1号线', '地铁2号线'] },
  { name: '市府广场站', lng: 123.4362, lat: 41.7987, lines: ['地铁2号线'] },
  { name: '金融中心站', lng: 123.4369, lat: 41.8079, lines: ['地铁2号线'] },
  { name: '沈阳北站', lng: 123.4371, lat: 41.8221, lines: ['地铁2号线'] },
];

function metroFromA(): MetroLeg {
  return {
    durationMin: 38,
    cost: 4,
    transferCount: 1,
    walkingM: 480,
    distanceKm: 13.2,
    stopCount: 13,
    lineSummary: '地铁1号线 → 换乘 地铁2号线',
    fareSource: 'estimated',
    busCount: 0,
    busDistanceKm: 0,
    busCost: 0,
  };
}

function metroFromB(): MetroLeg {
  return {
    durationMin: 13,
    cost: 2,
    transferCount: 0,
    walkingM: 220,
    distanceKm: 4.1,
    stopCount: 4,
    lineSummary: '地铁2号线',
    fareSource: 'estimated',
    busCount: 0,
    busDistanceKm: 0,
    busCost: 0,
  };
}

function itineraryFromA(): ItineraryLeg[] {
  return [
    { kind: 'metro', title: '地铁1号线', from: '开发大道站', to: '青年大街站', distanceKm: 9.1, durationMin: 24, stopCount: 9, cost: 4 },
    { kind: 'walk', title: '站内换乘', from: '', to: '', distanceKm: 0.2, durationMin: 4 },
    { kind: 'metro', title: '地铁2号线', from: '青年大街站', to: '沈阳北站', distanceKm: 4.1, durationMin: 10, stopCount: 4 },
    { kind: 'walk', title: '出站步行', from: '', to: '', distanceKm: 0.3, durationMin: 4 },
  ];
}

function itineraryFromB(): ItineraryLeg[] {
  return [
    { kind: 'metro', title: '地铁2号线', from: '青年大街站', to: '沈阳北站', distanceKm: 4.1, durationMin: 10, stopCount: 4, cost: 2 },
    { kind: 'walk', title: '出站步行', from: '', to: '', distanceKm: 0.2, durationMin: 3 },
  ];
}

/**
 * 未配置高德 Key 时的演示数据：保留用户输入的起终点名称，
 * 站点与数值使用固定样例，页面会显著标注「演示数据」。
 */
export function buildMockAnalysis(
  origin: GeoPoint,
  destination: GeoPoint,
  travelMode: TravelMode = 'transit',
): RouteAnalysis {
  const directRide = buildRideSegment(12.6, 26, shenyang);

  if (travelMode === 'taxi') {
    return {
      mode: 'mock',
      travelMode,
      fareCity: '沈阳（演示）',
      origin,
      destination,
      hasMetro: false,
      metroStops: [],
      transferCount: 0,
      candidates: [],
      directRide,
      routeSummary: '',
      warning: '当前未配置高德 Key，展示的是内置演示数据，数字不代表真实路线。',
    };
  }

  const stops: MetroStop[] = MOCK_STATIONS.map((s, i) => ({
    ...s,
    order: i + 1,
    isTransfer: s.lines.length > 1,
  }));

  const rideA = buildRideSegment(3.4, 11, shenyang);
  const rideB = buildRideSegment(9.8, 22, shenyang);

  return {
    mode: 'mock',
    travelMode,
    fareCity: '沈阳（演示）',
    origin,
    destination,
    hasMetro: true,
    metroStops: stops,
    transferCount: 1,
    candidates: [
      {
        key: 'A',
        station: stops[0],
        ride: rideA,
        walkToStationM: 0,
        metro: metroFromA(),
        itinerary: [
          { kind: 'taxi', title: '打车', from: origin.name, to: stops[0].name, distanceKm: 3.4, durationMin: 16, cost: rideA.fare },
          ...itineraryFromA(),
        ],
      },
      {
        key: 'B',
        station: stops[9],
        ride: rideB,
        walkToStationM: 0,
        metro: metroFromB(),
        itinerary: [
          { kind: 'taxi', title: '打车', from: origin.name, to: stops[9].name, distanceKm: 9.8, durationMin: 27, cost: rideB.fare },
          ...itineraryFromB(),
        ],
      },
      {
        key: 'WALK',
        station: stops[0],
        ride: null,
        walkToStationM: 1200,
        metro: metroFromA(),
        itinerary: [
          { kind: 'walk', title: '步行到站', from: origin.name, to: stops[0].name, distanceKm: 1.2, durationMin: 16 },
          ...itineraryFromA(),
        ],
      },
    ],
    directRide,
    routeSummary: '地铁1号线 → 换乘 地铁2号线，共 13 站，换乘 1 次',
    warning: '当前未配置高德 Key，展示的是内置演示数据，数字不代表真实路线。',
  };
}

export const MOCK_ORIGIN: GeoPoint = {
  name: '沈阳工业大学（中央校区）',
  lng: 123.2612,
  lat: 41.7568,
  address: '辽宁省沈阳市铁西区',
};

export const MOCK_DESTINATION: GeoPoint = {
  name: '沈阳北站',
  lng: 123.4371,
  lat: 41.8221,
  address: '辽宁省沈阳市沈河区北站路',
};
