'use client';

import { useEffect, useState } from 'react';
import { clearHistory, getHistory, type HistoryItem } from '@/lib/account';

interface Props {
  open: boolean;
  onClose: () => void;
  onPick: (item: HistoryItem) => void;
}

function formatTime(ts: number) {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function HistoryPanel({ open, onClose, onPick }: Props) {
  const [items, setItems] = useState<HistoryItem[]>([]);

  useEffect(() => {
    if (open) setItems(getHistory());
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-sheet sm:rounded-3xl">
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-ink-300/70 sm:hidden" />
        <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-ink-900">历史记录</h2>
            <p className="mt-0.5 text-[11px] text-ink-500">仅保存在当前浏览器，最多 20 条</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-ink-100 px-2 py-1 text-[11px] text-ink-700 hover:bg-ink-300/40"
          >
            关闭
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {items.length === 0 ? (
            <p className="px-4 py-10 text-center text-xs text-ink-500">
              还没有查询记录，每次对比都会自动保存。
            </p>
          ) : (
            <ul className="divide-y divide-ink-100">
              {items.map((item) => (
                <li key={item.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm text-ink-900">
                        {item.origin.name} → {item.destination.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-ink-500">
                        {formatTime(item.ts)} · {item.summary}
                      </div>
                      <div className="mt-0.5 text-[11px] text-ink-500">
                        {item.bestLabel ? `推荐方案 ${item.bestLabel}` : '无推荐'}
                        {item.totalCost !== null ? ` · ¥${item.totalCost}` : ''}
                        {item.totalTimeMin !== null ? ` · ${item.totalTimeMin} 分钟` : ''}
                        {item.passengers > 1 ? ` · ${item.passengers} 人` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onPick(item);
                        onClose();
                      }}
                      className="shrink-0 rounded-lg bg-brand-50 px-2.5 py-1.5 text-[11px] font-medium text-brand-600"
                    >
                      重新查询
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="safe-bottom border-t border-ink-100 px-4 pb-2 pt-2 text-right">
            <button
              type="button"
              onClick={() => {
                clearHistory();
                setItems([]);
              }}
              className="text-[11px] text-ink-500 underline underline-offset-4 hover:text-rose-500"
            >
              清空记录
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
