import { permanentRedirect } from 'next/navigation';

/** Legacy `/play` URL. Middleware answers first; this keeps the same 308 if the route is ever reached. */
export default async function PlayPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { mode, ...rest } = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(rest)) {
    if (key === 'mode') continue;
    if (Array.isArray(value)) value.forEach((v) => params.append(key, v));
    else if (value != null) params.set(key, value);
  }
  const target = mode === 'join' ? '/join' : '/host';
  const qs = params.toString();
  permanentRedirect(qs ? `${target}?${qs}` : target);
}
