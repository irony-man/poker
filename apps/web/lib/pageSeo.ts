/** Title and description for the main play pages, shared by metadata and JSON-LD. */
export const PAGE_SEO = {
  solo: {
    path: '/solo',
    title: 'Play Poker vs Bots Free (No Real Money) – Solo Practice',
    description:
      "Practice Texas Hold'em against a catalog of poker bots with distinct playstyles. 100% free, play money only, no signup needed.",
  },
  public: {
    path: '/public',
    title: 'Free Public Poker Tables Online (No Real Money)',
    description:
      "Join open public Texas Hold'em tables with other players or spectate for free. Play money only, no real money.",
  },
  contests: {
    path: '/contests',
    title: 'Free Play-Money Poker Contests & Tournaments',
    description:
      "Enter free play-money Texas Hold'em contests: knockout freezeouts and fixed-hand rounds with standings. No real money.",
  },
  host: {
    path: '/host',
    title: 'Host a Free Private Poker Table with Friends & Bots',
    description:
      "Create a free private Texas Hold'em table, share a room code with friends and fill empty seats with bots. Play money only.",
  },
  join: {
    path: '/join',
    title: 'Join a Free Private Poker Game by Code',
    description:
      "Enter a room code to join a friend's private Texas Hold'em table. 100% free, play money only.",
  },
} as const;
