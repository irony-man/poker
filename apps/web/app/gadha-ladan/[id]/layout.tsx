import type { Metadata } from 'next';
import { privatePageMetadata } from '@/lib/site';

export const metadata: Metadata = privatePageMetadata('Gadha Ladan');

export default function GadhaLadanRoomLayout({ children }: { children: React.ReactNode }) {
  return children;
}
