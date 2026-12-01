import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Teen Patti table',
  robots: { index: false, follow: false },
};

export default function TeenPattiRoomLayout({ children }: { children: React.ReactNode }) {
  return children;
}
