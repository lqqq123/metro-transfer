import { NextResponse } from 'next/server';
import { convertGpsToGcj, hasAmapKey, regeocode } from '@/lib/amap/client';
import { toCityAdcode } from '@/lib/geo/adcode';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  let lng = Number(searchParams.get('lng'));
  let lat = Number(searchParams.get('lat'));
  // 浏览器定位返回的是 WGS84，需要先转成高德的 GCJ-02
  const coordsys = searchParams.get('coordsys') || 'gps';

  if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
    return NextResponse.json({ ok: false, code: 'BAD_REQUEST', message: '缺少坐标' }, { status: 400 });
  }

  if (!hasAmapKey()) {
    return NextResponse.json(
      { ok: false, code: 'NO_KEY', message: '未配置高德 Key，定位功能暂不可用' },
      { status: 503 },
    );
  }

  try {
    if (coordsys === 'gps') {
      const converted = await convertGpsToGcj(lng, lat);
      lng = converted.lng;
      lat = converted.lat;
    }

    const json = await regeocode(lng, lat, true);
    const regeo = json.regeocode as
      | {
          formatted_address?: string;
          pois?: { name?: string; distance?: string }[];
          addressComponent?: {
            township?: string;
            district?: string;
            streetNumber?: { street?: string; number?: string };
            city?: string | string[];
            adcode?: string;
          };
        }
      | undefined;

    const comp = regeo?.addressComponent;
    const district = comp?.district || '';
    const township = comp?.township || '';
    const cityRaw = comp?.city;
    const cityAdcode = toCityAdcode(comp?.adcode);
    // 直辖市的 addressComponent.city 常返回空数组，用 adcode 兜底成城市名
    const MUNICIPALITIES: Record<string, string> = {
      '110000': '北京市',
      '120000': '天津市',
      '310000': '上海市',
      '500000': '重庆市',
    };
    const cityName =
      (typeof cityRaw === 'string' && cityRaw) ||
      (cityAdcode && MUNICIPALITIES[cityAdcode]) ||
      district ||
      '当前位置';

    // 优先用 200 米内最近的 POI 名（如「XX小区」「XX大厦」），比街道名更具体
    const nearest = regeo?.pois?.[0];
    const nearName =
      nearest?.name && Number(nearest.distance) <= 200 ? nearest.name : '';
    const streetNumber = comp?.streetNumber;
    const streetName = streetNumber?.street && streetNumber?.number
      ? `${streetNumber.street}${streetNumber.number}号`
      : '';
    const name = nearName || streetName || township || district || '当前位置';

    return NextResponse.json({
      ok: true,
      name,
      address: regeo?.formatted_address || `${district}${township}`,
      lng,
      lat,
      adcode: cityAdcode,
      cityName,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '定位解析失败';
    return NextResponse.json({ ok: false, code: 'UPSTREAM', message }, { status: 502 });
  }
}
