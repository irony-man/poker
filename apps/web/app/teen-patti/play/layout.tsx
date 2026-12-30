import type { Metadata } from 'next';
import { privatePageMetadata } from '@/lib/site';

export const metadata: Metadata = privatePageMetadata('Teen Patti practice');

export default function TeenPattiPlayLayout({ children }: { children: React.ReactNode }) {
  return children;
}
