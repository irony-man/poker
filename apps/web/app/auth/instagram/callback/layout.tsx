import type { Metadata } from 'next';
import { privatePageMetadata } from '@/lib/site';

export const metadata: Metadata = privatePageMetadata('Instagram sign-in');

export default function InstagramCallbackLayout({ children }: { children: React.ReactNode }) {
  return children;
}
