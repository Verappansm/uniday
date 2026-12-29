'use client';

import { useEffect } from 'react';
import StatusPage from '@/components/StatusPage';
import './globals.css';

// Shown when the root layout itself fails, so it renders its own document.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <title>Something went wrong | UniDay</title>
        <StatusPage title="Something went wrong" message="UniDay could not be loaded. Please try again.">
          <button type="button" className="btn-primary" onClick={() => retry()}>Try again</button>
        </StatusPage>
      </body>
    </html>
  );
}
