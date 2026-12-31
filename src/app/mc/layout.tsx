import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'MC panel',
  description: 'Live attendance list and seating map.',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
