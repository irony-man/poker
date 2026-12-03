import { permanentRedirect } from 'next/navigation';

/** Old route — tables now live at /court-piece/<id>; keeps ?invite= and ?mode=. */
export default async function CourtpieceLegacyTable({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (Array.isArray(v)) v.forEach((x) => out.append(k, x));
    else if (v != null) out.set(k, v);
  }
  const q = out.toString();
  permanentRedirect(`/court-piece/${encodeURIComponent(id)}${q ? `?${q}` : ''}`);
}
