import { parseRecapYear, type RecapYearPayload } from '@poker/protocol';
import { API_URL } from '@/lib/api/client';
import { recapHeadline } from '@/features/recap/recapFormat';
import { OG_CONTENT_TYPE, OG_SIZE, ogImageResponse, recapOgImageResponse } from '@/lib/ogImage';

export const runtime = 'edge';
export const alt = 'POKR Recap';
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

async function loadRecap(username: string, year: number): Promise<RecapYearPayload | null> {
  try {
    const res = await fetch(
      `${API_URL}/api/users/${encodeURIComponent(username)}/recap/${year}`,
      { next: { revalidate: 300 } },
    );
    if (!res.ok) return null;
    return (await res.json()) as RecapYearPayload;
  } catch {
    return null;
  }
}

export default async function OpenGraphImage({
  params,
}: {
  params: Promise<{ username: string; year: string }>;
}) {
  const { username: raw, year: rawYear } = await params;
  const username = decodeURIComponent(raw);
  const year = parseRecapYear(rawYear) ?? new Date().getUTCFullYear();
  const data = await loadRecap(username, year);
  if (!data) {
    return ogImageResponse(`${username}'s ${year} Recap`, 'Poker year highlights on POKR');
  }
  return recapOgImageResponse({
    username: data.username,
    year: data.year,
    headline: recapHeadline(data),
    subtitle:
      data.hands > 0
        ? `${data.handsWon.toLocaleString()} wins · biggest pot ${data.biggestPot.toLocaleString()}`
        : 'Poker year highlights on POKR',
  });
}
