import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { isToken } from '@/lib/api';

// QR image for invitation emails. Rendered here so that check-in tokens are
// never sent to a third-party QR service.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isToken(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const png = await QRCode.toBuffer(id, { width: 440, margin: 2, errorCorrectionLevel: 'M' });
  return new NextResponse(new Uint8Array(png), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=86400' },
  });
}
