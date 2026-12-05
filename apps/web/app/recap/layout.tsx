import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'POKR Recap',
  description: 'Your year at the poker tables — shareable highlights.',
  robots: { index: false, follow: false },
};

export default function RecapLayout({ children }: { children: React.ReactNode }) {
  return children;
}
