'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { GadhaRoom } from '@/components/gadha/GadhaRoom';
import { GadhaTable } from '@/components/gadha/GadhaTable';
import { loadGadhaGame } from '@/lib/gadhaLadan/localGame';

/** Local practice deals stay in this browser. Anything else is a server room. */
export function GadhaEntry({ id }: { id: string }) {
  const invite = useSearchParams().get('invite');
  const [local, setLocal] = useState<boolean | null>(id.startsWith('local-') ? true : null);

  useEffect(() => {
    if (id.startsWith('local-')) {
      setLocal(true);
      return;
    }
    setLocal(loadGadhaGame(id) != null);
  }, [id]);

  if (local == null) return <div className="h-full bg-page" />;
  if (local) return <GadhaTable id={id} />;
  return <GadhaRoom id={id} inviteHint={invite} />;
}
