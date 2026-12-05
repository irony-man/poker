import type { Metadata } from 'next';
import { parseRecapYear } from '@poker/protocol';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string; year: string }>;
}): Promise<Metadata> {
  const { username, year: rawYear } = await params;
  const handle = decodeURIComponent(username);
  const year = parseRecapYear(rawYear) ?? new Date().getUTCFullYear();
  const title = `${handle}'s ${year} Recap`;
  const description = `${handle}'s poker year on POKR — hands, wins, and biggest pots.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default function PublicRecapLayout({ children }: { children: React.ReactNode }) {
  return children;
}
