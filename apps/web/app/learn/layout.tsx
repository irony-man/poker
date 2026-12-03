import type { Metadata } from 'next';
import { LearnProgressProvider } from '@/components/learn/LearnProgress';
import { publicPageMetadata } from '@/lib/site';

const title = 'Learn poker';
const description =
  "Learn No-Limit Hold'em in about 10 minutes. Hand rankings, betting, a quiz and one coached practice hand. Play money only.";

export const metadata: Metadata = publicPageMetadata({
  title,
  description,
  path: '/learn',
});

export default function LearnLayout({ children }: { children: React.ReactNode }) {
  return <LearnProgressProvider>{children}</LearnProgressProvider>;
}
