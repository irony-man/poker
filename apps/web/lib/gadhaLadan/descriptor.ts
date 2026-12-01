/**
 * Gadha Ladan entry for a later games list.
 * Import this descriptor from that list. Do not copy the fields into gamesCatalog.
 */
export const gadhaLadanGame = {
  id: 'gadha-ladan',
  title: 'Gadha Ladan',
  href: '/gadha-ladan',
  badge: 'Cards',
  category: 'cards-memory',
  description: 'Bhabhi / Thulla. Four players, the ace of spades leads, and the last player holding cards is the Gadha.',
  meta: ['4 players', 'vs Bots'],
  rules: [
    'The player with the ace of spades leads it.',
    'Follow the led suit. A card off suit is a thulla and ends the round.',
    'If everyone follows, the pile is discarded. A thulla pile is picked up by the led-suit winner.',
    'Empty hands are safe. The last player still holding cards is the Gadha.',
  ],
} as const;
