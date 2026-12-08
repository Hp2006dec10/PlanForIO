import 'server-only';
import { SignJWT, jwtVerify } from 'jose';
import { cookies, headers } from 'next/headers';
import { SessionPayload } from './definitions';

const secretKey = process.env.SESSION_SECRET || 'fallback-secret-for-dev-only-change-this-now';
const encodedKey = new TextEncoder().encode(secretKey);

export async function encrypt(payload: SessionPayload) {
  return new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(encodedKey);
}

export async function decrypt(session: string | undefined = '') {
  try {
    const { payload } = await jwtVerify(session, encodedKey, {
      algorithms: ['HS256'],
    });
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function createNativeSession(userId: string) {
  return new SignJWT({ userId, native: true }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().sign(encodedKey);
}

export async function createSession(userId: string) {
  const native = (await headers()).get("x-planforio-client") === "native";
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const session = await encrypt({ userId, expiresAt });
  const cookieStore = await cookies();

  cookieStore.set('session', session, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    expires: expiresAt,
    sameSite: 'lax',
    path: '/',
  });
  // Native credentials stay in the device secure store until manual sign out.
  return native ? createNativeSession(userId) : session;
}

// Native clients store the same signed session in the OS secure credential store.
export async function getRequestSession() {
  const authorization = (await headers()).get('authorization');
  if (authorization) {
    const match = /^Bearer (\S+)$/i.exec(authorization);
    return match ? decrypt(match[1]) : null;
  }
  return decrypt((await cookies()).get('session')?.value);
}

export async function deleteSession() {
  const cookieStore = await cookies();
  cookieStore.delete('session');
}
