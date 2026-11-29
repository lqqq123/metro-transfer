'use client';

import { useEffect, useRef, useState } from 'react';
import MapPicker from '@/components/MapPicker';
import type { GeoPoint, PoiItem } from '@/lib/types';

interface Props {
  label: string;
  dotClassName: string;
  placeholder: string;
  value: GeoPoint | null;
  onChange: (value: GeoPoint | null) => void;
  allowLocation?: boolean;
}

function locateErrorMessage(err: unknown): string {
  const code = (err as GeolocationPositionError | undefined)?.code;
  if (code === 1) {
    return '定位权限被拒绝：点地址栏左侧的图标 → 位置 → 允许后刷新重试；若在 IDE 内嵌预览中打开，请改用浏览器新标签页打开页面';
  }
  if (code === 2) {
    return '无法获取设备位置：请打开系统定位服务（Windows：设置 → 隐私和安全性 → 位置），或直接在输入框搜索地点';
  }
  if (code === 3) return '定位超时：请重试，或直接在输入框搜索具体地点';
  return '定位失败，请直接在输入框搜索具体地点';
}

export default function PoiInput({
  label,
  dotClassName,
  placeholder,
  value,
  onChange,
  allowLocation,
}: Props) {
  const [text, setText] = useState(value?.name ?? '');
  const [items, setItems] = useState<PoiItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const skipSearch = useRef(false);
  const searchDisabled = useRef(false);

  useEffect(() => {
    if (value?.name && value.name !== text) setText(value.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.name]);

  useEffect(() => {
    if (skipSearch.current) {
      skipSearch.current = false;
      return;
    }
    const keyword = text.trim();
    if (keyword.length < 2) {
      setItems([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        // 不传 city 即全国范围搜索
        const res = await fetch(`/api/poi?keyword=${encodeURIComponent(keyword)}`);
        const json = await res.json();
        if (json.ok) {
          searchDisabled.current = false;
          setItems(json.items as PoiItem[]);
          setNotice('');
          setOpen(true);
        } else {
          searchDisabled.current = json.code === 'NO_KEY';
          setItems([]);
          setNotice(
            json.code === 'NO_KEY'
              ? '未配置高德 Key，可直接输入地点名'
              : json.message || '地点搜索失败，可直接输入地点名',
          );
        }
      } catch {
        searchDisabled.current = true;
        setItems([]);
        setNotice('地点搜索失败，可直接输入地点名');
      } finally {
        setLoading(false);
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [text]);

  const pick = (item: PoiItem) => {
    skipSearch.current = true;
    setText(item.name);
    setItems([]);
    setOpen(false);
    setNotice('');
    onChange({
      name: item.name,
      lng: item.lng,
      lat: item.lat,
      address: item.address,
      adcode: item.adcode,
      cityName: item.cityName,
    });
  };

  const commit = () => {
    const name = text.trim();
    if (!name) {
      onChange(null);
      return;
    }
    if (value?.name === name) return;
    // 搜到了结果却没选，说明是半截输入，不能当坐标用
    if (!searchDisabled.current) {
      setText(value?.name ?? '');
      onChange(null);
      setNotice(items.length > 0 ? '请从下拉列表中选择一个地点' : '');
      return;
    }
    onChange({ name, lng: 0, lat: 0 });
  };

  /**
   * 浏览器定位：getCurrentPosition 往往一次只给一个粗略点，
   * 改用 watchPosition 持续采样 ~9 秒，取「误差最小」的那一帧，
   * 一旦误差 ≤40 米就立即返回，拿到尽可能精确的坐标。
   */
  const getBestPosition = () =>
    new Promise<GeolocationPosition>((resolve, reject) => {
      if (!navigator.geolocation) {
        reject({ code: 2 } as GeolocationPositionError);
        return;
      }
      let best: GeolocationPosition | null = null;
      let finished = false;
      let watchId = 0;

      const finish = (err?: GeolocationPositionError) => {
        if (finished) return;
        finished = true;
        if (watchId) navigator.geolocation.clearWatch(watchId);
        clearTimeout(timer);
        if (best) resolve(best);
        else if (err) reject(err);
        else reject({ code: 3 } as GeolocationPositionError);
      };

      const timer = setTimeout(() => finish(), 9000);

      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (!best || pos.coords.accuracy < best.coords.accuracy) best = pos;
          if (pos.coords.accuracy <= 40) finish();
        },
        (err) => {
          // 权限被拒就没必要等了，直接失败；其他错误等超时后取最佳样本
          if (err.code === 1) finish(err);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
      );
    });

  /** 网络定位兜底：按 IP 估算城市，精度只到城市级 */
  const useIpLocation = async () => {
    try {
      const res = await fetch('/api/ip-locate');
      const json = await res.json();
      if (!json.ok) return false;
      skipSearch.current = true;
      setText(json.name);
      onChange({
        name: json.name,
        lng: json.lng,
        lat: json.lat,
        address: json.address,
        adcode: json.adcode,
        cityName: json.cityName,
      });
      setNotice(
        `浏览器定位不可用，已按网络定位到 ${json.cityName}（仅城市级）。要精确到具体位置，请直接在输入框搜索并选择地点。`,
      );
      return true;
    } catch {
      return false;
    }
  };

  const useLocation = async () => {
    if (!navigator.geolocation) {
      setNotice('当前浏览器不支持定位，请手动输入');
      return;
    }
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setNotice('浏览器定位要求 HTTPS 或 localhost，当前地址不满足');
      return;
    }

    setLocating(true);
    setNotice('正在获取精确定位，请稍候…');
    try {
      const pos = await getBestPosition();
      const { longitude, latitude, accuracy } = pos.coords;
      // 浏览器给的是 WGS84，交给服务端转换成高德坐标后再解析地址
      const res = await fetch(
        `/api/geocode?lng=${longitude}&lat=${latitude}&coordsys=gps`,
      );
      const json = await res.json();

      skipSearch.current = true;
      if (json.ok) {
        setText(json.name);
        onChange({
          name: json.name,
          lng: json.lng,
          lat: json.lat,
          address: json.address,
          adcode: json.adcode,
          cityName: json.cityName,
        });
        const accText = Number.isFinite(accuracy) ? `，精度约 ${Math.round(accuracy)} 米` : '';
        const weak = Number.isFinite(accuracy) && accuracy > 300
          ? '。精度偏低，建议在输入框搜索具体地点'
          : '';
        setNotice(`已定位到 ${json.cityName || ''}${json.name || ''}${accText}${weak}`);
      } else {
        setText('当前位置');
        onChange({ name: '当前位置', lng: longitude, lat: latitude });
        setNotice(json.message || '地址解析失败，已用坐标作为位置');
      }
    } catch (err) {
      // 浏览器定位拿不到位置（权限被拒 / 系统定位关闭 / 非 HTTPS）时，
      // 退化为网络定位，至少给出城市级位置，避免「定位不成功」
      const ok = await useIpLocation();
      if (!ok) setNotice(locateErrorMessage(err));
    } finally {
      setLocating(false);
    }
  };

  return (
    <div className="relative">
      <div className="flex items-center gap-2 rounded-xl border border-ink-300/70 bg-white px-3 py-2.5 focus-within:border-brand-500">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotClassName}`} />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] leading-none text-ink-500">{label}</div>
          <input
            className="mt-1 w-full bg-transparent text-sm text-ink-900 outline-none placeholder:text-ink-300"
            value={text}
            placeholder={placeholder}
            onChange={(e) => {
              setText(e.target.value);
              setOpen(false);
            }}
            onFocus={() => items.length > 0 && setOpen(true)}
            onBlur={() => {
              setTimeout(() => setOpen(false), 120);
              commit();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commit();
                setOpen(false);
              }
            }}
          />
        </div>
        {loading && <span className="text-[11px] text-ink-300">搜索中</span>}
        {allowLocation && (
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="shrink-0 rounded-lg bg-brand-50 px-2 py-1 text-[11px] text-brand-600 hover:bg-brand-50/70"
          >
            地图选点
          </button>
        )}
        {allowLocation && (
          <button
            type="button"
            onClick={useLocation}
            disabled={locating}
            className="shrink-0 rounded-lg bg-ink-100 px-2 py-1 text-[11px] text-ink-700 hover:bg-ink-300/40 disabled:opacity-60"
          >
            {locating ? '定位中' : '定位'}
          </button>
        )}
      </div>

      <MapPicker
        open={pickerOpen}
        initial={value}
        onClose={() => setPickerOpen(false)}
        onConfirm={(point) => {
          skipSearch.current = true;
          setText(point.name);
          setNotice(`已选点：${point.address || point.name}`);
          onChange(point);
        }}
      />

      {notice && <p className="mt-1 pl-3 text-[11px] text-ink-500">{notice}</p>}

      {open && items.length > 0 && (
        <ul className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-auto rounded-xl border border-ink-300/60 bg-white py-1 shadow-card">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(item)}
                className="flex w-full flex-col items-start px-3 py-2 text-left hover:bg-brand-50"
              >
                <span className="text-sm text-ink-900">{item.name}</span>
                <span className="text-[11px] text-ink-500">
                  {[item.cityName, item.address].filter(Boolean).join(' · ')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
