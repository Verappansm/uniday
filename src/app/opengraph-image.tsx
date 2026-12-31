import { ImageResponse } from 'next/og';
import { SITE_NAME } from '@/lib/site';

export const alt = 'UniDay – University Day Award Ceremony Management';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: 96,
          background: 'linear-gradient(135deg, #050505 0%, #2a2a2e 100%)',
          color: '#ffffff',
        }}
      >
        <div style={{ fontSize: 132, letterSpacing: -4 }}>{SITE_NAME}</div>
        <div style={{ fontSize: 46, marginTop: 12, color: '#d4d4d4' }}>University Day Award Ceremony</div>
        <div style={{ fontSize: 32, marginTop: 36, color: '#a3a3a3' }}>RSVPs, QR check-in, seating and live attendance</div>
      </div>
    ),
    size
  );
}
