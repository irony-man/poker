import type { Metadata } from 'next';
import { privatePageMetadata } from '@/lib/site';

export const metadata: Metadata = privatePageMetadata('Crew');

export default function CrewLayout({ children }: { children: React.ReactNode }) {
  return children;
}
