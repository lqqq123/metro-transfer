import { NATIONAL_DEFAULT } from '@/lib/config/cities';
import { estimateMetroFare } from '@/lib/fare/metroFare';
import { parseAmapLocation } from '@/lib/geo/distance';
import type { MetroLeg, MetroStop } from '@/lib/types';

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
const getWalking = (seg: AmapSegment) => normalize<{ distance: string; duration: string }>(seg.walking);
const isMetroLine = (line: AmapBusline) => (line.type || '').includes('地铁');

/** 整条方案是否「从地铁站开始、全程只坐地铁 + 步行」 */
function isPureMetroRoute(transit: AmapTransit): boolean {
  const segments = transit.segments || [];
  const lines = segments
    .map((seg) => getBus(seg)?.buslines || [])
    .flat()
    .filter(Boolean);

  if (!lines.some(isMetroLine)) return false;
  // 存在非地铁公交段 -> 不是纯地铁方案（例如地铁后接公交车）
  if (lines.some((l) => !isMetroLine(l))) return false;

  // 第一个地铁段之前只能是步行，保证「打车接驳」的假设成立
  const firstMetroIdx = segments.findIndex((seg) =>
    (getBus(seg)?.buslines || []).some(isMetroLine),
  );
  return segments
    .slice(0, firstMetroIdx)
    .every((seg) => Boolean(getWalking(seg)));
}

/** 从公交换乘方案里挑选「纯地铁且耗时最短」的一条 */
export function pickBestTransitRoute(json: Record<string, unknown>): AmapTransit | null {
  const route = json.route as { transits?: AmapTransit[] } | undefined;
  const transits = route?.transits;
  if (!Array.isArray(transits) || transits.length === 0) return null;

  const candidates = transits.filter(isPureMetroRoute);
  if (candidates.length === 0) return null;

  return candidates.reduce((best, cur) =>
    Number(cur.duration) < Number(best.duration) ? cur : best,
  );
}

/** 提取地铁路线中的站点序列（跨换乘拼接、去重、标记换乘站） */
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

/**
 * 计算「从第一个地铁站上车到终点」的地铁段指标。
 * 排除起点到地铁站的步行，保留地铁段 + 换乘步行 + 终点步行。
 */
export function buildMetroLegFromTransit(
  transit: AmapTransit,
  fareRule: Pick<typeof NATIONAL_DEFAULT, 'metroTiers' | 'metroExtra'> = NATIONAL_DEFAULT,
): MetroLeg {
  const segments = transit.segments || [];
  const firstMetroIdx = segments.findIndex((seg) =>
    (getBus(seg)?.buslines || []).some(isMetroLine),
  );

  const metroLines: AmapBusline[] = [];
  let durationSec = 0;
  let walkingM = 0;
  let distanceM = 0;
  let stopCount = 0;

  segments.forEach((seg, idx) => {
    if (idx < firstMetroIdx) return;

    // 高德每个 segment 同时带 walking 和 bus：第一段的 walking 是「走到上车点」，
    // 属于打车要替代的部分，不能计入地铁段；之后的 walking 是换乘/出站步行，要算。
    if (idx > firstMetroIdx) {
      const walking = getWalking(seg);
      if (walking) {
        durationSec += Number(walking.duration) || 0;
        walkingM += Number(walking.distance) || 0;
      }
    }

    const metroLine = (getBus(seg)?.buslines || []).find(isMetroLine);
    if (!metroLine) return;
    metroLines.push(metroLine);
    durationSec += Number(metroLine.duration) || 0;
    distanceM += Number(metroLine.distance) || 0;
    stopCount += (Number(metroLine.via_num) || 0) + 1;
  });

  const distanceKm = distanceM / 1000;
  const apiCost = Number(transit.cost) || 0;
  const cost = apiCost > 0 ? apiCost : estimateMetroFare(distanceKm, fareRule);

  const lineNames = Array.from(new Set(metroLines.map((l) => l.name)));
  const lineSummary = lineNames.join(' → 换乘 ');

  return {
    durationMin: Math.round(durationSec / 60),
    cost: Math.round(cost * 10) / 10,
    transferCount: Math.max(0, metroLines.length - 1),
    walkingM: Math.round(walkingM),
    distanceKm: Math.round(distanceKm * 10) / 10,
    stopCount,
    lineSummary,
    fareSource: apiCost > 0 ? 'api' : 'estimated',
  };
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
