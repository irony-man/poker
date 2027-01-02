import type { Metadata } from 'next';
import { privatePageMetadata } from '@/lib/site';

export const metadata: Metadata = privatePageMetadata('Manage contests');

export default function ContestsManageLayout({ children }: { children: React.ReactNode }) {
  return children;
}
