import type { Metadata } from 'next';
import Link from 'next/link';
import StatusPage from '@/components/StatusPage';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <StatusPage
      code="404"
      title="Page not found"
      message="This page does not exist. If you followed a link from your invitation email, open the full link from the email again."
    >
      <Link href="/login" className="btn-primary">Go to sign in</Link>
    </StatusPage>
  );
}
