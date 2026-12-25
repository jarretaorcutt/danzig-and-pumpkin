// The damage bill. The game still counts points; a point of destruction is worth a fixed number of dollars.
//
// High scores: the saved number (dp_hiscores_v1) stays in points, exactly as versions 1 and 2 wrote it, and is only
// turned into dollars when it is shown. So old records keep their rank, need no conversion, and an older version of
// the game opened in the same browser still reads them correctly.
export const DOLLARS_PER_POINT = 1000;

/** "$48,750,000" for the counters. */
export const dollars = (points) => `$${Math.round((points || 0) * DOLLARS_PER_POINT).toLocaleString('en-US')}`;

/** "$48 million" for the reporter and the headlines. */
export function moneyWords(points) {
  const n = Math.round(points || 0) * DOLLARS_PER_POINT;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1).replace('.0', '')} billion`;
  if (n >= 1e6) return `$${n >= 1e7 ? Math.round(n / 1e6) : (n / 1e6).toFixed(1).replace('.0', '')} million`;
  return `$${n.toLocaleString('en-US')}`;
}
