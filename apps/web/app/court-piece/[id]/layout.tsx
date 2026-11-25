import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Court Piece table',
  robots: { index: false, follow: false },
};

export default function CourtPieceTableLayout({ children }: { children: React.ReactNode }) {
  return children;
}
