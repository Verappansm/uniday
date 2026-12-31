import { NextResponse } from 'next/server';

/** Logs the real error on the server and returns a generic message to the client. */
export function serverError(context: string, error: unknown, message: string) {
  console.error(`[${context}]`, error);
  return NextResponse.json({ error: message }, { status: 500 });
}

export function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

export function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

/** Parses a JSON object body. Returns null for malformed or non-object input. */
export async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * RSVP / check-in tokens are 16 random bytes in hex. Checking the shape also stops
 * query objects such as {"$ne": null} from reaching MongoDB.
 */
export function isToken(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
