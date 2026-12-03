/** Teen Patti entry for the games list. Practice chips only. The wallet is not used. */
export const teenPattiGame = {
  id: 'teen-patti',
  title: 'Teen Patti',
  href: '/teen-patti',
  badge: 'Cards',
  category: 'cards-memory',
  description:
    'Three cards each, one pot. Boot, play blind or seen, and the best hand takes the practice pot.',
  meta: ['3–6 players', 'vs Bots'],
  rules: [
    'Everyone antes the boot, then gets 3 cards.',
    'A blind bet is 1× the stake. After you look, a chaal is 2×.',
    'Pack folds. A seen player may side-show the previous seen player.',
    'With 2 players left, show. Trail beats pure sequence, sequence, color, pair, then high card.',
  ],
} as const;
