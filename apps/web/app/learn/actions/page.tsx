import type { Metadata } from 'next';
import { JsonLd } from '@/components/JsonLd';
import { ActionsView } from '@/components/learn/ActionsView';
import { pageJsonLd, publicPageMetadata } from '@/lib/site';

const title = 'Betting actions';
const description = "Check, call, raise, fold and all-in in No-Limit Hold'em. Play money only.";
const path = '/learn/actions';

export const metadata: Metadata = publicPageMetadata({ title, description, path });

export default function ActionsPage() {
  return (
    <>
      <JsonLd data={pageJsonLd({ path, name: title, description })} />
      <ActionsView />
    </>
  );
}
