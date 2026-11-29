'use client';

import Link from 'next/link';
import { logout } from '@/lib/account';
import { useAccount } from '@/lib/useAccount';

export default function AccountBar() {
  const { account, loaded } = useAccount();

  if (!loaded) return null;

  if (!account) {
    return (
      <Link
        href="/login"
        className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-ink-700 shadow-card ring-1 ring-ink-300/40 hover:text-ink-900"
      >
        登录 / 注册
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="max-w-[9rem] truncate rounded-full bg-white px-3 py-1.5 text-xs text-ink-700 shadow-card ring-1 ring-ink-300/40">
        {account.username}
      </span>
      <button
        type="button"
        onClick={logout}
        className="text-[11px] text-ink-500 underline underline-offset-4 hover:text-ink-900"
      >
        退出
      </button>
    </div>
  );
}
