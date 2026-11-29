import { NextResponse } from 'next/server';
import { hasAmapKey, ipLocate, regeocode } from '@/lib/amap/client';
import { toCityAdcode } from '@/lib/geo/adcode';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * 浏览器定位不可用（权限被拒 / 系统定位关闭 / 非 HTTPS）时的兜底：
 * 用请求 IP 估算所在城市，取该城市位置矩形的中心点，再逆地理编码成地址。
 * 精度只能到城市级，仅用于让「定位」不至于完全失败。
 */
export async function GET(req: Request) {
  if (!hasAmapKey()) {
    return NextResponse.json(
      { ok: false, code: 'NO_KEY', message: '未配置高德 Key，定位功能暂不可用' },
      { status: 503 },
    );
  }

  const forwarded = req.headers.get('x-forwarded-for') || '';
  // localhost 下 x-forwarded-for 会是 ::1/127.0.0.1，传给高德会查不到城市，
  // 只有公网 IPv4 才值得显式指定，否则让高德按请求来源 IP 判断。
  const candidate = forwarded.split(',')[0]?.trim() || '';
  const ip = /^(?!10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d{1,3}(\.\d{1,3}){3}$/.test(
    candidate,
  )
    ? candidate
    : undefined;

  try {
    const json = await ipLocate(ip);
    const cityRaw = json.city;
    const provinceRaw = json.province;
    const city = typeof cityRaw === 'string' && cityRaw ? cityRaw : '';
    const province = typeof provinceRaw === 'string' && provinceRaw ? provinceRaw : '';
    const cityName = city || province;
    const adcode = toCityAdcode(typeof json.adcode === 'string' ? json.adcode : undefined);

    // rectangle 形如 "x1,y1;x2,y2"，取中心点作为城市中心
    const rectangle = String(json.rectangle || '');
    const [p1, p2] = rectangle.split(';');
    const [x1, y1] = (p1 || '').split(',').map(Number);
    const [x2, y2] = (p2 || '').split(',').map(Number);

    if (!cityName || ![x1, y1, x2, y2].every(Number.isFinite)) {
      return NextResponse.json(
        { ok: false, code: 'NO_CITY', message: '无法根据网络定位到城市，请手动输入地点' },
        { status: 404 },
      );
    }

    const lng = (x1 + x2) / 2;
    const lat = (y1 + y2) / 2;

    let name = cityName;
    let address = cityName;
    try {
      const geo = await regeocode(lng, lat);
      const regeo = geo.regeocode as
        | { formatted_address?: string; addressComponent?: { township?: string; district?: string } }
        | undefined;
      const comp = regeo?.addressComponent;
      name = comp?.district || comp?.township || cityName;
      address = regeo?.formatted_address || cityName;
    } catch {
      // 逆地理编码失败就只用城市名
    }

    return NextResponse.json({ ok: true, name, address, lng, lat, adcode, cityName, accuracy: 'city' });
  } catch (err) {
    const message = err instanceof Error ? err.message : '网络定位失败';
    return NextResponse.json({ ok: false, code: 'UPSTREAM', message }, { status: 502 });
  }
}
