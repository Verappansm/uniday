import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Volunteer check-in',
  description: 'Scan QR codes and check students in.',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
