import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAuthSession, type AppRole } from '@/lib/auth';

// First line of defence only: every protected API route also calls requireRole().
const protectedPaths: Array<[string, AppRole[]]> = [
  ['/admin', ['admin']],
  ['/volunteer', ['admin', 'volunteer']],
  ['/mc', ['admin', 'mc']],
  ['/api/upload', ['admin']],
  ['/api/email', ['admin']],
  ['/api/dashboard', ['admin']],
  ['/api/users', ['admin', 'volunteer', 'mc']],
  ['/api/seating', ['admin', 'volunteer', 'mc']],
  ['/api/checkin', ['admin', 'volunteer']],
];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const match = protectedPaths.find(([p]) => pathname === p || pathname.startsWith(`${p}/`));
  if (!match) return NextResponse.next();

  const session = await getAuthSession(request);
  if (session && match[1].includes(session.role)) return NextResponse.next();

  // API clients need a status code, not an HTML login page.
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.redirect(new URL('/login', request.url));
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/volunteer/:path*',
    '/mc/:path*',
    '/api/upload/:path*',
    '/api/email/:path*',
    '/api/dashboard/:path*',
    '/api/users/:path*',
    '/api/seating/:path*',
    '/api/checkin/:path*',
  ],
};
