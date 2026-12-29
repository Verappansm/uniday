'use client';

import { useEffect } from 'react';
import StatusPage from '@/components/StatusPage';

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;

  return (
    <StatusPage
      title="Something went wrong"
      message={`This page could not be loaded. Try again, and contact the event team if it keeps happening.${digest ? ` Reference: ${digest}` : ''}`}
    >
      <button type="button" className="btn-primary" onClick={() => retry()}>Try again</button>
      {/* A full page load clears whatever state caused the error */}
      <button type="button" className="btn-secondary" onClick={() => window.location.assign('/login')}>Go to sign in</button>
    </StatusPage>
  );
}
