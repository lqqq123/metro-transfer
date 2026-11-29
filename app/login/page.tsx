'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { logout, login, registerAsync } from '@/lib/account';
import { useAccount } from '@/lib/useAccount';

type Mode = 'login' | 'register';

export default function LoginPage() {
  const router = useRouter();
  const { account, loaded } = useAccount();
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setError('');
  }, [mode]);

  const submit = async () => {
    setError('');
    if (!username.trim() || !password) {
      setError('请输入用户名和密码');
      return;
    }
    setBusy(true);
    const message =
      mode === 'login'
        ? await login(username, password)
        : await registerAsync(username, password);
    setBusy(false);
    if (message) {
      setError(message);
      return;
    }
    router.push('/');
    router.refresh();
  };

  return (
    <main className="mx-auto min-h-screen w-full max-w-md px-4 pb-16 pt-10 sm:px-6">
      <Link href="/" className="text-xs text-ink-500 underline underline-offset-4 hover:text-ink-900">
        ← 返回首页
      </Link>

      <section className="mt-4 rounded-2xl border border-ink-300/50 bg-white p-5 shadow-card">
        <h1 className="text-xl font-semibold text-ink-900">地铁接驳方案对比助手</h1>
        <p className="mt-1 text-xs leading-relaxed text-ink-500">
          全部功能免费：不限查询次数、可看历史记录、可按同行人数折算打车费。登录仅用于记住你的账号。
        </p>

        {loaded && account ? (
          <div className="mt-5 rounded-xl bg-ink-100 px-3 py-3 text-sm text-ink-700">
            已登录：<span className="font-medium text-ink-900">{account.username}</span>
            <div className="mt-3 flex gap-2">
              <Link
                href="/"
                className="rounded-lg bg-ink-900 px-3 py-1.5 text-xs font-medium text-white"
              >
                返回首页
              </Link>
              <button
                type="button"
                onClick={() => {
                  logout();
                  setUsername('');
                  setPassword('');
                }}
                className="rounded-lg bg-white px-3 py-1.5 text-xs text-ink-700 ring-1 ring-ink-300/60"
              >
                退出登录
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-5 flex rounded-xl bg-ink-100 p-0.5">
              {(['login', 'register'] as Mode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={[
                    'flex-1 rounded-lg py-2 text-xs font-medium transition',
                    mode === m ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500',
                  ].join(' ')}
                >
                  {m === 'login' ? '登录' : '注册'}
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="text-[11px] text-ink-500">用户名</span>
                <input
                  className="mt-1 w-full rounded-xl border border-ink-300/70 px-3 py-2.5 text-sm outline-none focus:border-brand-500"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="2-20 个字符"
                  autoComplete="username"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-ink-500">密码</span>
                <input
                  type="password"
                  className="mt-1 w-full rounded-xl border border-ink-300/70 px-3 py-2.5 text-sm outline-none focus:border-brand-500"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submit();
                  }}
                  placeholder={mode === 'register' ? '至少 6 位' : '请输入密码'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                />
              </label>

              {error && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600">{error}</p>
              )}

              <button
                type="button"
                onClick={submit}
                disabled={busy}
                className="w-full rounded-xl bg-ink-900 py-3 text-sm font-medium text-white disabled:opacity-60"
              >
                {busy ? '处理中…' : mode === 'login' ? '登录' : '注册并登录'}
              </button>

              <p className="text-[11px] leading-relaxed text-ink-500">
                演示说明：账号只保存在当前浏览器本地，不会上传服务器。
              </p>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
