import type { GeoPoint, PlanConstraints, Preference, TravelMode } from '@/lib/types';

export interface Account {
  username: string;
  passwordHash: string;
  createdAt: number;
}

export type PublicAccount = Omit<Account, 'passwordHash'>;

export interface HistoryItem {
  id: string;
  ts: number;
  origin: GeoPoint;
  destination: GeoPoint;
  preference: Preference;
  travelMode: TravelMode;
  passengers: number;
  /** 查询时的行程条件，回放时一并恢复 */
  constraints?: PlanConstraints;
  totalCost: number | null;
  totalTimeMin: number | null;
  bestLabel: string | null;
  summary: string;
}

const ACCOUNTS_KEY = 'mtc_accounts_v1';
const SESSION_KEY = 'mtc_session_v1';
const HISTORY_KEY = 'mtc_history_v1';
const EVENT = 'mtc:account';

const MAX_HISTORY = 20;
const MAX_PASSENGERS = 4;

function isClient() {
  return typeof window !== 'undefined';
}

function read<T>(key: string, fallback: T): T {
  if (!isClient()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  if (!isClient()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 存储不可用时忽略，功能降级为一次性体验
  }
}

function notify() {
  if (!isClient()) return;
  window.dispatchEvent(new Event(EVENT));
}

/** 密码只做散列后本地保存，演示用途 */
async function hashPassword(password: string): Promise<string> {
  const text = `mtc:${password}`;
  if (isClient() && window.crypto?.subtle) {
    const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return `fallback-${hash}`;
}

function readAccounts(): Account[] {
  return read<Account[]>(ACCOUNTS_KEY, []);
}

function toPublic(account: Account): PublicAccount {
  const { passwordHash: _passwordHash, ...rest } = account;
  return rest;
}

export function getSession(): PublicAccount | null {
  if (!isClient()) return null;
  const username = window.localStorage.getItem(SESSION_KEY);
  if (!username) return null;
  const account = readAccounts().find((a) => a.username === username);
  return account ? toPublic(account) : null;
}

export async function registerAsync(username: string, password: string): Promise<string | null> {
  const name = username.trim();
  if (name.length < 2 || name.length > 20) return '用户名需要 2-20 个字符';
  if (password.length < 6) return '密码至少 6 位';
  const accounts = readAccounts();
  if (accounts.some((a) => a.username === name)) return '该用户名已被注册';

  const hash = await hashPassword(password);
  accounts.push({ username: name, passwordHash: hash, createdAt: Date.now() });
  write(ACCOUNTS_KEY, accounts);
  window.localStorage.setItem(SESSION_KEY, name);
  notify();
  return null;
}

function hashSyncFallback(password: string) {
  const text = `mtc:${password}`;
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return `fallback-${hash}`;
}

export async function login(username: string, password: string): Promise<string | null> {
  const name = username.trim();
  const accounts = readAccounts();
  const account = accounts.find((a) => a.username === name);
  if (!account) return '用户名或密码不正确';
  const hash = await hashPassword(password);
  // 兼容早期用同步散列写入的账号
  if (account.passwordHash !== hash && account.passwordHash !== hashSyncFallback(password)) {
    return '用户名或密码不正确';
  }
  window.localStorage.setItem(SESSION_KEY, name);
  notify();
  return null;
}

export function logout() {
  if (!isClient()) return;
  window.localStorage.removeItem(SESSION_KEY);
  notify();
}

export function getHistory(): HistoryItem[] {
  return read<HistoryItem[]>(HISTORY_KEY, []);
}

export function addHistory(item: Omit<HistoryItem, 'id' | 'ts'>): HistoryItem[] {
  const list = getHistory();
  const next = [{ ...item, id: `h-${Date.now()}`, ts: Date.now() }, ...list].slice(0, MAX_HISTORY);
  write(HISTORY_KEY, next);
  notify();
  return next;
}

export function clearHistory() {
  write(HISTORY_KEY, []);
  notify();
}

export { MAX_PASSENGERS };
