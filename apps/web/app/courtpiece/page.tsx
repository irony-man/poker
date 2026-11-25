import { permanentRedirect } from 'next/navigation';

/** Old route — Court Piece now lives at /court-piece. */
export default async function CourtpieceLegacyHub({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const q = toQuery(await searchParams);
  permanentRedirect(`/court-piece${q}`);
}

function toQuery(sp: Record<string, string | string[] | undefined>): string {
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (Array.isArray(v)) v.forEach((x) => out.append(k, x));
    else if (v != null) out.set(k, v);
  }
  const s = out.toString();
  return s ? `?${s}` : '';
}
