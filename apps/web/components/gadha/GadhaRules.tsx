'use client';
import { Button } from '@/components/ui';

import type { BotLevel } from '@poker/gadha-engine';
import { Modal } from '@/components/ui/Modal';
import { gadhaLadanGame } from '@/lib/gadhaLadan/descriptor';

const STEPS = [
  {
    n: '1',
    title: 'Deal and the ace of spades',
    body: '52 cards, 13 each. The player holding the ace of spades must lead it. Play continues clockwise.',
  },
  {
    n: '2',
    title: 'Follow suit',
    body: 'Play a card of the led suit when you have one. Rank runs from 2 low to ace high. Suits have no rank.',
  },
  {
    n: '3',
    title: 'Thulla or discard',
    body: 'A card off suit is a thulla and the round ends at once. The highest card of the led suit picks up the pile. If everyone follows, the pile is discarded and that winner leads.',
  },
  {
    n: '4',
    title: 'Safe, or the Gadha',
    body: 'An empty hand after a round makes you safe. Safe players are skipped. The last player still holding cards is the Gadha. If everyone empties on the same round, there is no Gadha.',
  },
] as const;

export function GadhaRules({
  open,
  onClose,
  botLevel,
}: {
  open: boolean;
  onClose: () => void;
  botLevel?: BotLevel;
}) {
  if (!open) return null;
  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="gadha-rules-title"
      size="xl"
      panelClassName="lobby-paper border border-line bg-panel text-primary shadow-xl"
      contentClassName="p-5"
    >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="gadha-rules-title" className="font-title-page text-xl">
              How Gadha Ladan works
            </h2>
            <p className="mt-1 text-sm text-muted">Bhabhi / Thulla. Free play, no chips staked.</p>
          </div>
          <Button variant="unstyled" type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={onClose}>
            Close
          </Button>
        </div>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2">
          {STEPS.map((step) => (
            <li key={step.n} className="rounded-2xl border border-line bg-raised p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sidebar text-sm font-semibold text-on-chrome">
                  {step.n}
                </span>
                <b>{step.title}</b>
              </div>
              <p className="mt-2 text-sm leading-5 text-muted">{step.body}</p>
            </li>
          ))}
        </ol>
        <ul className="mt-4 grid gap-2 text-sm text-muted sm:grid-cols-2">
          {gadhaLadanGame.rules.map((line) => (
            <li key={line}>{line}</li>
          ))}
          <li>Easy plays a legal card at random. Medium sheds high cards. Hard counts what is still out. Mixed gives the three bots one of each.</li>
          {botLevel ? <li>This table is set to {botLevel}.</li> : null}
        </ul>
    </Modal>
  );
}
