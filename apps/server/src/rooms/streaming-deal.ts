/** Private hosted tables only. Public matchmaking and contests stay on a fair deck. */
export function shouldUseStreamingDeal(opts: {
  tournament: boolean;
  matchmade: boolean;
  seatedUserIds: readonly string[];
  enabled: (userId: string) => boolean;
}): boolean {
  if (opts.tournament || opts.matchmade) return false;
  return opts.seatedUserIds.some((userId) => opts.enabled(userId));
}
