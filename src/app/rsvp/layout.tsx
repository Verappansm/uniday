import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Your invitation',
  description: 'Confirm your attendance and view your seat for University Day.',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
