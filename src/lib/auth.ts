import type { NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

export type AppRole = 'admin' | 'volunteer' | 'mc';

export interface AuthSession {
  role: AppRole;
  username: string;
}

// Previously shipped in the source as a fallback, so it must never be accepted.
const LEAKED_FALLBACK_SECRET = 'super-secret-key-change-me';

export function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret === LEAKED_FALLBACK_SECRET) {
    throw new Error('JWT_SECRET is missing or uses the public placeholder value');
  }
  return new TextEncoder().encode(secret);
}

export async function getAuthSession(request: NextRequest): Promise<AuthSession | null> {
  const token = request.cookies.get('auth-token')?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), { algorithms: ['HS256'] });
    const { role, username } = payload;

    if (
      (role === 'admin' || role === 'volunteer' || role === 'mc') &&
      typeof username === 'string'
    ) {
      return { role, username };
    }

    return null;
  } catch {
    return null;
  }
}

export async function requireRole(
  request: NextRequest,
  allowedRoles: AppRole[]
): Promise<AuthSession | null> {
  const session = await getAuthSession(request);
  if (!session) return null;
  return allowedRoles.includes(session.role) ? session : null;
}
