import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const baseURL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') ?? '';
let token: string | null = null;
let unauthorized: () => void = () => {};
const reminderListeners = new Set<() => void>();
const key = 'planforio-session';

export class ApiError extends Error {
  constructor(message: string, public status: number, public data: Record<string, unknown> = {}) {
    super(message);
  }
}

export function onUnauthorized(callback: () => void) { unauthorized = callback; }

export function onReminderDataChanged(callback: () => void) {
  reminderListeners.add(callback);
  return () => { reminderListeners.delete(callback); };
}

export async function restoreSession() {
  // The browser preview keeps tokens in memory; native builds use OS secure storage.
  token = Platform.OS === 'web' ? null : await SecureStore.getItemAsync(key);
  return token;
}

export async function saveSession(value: string | null) {
  if (Platform.OS !== 'web') {
    if (value) await SecureStore.setItemAsync(key, value);
    else await SecureStore.deleteItemAsync(key);
  }
  token = value;
}

export async function api<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  if (!/^https?:\/\//.test(baseURL)) throw new Error('Set EXPO_PUBLIC_API_URL in mobile/.env to your Next.js server URL.');
  if (!__DEV__ && !baseURL.startsWith('https://')) throw new Error('A release build requires an HTTPS backend URL.');
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', abort);
  const timeout = setTimeout(abort, 20_000);
  try {
    const response = await fetch(baseURL + path, {
      method, credentials: 'omit', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', 'x-planforio-client': 'native',
        ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || data?.success === false) {
      if (response.status === 401) {
        await saveSession(null);
        unauthorized();
      }
      const fields = data?.errors ? Object.values(data.errors).flat().join('\n') : '';
      throw new ApiError(data?.message || fields || 'The request failed. Please try again.', response.status, data ?? {});
    }
    if (path === '/api/auth/me' && typeof data?.token === 'string') await saveSession(data.token);
    if (data === null) throw new Error('The server returned an invalid response. Please try again.');
    if ((method !== 'GET' && /^\/api\/(tasks|routines|anniversaries)(\/[^/?]+)?$/.test(path))
      || (method === 'DELETE' && path.startsWith('/api/lists/'))) {
      reminderListeners.forEach(listener => listener());
    }
    return data as T;
  } catch (error) {
    if (controller.signal.aborted && !signal?.aborted) throw new Error('The connection timed out. Please try again.');
    if (error instanceof TypeError) throw new Error('Cannot reach Planforio. Check your connection and backend URL.');
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}
