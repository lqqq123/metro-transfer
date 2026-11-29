import { NextResponse } from 'next/server';
import { hasAmapKey, searchPoi } from '@/lib/amap/client';
import { toCityAdcode } from '@/lib/geo/adcode';
import type { PoiItem } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const keyword = (searchParams.get('keyword') || '').trim();
  // 可选：传入城市名做结果偏好，不传就是全国搜索
  const city = (searchParams.get('city') || '').trim() || undefined;

  if (keyword.length < 2) {
    return NextResponse.json({ ok: true, items: [] as PoiItem[] });
  }

  if (!hasAmapKey()) {
    return NextResponse.json({ ok: false, code: 'NO_KEY', message: '未配置高德 Key，地点搜索不可用' });
  }

  try {
    const json = await searchPoi(keyword, city);
    const pois = (json.pois as Record<string, unknown>[] | undefined) || [];
    const items: PoiItem[] = pois
      .map((poi): PoiItem | null => {
        const location = String(poi.location || '');
        const [lng, lat] = location.split(',').map(Number);
        if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
        const cityName = typeof poi.cityname === 'string' ? poi.cityname : '';
        return {
          id: String(poi.id || `${lng},${lat}`),
          name: String(poi.name || ''),
          address: typeof poi.address === 'string' ? poi.address : '',
          lng,
          lat,
          adcode: toCityAdcode(typeof poi.adcode === 'string' ? poi.adcode : undefined),
          cityName: cityName || undefined,
        };
      })
      .filter((x): x is PoiItem => Boolean(x && x.name));

    return NextResponse.json({ ok: true, items });
  } catch (err) {
    const message = err instanceof Error ? err.message : '地点搜索失败';
    return NextResponse.json({ ok: false, code: 'UPSTREAM', message }, { status: 502 });
  }
}
