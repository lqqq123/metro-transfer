'use client';

import { useEffect, useRef, useState } from 'react';
import type { GeoPoint, PoiItem } from '@/lib/types';

interface Props {
  open: boolean;
  initial: GeoPoint | null;
  onClose: () => void;
  onConfirm: (point: GeoPoint) => void;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    AMap?: any;
    _AMapSecurityConfig?: { securityJsCode: string };
  }
}

let amapLoader: Promise<any> | null = null;

/** 动态加载高德 JS API（只需加载一次） */
function loadAmap(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject(new Error('SSR'));
  if (window.AMap) return Promise.resolve(window.AMap);
  if (amapLoader) return amapLoader;

  const key = (process.env.NEXT_PUBLIC_AMAP_JS_KEY || '').trim();
  if (!key) return Promise.reject(new Error('NO_JS_KEY'));
  const security = (process.env.NEXT_PUBLIC_AMAP_SECURITY_CODE || '').trim();
  if (security) window._AMapSecurityConfig = { securityJsCode: security };

  amapLoader = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${key}`;
    script.async = true;
    script.onload = () => resolve(window.AMap);
    script.onerror = () => {
      amapLoader = null;
      reject(new Error('LOAD_FAIL'));
    };
    document.head.appendChild(script);
  });
  return amapLoader;
}

const hasJsKey = Boolean((process.env.NEXT_PUBLIC_AMAP_JS_KEY || '').trim());

export default function MapPicker({ open, initial, onClose, onConfirm }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'no-key'>('loading');
  const [errorText, setErrorText] = useState('');
  const [coord, setCoord] = useState<{ lng: number; lat: number } | null>(null);
  const [keyword, setKeyword] = useState('');
  const [items, setItems] = useState<PoiItem[]>([]);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (!hasJsKey) {
      setStatus('no-key');
      return;
    }

    let destroyed = false;
    setStatus('loading');
    setCoord(null);

    (async () => {
      try {
        const AMap = await loadAmap();
        if (destroyed || !containerRef.current) return;

        // 没有初始点时，用网络定位拿一个城市中心作为地图初始位置
        let center: [number, number] = [116.397428, 39.90923];
        if (initial) {
          center = [initial.lng, initial.lat];
        } else {
          try {
            const res = await fetch('/api/ip-locate');
            const json = await res.json();
            if (json.ok) center = [json.lng, json.lat];
          } catch {
            // 用默认中心兜底
          }
        }
        if (destroyed || !containerRef.current) return;

        const map = new AMap.Map(containerRef.current, {
          zoom: 16,
          center,
          resizeEnable: true,
        });
        const marker = new AMap.Marker({
          position: center,
          draggable: true,
          cursor: 'move',
        });
        marker.setMap(map);
        marker.on('dragend', () => {
          const p = marker.getPosition();
          setCoord({ lng: p.getLng(), lat: p.getLat() });
        });
        map.on('click', (e: any) => {
          marker.setPosition(e.lnglat);
          setCoord({ lng: e.lnglat.getLng(), lat: e.lnglat.getLat() });
        });

        mapRef.current = map;
        markerRef.current = marker;
        setCoord({ lng: center[0], lat: center[1] });
        setStatus('ready');
      } catch (err) {
        if (destroyed) return;
        setErrorText(
          err instanceof Error && err.message === 'LOAD_FAIL'
            ? '高德地图脚本加载失败，请检查网络或 Key 配置'
            : '地图初始化失败',
        );
        setStatus('error');
      }
    })();

    return () => {
      destroyed = true;
      if (mapRef.current) {
        mapRef.current.destroy();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  }, [open, initial]);

  if (!open) return null;

  const search = async () => {
    const q = keyword.trim();
    if (q.length < 2) return;
    try {
      const res = await fetch(`/api/poi?keyword=${encodeURIComponent(q)}`);
      const json = await res.json();
      setItems(json.ok ? (json.items as PoiItem[]) : []);
    } catch {
      setItems([]);
    }
  };

  const choosePoi = (item: PoiItem) => {
    setItems([]);
    setKeyword(item.name);
    setCoord({ lng: item.lng, lat: item.lat });
    if (mapRef.current && markerRef.current) {
      mapRef.current.setZoomAndCenter(17, [item.lng, item.lat]);
      markerRef.current.setPosition([item.lng, item.lat]);
    }
  };

  const confirm = async () => {
    if (!coord) return;
    setConfirming(true);
    try {
      const res = await fetch(
        `/api/geocode?lng=${coord.lng}&lat=${coord.lat}&coordsys=gcj`,
      );
      const json = await res.json();
      if (json.ok) {
        onConfirm({
          name: json.name,
          lng: json.lng,
          lat: json.lat,
          address: json.address,
          adcode: json.adcode,
          cityName: json.cityName,
        });
      } else {
        onConfirm({ name: '地图选点', lng: coord.lng, lat: coord.lat });
      }
      onClose();
    } catch {
      onConfirm({ name: '地图选点', lng: coord.lng, lat: coord.lat });
      onClose();
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="flex h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-sheet sm:h-[80vh] sm:rounded-3xl">
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-ink-300/70 sm:hidden" />
        <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-ink-900">地图选点</h2>
            <p className="mt-0.5 text-[11px] text-ink-500">
              拖动图钉或点击地图，选到你要的具体位置
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-ink-100 px-2 py-1 text-[11px] text-ink-700 hover:bg-ink-300/40"
          >
            关闭
          </button>
        </div>

        <div className="border-b border-ink-100 px-3 py-2">
          <div className="flex gap-2">
            <input
              className="min-w-0 flex-1 rounded-lg border border-ink-300/70 px-3 py-2 text-sm outline-none focus:border-brand-500"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  search();
                }
              }}
              placeholder="搜索地点，如：华发全运首府"
            />
            <button
              type="button"
              onClick={search}
              className="shrink-0 rounded-lg bg-ink-100 px-3 py-2 text-xs text-ink-700 hover:bg-ink-300/40"
            >
              搜索
            </button>
          </div>
          {items.length > 0 && (
            <ul className="mt-2 max-h-40 overflow-auto rounded-lg border border-ink-300/60">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => choosePoi(item)}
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

        <div className="relative flex-1 bg-ink-100">
          <div ref={containerRef} className="h-full w-full" />
          {status === 'loading' && (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-ink-500">
              地图加载中…
            </div>
          )}
          {status === 'no-key' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
              <p className="text-sm font-medium text-ink-900">未配置地图 Key</p>
              <p className="text-[11px] leading-relaxed text-ink-500">
                请在 .env.local 中填写 NEXT_PUBLIC_AMAP_JS_KEY（高德「Web端(JS API)」Key，
                与 Web 服务 Key 不同），并重启开发服务。暂时可以先在输入框搜索地点。
              </p>
            </div>
          )}
          {status === 'error' && (
            <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-xs text-rose-500">
              {errorText}
            </div>
          )}
        </div>

        <div className="safe-bottom flex items-center justify-between gap-3 border-t border-ink-100 px-4 pt-3">
          <span className="tabular text-[11px] text-ink-500">
            {coord ? `${coord.lng.toFixed(6)}, ${coord.lat.toFixed(6)}` : '未选择位置'}
          </span>
          <button
            type="button"
            onClick={confirm}
            disabled={!coord || confirming || status !== 'ready'}
            className="rounded-xl bg-ink-900 px-4 py-2 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {confirming ? '解析地址…' : '就用这个位置'}
          </button>
        </div>
      </div>
    </div>
  );
}
