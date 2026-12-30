import { LearnProgressProvider } from '@/components/learn/LearnProgress';

export default function LearnLayout({ children }: { children: React.ReactNode }) {
  return <LearnProgressProvider>{children}</LearnProgressProvider>;
}
