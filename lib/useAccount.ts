'use client';

import { useEffect, useState } from 'react';
import { getSession, type PublicAccount } from '@/lib/account';

/** 订阅本地登录态，登录/登出后各组件会同步刷新 */
export function useAccount() {
  const [account, setAccount] = useState<PublicAccount | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const sync = () => setAccount(getSession());
    sync();
    setLoaded(true);
    window.addEventListener('mtc:account', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('mtc:account', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return { account, loaded };
}
