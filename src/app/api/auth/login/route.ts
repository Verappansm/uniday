import { createHash, timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { SignJWT } from 'jose';
import { getJwtSecret, type AppRole } from '@/lib/auth';
import { badRequest, readJsonObject, serverError } from '@/lib/api';
import { clearFailures, clientKey, recordFailure, retryAfter } from '@/lib/rateLimit';

const MAX_FAILURES = 10;

function safeEqual(a: string, b: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

function matchRole(username: string, password: string): AppRole | null {
  const accounts: Array<[AppRole, string | undefined, string | undefined]> = [
    ['admin', process.env.ADMIN_USERNAME, process.env.ADMIN_PASSWORD],
    ['volunteer', process.env.VOLUNTEER_USERNAME, process.env.VOLUNTEER_PASSWORD],
    ['mc', process.env.MC_USERNAME, process.env.MC_PASSWORD],
  ];

  let matched: AppRole | null = null;
  for (const [role, expectedUser, expectedPassword] of accounts) {
    // An account without configured credentials can never be logged in to.
    if (!expectedUser || !expectedPassword) continue;
    const userOk = safeEqual(username, expectedUser);
    const passwordOk = safeEqual(password, expectedPassword);
    if (userOk && passwordOk && !matched) matched = role;
  }
  return matched;
}

export async function POST(request: NextRequest) {
  try {
    const key = `login:${clientKey(request)}`;
    const wait = retryAfter(key, MAX_FAILURES);
    if (wait > 0) {
      return NextResponse.json(
        { error: 'Too many failed attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(wait) } }
      );
    }

    const body = await readJsonObject(request);
    const username = body?.username;
    const password = body?.password;
    if (typeof username !== 'string' || typeof password !== 'string') {
      return badRequest('Username and password are required');
    }

    const role = matchRole(username, password);
    if (!role) {
      recordFailure(key);
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }
    clearFailures(key);

    const token = await new SignJWT({ role, username })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('24h')
      .sign(getJwtSecret());

    const response = NextResponse.json({ success: true, role });
    response.cookies.set('auth-token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 86400,
      path: '/',
    });
    return response;
  } catch (error) {
    return serverError('auth/login', error, 'Login failed');
  }
}
