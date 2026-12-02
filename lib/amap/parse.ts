import { BUS_FARE, NATIONAL_DEFAULT } from '@/lib/config/cities';
import { estimateMetroFare } from '@/lib/fare/metroFare';
import { parseAmapLocation } from '@/lib/geo/distance';
import type { ItineraryLeg, MetroLeg, MetroStop } from '@/lib/types';

interface AmapStop {
  name: string;
  location: string;
}

interface AmapBusline {
  name: string;
  type: string;
  distance: string;
  duration: string;
  via_num: string;
  departure_stop: AmapStop;
  arrival_stop: AmapStop;
  via_stops?: { name: string; location: string }[];
}

interface AmapBus {
  buslines: AmapBusline[];
}

interface AmapSegment {
  walking?: { distance: string; duration: string } | unknown[];
  bus?: AmapBus | unknown[];
  railway?: unknown;
  taxi?: unknown;
}

export interface AmapTransit {
  cost?: string;
  duration: string;
  distance: string;
  walking_distance?: string;
  segments: AmapSegment[];
}

/**
 * 高德对「不存在的字段」返回的是空数组 []，而不是 undefined。
 * [] 在 JavaScript 里是真值，直接用 if (seg.bus) 会误判，
 * 所以统一在这里归一化成对象或 null。
 */
function normalize<T>(value: T | unknown[] | undefined | null): T | null {
  if (!value) return null;
  if (Array.isArray(value)) return value.length > 0 ? (value[0] as T) : null;
  return value as T;
}

const getBus = (seg: AmapSegment) => normalize<AmapBus>(seg.bus);
const getWalking = (seg: AmapSegment) =>
  normalize<{ distance: string; duration: string }>(seg.walking);
const isMetroLine = (line: AmapBusline) => (line.type || '').includes('地铁');

/** 每段取第一条线路作为实际乘坐线路（高德把备选线路并列在同段里） */
function segmentLine(seg: AmapSegment): AmapBusline | null {
  return (getBus(seg)?.buslines || [])[0] ?? null;
}

/** 所有「乘坐」段（含地铁与公交），用于统计换乘次数 */
function ridingSegments(transit: AmapTransit): { index: number; line: AmapBusline }[] {
  const result: { index: number; line: AmapBusline }[] = [];
  (transit.segments || []).forEach((seg, index) => {
    const line = segmentLine(seg);
    if (line) result.push({ index, line });
  });
  return result;
}

/** 是否只坐地铁（不含任何公交段） */
function isPureMetroRoute(transit: AmapTransit): boolean {
  const rides = ridingSegments(transit);
  if (rides.length === 0) return false;
  if (!rides.some((r) => isMetroLine(r.line))) return false;
  if (rides.some((r) => !isMetroLine(r.line))) return false;
  return true;
}

/**
 * 从公交换乘方案里挑选一条可用路线。
 * allowBus=false 时只接受纯地铁方案；true 时允许地铁 + 公交组合。
 * 多条候选时取总耗时最短的一条。
 */
export function pickTransitRoute(
  json: Record<string, unknown>,
  opts: { allowBus: boolean },
): AmapTransit | null {
  const route = json.route as { transits?: AmapTransit[] } | undefined;
  const transits = route?.transits;
  if (!Array.isArray(transits) || transits.length === 0) return null;

  const candidates = transits.filter((t) => {
    const rides = ridingSegments(t);
    if (!rides.some((r) => isMetroLine(r.line))) return false;
    if (!opts.allowBus) return isPureMetroRoute(t);
    return true;
  });
  if (candidates.length === 0) return null;

  return candidates.reduce((best, cur) =>
    Number(cur.duration) < Number(best.duration) ? cur : best,
  );
}

/** 提取地铁路线中的站点序列（跨换乘拼接、去重、标记换乘站，公交站不入列表） */
export function extractMetroStops(transit: AmapTransit): MetroStop[] {
  const stops: MetroStop[] = [];
  const pushStop = (name: string, location: string, lineName: string) => {
    const last = stops[stops.length - 1];
    if (last && last.name === name) {
      if (!last.lines.includes(lineName)) last.lines.push(lineName);
      last.isTransfer = last.lines.length > 1;
      return;
    }
    stops.push({
      name,
      ...parseAmapLocation(location),
      order: stops.length + 1,
      lines: [lineName],
      isTransfer: false,
    });
  };

  for (const seg of transit.segments || []) {
    for (const line of getBus(seg)?.buslines || []) {
      if (!isMetroLine(line)) continue;
      pushStop(line.departure_stop.name, line.departure_stop.location, line.name);
      for (const via of line.via_stops || []) {
        pushStop(via.name, via.location, line.name);
      }
      pushStop(line.arrival_stop.name, line.arrival_stop.location, line.name);
    }
  }
  return stops;
}

/** 第一个「乘坐」段（地铁或公交）的下标 */
export function firstBoardingIndex(transit: AmapTransit): number {
  const rides = ridingSegments(transit);
  return rides.length > 0 ? rides[0].index : 0;
}

/**
 * 计算从某个接驳站上车到终点的公共交通段指标（可含公交）。
 * startIndex 之前的步行（走到上车点）不计入，因为那部分由打车/初始步行替代。
 */
export function buildTransitLeg(
  transit: AmapTransit,
  options: {
    startIndex: number;
    useApiCost: boolean;
    fareRule?: Pick<typeof NATIONAL_DEFAULT, 'metroTiers' | 'metroExtra'>;
  },
): MetroLeg {
  const { startIndex, useApiCost, fareRule = NATIONAL_DEFAULT } = options;
  const segments = transit.segments || [];

  const lines: AmapBusline[] = [];
  let durationSec = 0;
  let walkingM = 0;
  let distanceM = 0;
  let busDistanceM = 0;
  let stopCount = 0;
  let busCount = 0;

  segments.forEach((seg, idx) => {
    if (idx < startIndex) return;

    // 首段的 walking 是「走到上车点」，属于被替代的部分，不计入
    if (idx > startIndex) {
      const walking = getWalking(seg);
      if (walking) {
        durationSec += Number(walking.duration) || 0;
        walkingM += Number(walking.distance) || 0;
      }
    }

    const line = segmentLine(seg);
    if (!line) return;
    lines.push(line);
    durationSec += Number(line.duration) || 0;
    distanceM += Number(line.distance) || 0;
    stopCount += (Number(line.via_num) || 0) + 1;
    if (!isMetroLine(line)) {
      busCount += 1;
      busDistanceM += Number(line.distance) || 0;
    }
  });

  const distanceKm = distanceM / 1000;
  const metroKm = Math.max(0, (distanceM - busDistanceM) / 1000);
  const apiCost = Number(transit.cost) || 0;
  const cost =
    useApiCost && apiCost > 0
      ? apiCost
      : estimateMetroFare(metroKm, fareRule) + busCount * BUS_FARE;

  return {
    durationMin: Math.round(durationSec / 60),
    cost: Math.round(cost * 10) / 10,
    transferCount: Math.max(0, lines.length - 1),
    walkingM: Math.round(walkingM),
    distanceKm: Math.round(distanceKm * 10) / 10,
    stopCount,
    lineSummary: Array.from(new Set(lines.map((l) => l.name))).join(' → 换乘 '),
    fareSource: useApiCost && apiCost > 0 ? 'api' : 'estimated',
    busCount,
    busDistanceKm: Math.round((busDistanceM / 1000) * 10) / 10,
    busCost: Math.round(busCount * BUS_FARE * 10) / 10,
  };
}

/**
 * 把公共交通方案展开成逐段行程，用于卡片内的时间轴详情。
 * startIndex 为上车段下标；startIndex=0 时会把起点步行也保留。
 * skipLeadingWalk=true 用于打车接驳方案：上车段自带的「走到站」由打车替代，不再展示。
 */
export function buildItinerary(
  transit: AmapTransit,
  startIndex: number,
  opts: { skipLeadingWalk?: boolean } = {},
): ItineraryLeg[] {
  const segments = transit.segments || [];
  const legs: ItineraryLeg[] = [];

  segments.forEach((seg, idx) => {
    if (idx < startIndex) return;

    const isBoarding = idx === startIndex;
    const includeWalk =
      !(opts.skipLeadingWalk && isBoarding) && (idx > startIndex || startIndex === 0);
    const walking = getWalking(seg);
    if (walking && includeWalk) {
      const distanceM = Number(walking.distance) || 0;
      if (distanceM > 20) {
        legs.push({
          kind: 'walk',
          title: '步行',
          from: '',
          to: '',
          distanceKm: Math.round((distanceM / 1000) * 10) / 10,
          durationMin: Math.max(1, Math.round((Number(walking.duration) || 0) / 60)),
        });
      }
    }

    const line = segmentLine(seg);
    if (!line) return;
    const metro = isMetroLine(line);
    legs.push({
      kind: metro ? 'metro' : 'bus',
      title: line.name,
      from: line.departure_stop.name,
      to: line.arrival_stop.name,
      distanceKm: Math.round(((Number(line.distance) || 0) / 1000) * 10) / 10,
      durationMin: Math.max(1, Math.round((Number(line.duration) || 0) / 60)),
      stopCount: (Number(line.via_num) || 0) + 1,
      cost: metro ? undefined : BUS_FARE,
    });
  });

  return legs;
}

/** 驾车路径：取第一条推荐路径的里程与时长 */
export function parseDriving(
  json: Record<string, unknown>,
): { distanceKm: number; durationMin: number } | null {
  const route = json.route as { paths?: { distance: string; duration: string }[] } | undefined;
  const path = route?.paths?.[0];
  if (!path) return null;
  return {
    distanceKm: (Number(path.distance) || 0) / 1000,
    durationMin: (Number(path.duration) || 0) / 60,
  };
}
