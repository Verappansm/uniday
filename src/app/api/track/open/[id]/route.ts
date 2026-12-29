import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import User from '@/models/User';
import { isToken } from '@/lib/api';

const PIXEL = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

// Email open tracking pixel. Always returns the image, even when tracking fails.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (isToken(id)) {
      await dbConnect();
      await User.updateOne(
        { qr_code: id, 'email_status.opened': false },
        { $set: { 'email_status.opened': true, 'email_status.opened_at': new Date() } }
      );
    }
  } catch (error) {
    console.error('[track/open]', error);
  }

  return new NextResponse(PIXEL, {
    headers: {
      'Content-Type': 'image/gif',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
  });
}
