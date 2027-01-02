import type { Metadata } from 'next';
import { publicPageMetadata } from '@/lib/site';

const title = 'Teen Patti';
const description =
  'Play Teen Patti with practice chips: 3 cards, 3–6 players, blind or seen. Boot, chaal, pack, side-show, and show. Play money only.';
const path = '/teen-patti';

export const metadata: Metadata = publicPageMetadata({ title, description, path });

export default function TeenPattiLayout({ children }: { children: React.ReactNode }) {
  return children;
}
