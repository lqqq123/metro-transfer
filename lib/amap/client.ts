/** 高德开放平台 Web 服务 REST 封装（仅在服务端调用） */

const BASE = 'https://restapi.amap.com';
const TIMEOUT_MS = 8000;

export class AmapError extends Error {
  info: string;
  constructor(message: string, info = '') {
    super(message);
    this.name = 'AmapError';
    this.info = info;
  }
}

export function getAmapKey(): string {
  return (process.env.AMAP_KEY || '').trim();
}

export function hasAmapKey(): boolean {
  return getAmapKey().length > 0;
}

/** 高德偶尔抽风的错误码，值得重试一次 */
const RETRYABLE = new Set(['10004', '10021', '10022']);

async function amapGet(path: string, params: Record<string, string | number>) {
  const key = getAmapKey();
  if (!key) throw new AmapError('未配置 AMAP_KEY', 'NO_KEY');

  const url = new URL(BASE + path);
  Object.entries({ ...params, key, output: 'JSON' }).forEach(([k, v]) =>
    url.searchParams.set(k, String(v)),
  );

  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new AmapError(`高德接口 HTTP ${res.status}`, String(res.status));
      const json = (await res.json()) as { status?: string; info?: string; infocode?: string };
      if (json.status === '1') return json as Record<string, unknown>;
      const info = json.info || '未知错误';
      if (attempt === 0 && RETRYABLE.has(json.infocode || '')) {
        await new Promise((r) => setTimeout(r, 300));
        continue;
      }
      throw new AmapError(`高德接口返回失败：${info}`, json.infocode || '');
    } catch (err) {
      lastError = err;
      if (attempt === 0 && !(err instanceof AmapError)) {
        await new Promise((r) => setTimeout(r, 300));
        continue;
      }
      break;
    }
  }
  if (lastError instanceof AmapError) throw lastError;
  const msg = lastError instanceof Error ? lastError.message : '网络异常';
  throw new AmapError(`高德接口请求失败：${msg}`, 'NETWORK');
}

/** 公共交通规划（含地铁）；city 支持 adcode 或城市名 */
export function planTransit(
  origin: { lng: number; lat: number },
  destination: { lng: number; lat: number },
  city?: string,
) {
  const params: Record<string, string | number> = {
    origin: `${origin.lng},${origin.lat}`,
    destination: `${destination.lng},${destination.lat}`,
    strategy: 0,
    nightflag: 0,
    extensions: 'base',
  };
  if (city) {
    params.city = city;
    params.cityd = city;
  }
  return amapGet('/v3/direction/transit/integrated', params);
}

/** 驾车路径规划，用于打车段里程与车程 */
export function planDriving(
  origin: { lng: number; lat: number },
  destination: { lng: number; lat: number },
  city?: string,
) {
  const params: Record<string, string | number> = {
    origin: `${origin.lng},${origin.lat}`,
    destination: `${destination.lng},${destination.lat}`,
    strategy: 0,
    extensions: 'base',
  };
  if (city) params.city = city;
  return amapGet('/v3/direction/driving', params);
}

/** POI 关键词检索（地点补全），不传 city 即全国范围 */
export function searchPoi(keyword: string, city?: string) {
  const params: Record<string, string | number> = {
    keywords: keyword,
    offset: 8,
    page: 1,
    extensions: 'base',
  };
  if (city) {
    params.city = city;
    params.citylimit = 'true';
  }
  return amapGet('/v3/place/text', params);
}

/** 逆地理编码：坐标 -> 地址 / 地点名 / 城市 adcode；withDetails 时额外返回周边 POI */
export function regeocode(lng: number, lat: number, withDetails = false) {
  return amapGet('/v3/geocode/regeo', {
    location: `${lng},${lat}`,
    extensions: withDetails ? 'all' : 'base',
    radius: 200,
  });
}

/** IP 定位：浏览器定位不可用时的兜底，精度为城市级 */
export function ipLocate(ip?: string) {
  const params: Record<string, string | number> = {};
  if (ip) params.ip = ip;
  return amapGet('/v3/ip', params);
}

/**
 * 坐标转换：GPS(WGS84) -> 高德(GCJ-02)。
 * 浏览器定位拿到的原始坐标是 WGS84，在中国直接用来逆地理编码会偏几百米，
 * 所以必须先转成火星坐标系。
 */
export async function convertGpsToGcj(
  lng: number,
  lat: number,
): Promise<{ lng: number; lat: number }> {
  try {
    const json = await amapGet('/v3/assistant/coordinate/convert', {
      locations: `${lng},${lat}`,
      coordsys: 'gps',
    });
    const locations = String(json.locations || '');
    const [clng, clat] = locations.split(',').map(Number);
    if (Number.isFinite(clng) && Number.isFinite(clat)) {
      return { lng: clng, lat: clat };
    }
  } catch {
    // 转换失败就用原始坐标兜底
  }
  return { lng, lat };
}
