import Link from 'next/link';
import { PlayingCard } from '@/components/PlayingCard';

const RANKS = [
  {
    name: 'Trail',
    aka: 'Three of a kind. AAA is the best hand in the game.',
    chance: '0.24%',
    cards: ['As', 'Ah', 'Ad'],
  },
  {
    name: 'Pure sequence',
    aka: 'Three in a row, same suit. A-K-Q is highest, A-2-3 is second.',
    chance: '0.22%',
    cards: ['Qh', 'Kh', 'Ah'],
  },
  {
    name: 'Sequence',
    aka: 'Three in a row, mixed suits.',
    chance: '3.26%',
    cards: ['4c', '5d', '6s'],
  },
  {
    name: 'Color',
    aka: 'Three of one suit, not in a row. Compare the high card first.',
    chance: '4.96%',
    cards: ['Ac', '9c', '4c'],
  },
  {
    name: 'Pair',
    aka: 'Two of a rank. The higher pair wins, then the odd card.',
    chance: '16.94%',
    cards: ['Ks', 'Kh', '7d'],
  },
  {
    name: 'High card',
    aka: 'None of the above. The highest card wins, then the next, then the last.',
    chance: '74.39%',
    cards: ['Ad', 'Jc', '8s'],
  },
] as const;

const BASICS = [
  { title: 'Ante the boot', body: 'Everyone puts the boot into the pot. Three cards are dealt face down to each player.' },
  { title: 'Blind or seen', body: 'You can bet without looking (blind) or look first (seen). Blind is cheaper: 1×–2× the stake. Seen pays 2×–4×.' },
  { title: 'Bet clockwise', body: 'On your turn: chaal (call), raise (double), or pack (fold). The stake only goes up.' },
  { title: 'Side-show', body: 'A seen player can ask the previous seen player to compare privately. The weaker hand packs. On a tie, the player who asked packs.' },
  { title: 'Show', body: 'When 2 players are left, either can pay to show. The best hand takes the pot. On a tie, the player who did not ask wins.' },
  { title: 'Last one standing', body: 'If everyone else packs, the last player wins the pot without showing.' },
] as const;

export function HowToPlay() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-10">
      <header>
        <Link href="/teen-patti" className="text-sm font-semibold text-brass">
          Teen Patti
        </Link>
        <h1 className="mt-2 font-display text-3xl font-bold text-primary">How to play Teen Patti</h1>
        <p className="mt-1 text-sm text-muted">3 cards, 3–6 players, one pot. Play money only.</p>
        <Link
          href="/teen-patti/play?boot=50"
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-brass px-5 text-sm font-bold text-sidebar"
        >
          Practise vs bots
        </Link>
      </header>

      <section>
        <h2 className="font-display text-xl font-bold text-primary">The basics</h2>
        <ol className="mt-3 flex flex-col gap-3">
          {BASICS.map((step, index) => (
            <li key={step.title} className="rounded-2xl border border-line bg-page p-4">
              <p className="text-xs font-bold text-brass">{index + 1}</p>
              <p className="font-semibold text-primary">{step.title}</p>
              <p className="mt-1 text-sm text-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold text-primary">What each move costs</h2>
        <p className="mt-1 text-sm text-muted">Example with the stake at 100. The stake is set by the last blind bet.</p>
        <div className="mt-3 overflow-hidden rounded-2xl border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-chrome text-on-chrome [--on-chrome:255_255_255]">
              <tr>
                <th className="px-3 py-2 font-semibold">Action</th>
                <th className="px-3 py-2 font-semibold">Blind pays</th>
                <th className="px-3 py-2 font-semibold">Seen pays</th>
              </tr>
            </thead>
            <tbody className="text-primary">
              <tr className="border-t border-line">
                <td className="px-3 py-2">Chaal</td>
                <td className="px-3 py-2">1× stake (100)</td>
                <td className="px-3 py-2">2× stake (200)</td>
              </tr>
              <tr className="border-t border-line">
                <td className="px-3 py-2">Raise</td>
                <td className="px-3 py-2">2× stake (200)</td>
                <td className="px-3 py-2">4× stake (400)</td>
              </tr>
              <tr className="border-t border-line">
                <td className="px-3 py-2">Side-show</td>
                <td className="px-3 py-2">not allowed</td>
                <td className="px-3 py-2">2× stake</td>
              </tr>
              <tr className="border-t border-line">
                <td className="px-3 py-2">Show</td>
                <td className="px-3 py-2">1× stake</td>
                <td className="px-3 py-2">2× stake</td>
              </tr>
              <tr className="border-t border-line">
                <td className="px-3 py-2">Pack</td>
                <td className="px-3 py-2">free</td>
                <td className="px-3 py-2">free</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold text-primary">Hand rankings</h2>
        <p className="mt-1 text-sm text-muted">High to low. Chance of being dealt.</p>
        <ol className="mt-3 flex flex-col gap-3">
          {RANKS.map((rank, index) => (
            <li key={rank.name} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-page p-3">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-sidebar text-xs font-bold text-on-chrome [--on-chrome:255_255_255]">
                {index + 1}
              </span>
              <span className="flex gap-1" aria-hidden>
                {rank.cards.map((code) => (
                  <PlayingCard key={code} code={code} size="xs" />
                ))}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-primary">{rank.name}</span>
                <span className="block text-sm text-muted">{rank.aka}</span>
              </span>
              <span className="text-xs font-semibold text-brass">{rank.chance}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-muted">
          A-2-3 is the second-highest sequence after A-K-Q. Suits are never ranked.
        </p>
      </section>
    </div>
  );
}
