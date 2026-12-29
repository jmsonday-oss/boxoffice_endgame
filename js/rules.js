// Band table from the spreadsheet. Each row starts at a worldwide gross (rung).
// max: Movie B must fall within A ÷ max to A × max.
// min: Movie B must be at least this fraction of A away from A on either side.
export const LADDER = [
  { rung: 60000000, max: 1.8, min: 0.15 },
  { rung: 105000000, max: 1.75, min: 0.08 },
  { rung: 183750000, max: 1.75, min: 0.04 },
  { rung: 294000000, max: 1.6, min: 0.025 },
  { rung: 441000000, max: 1.5, min: 0.02 },
  { rung: 595350000, max: 1.35, min: 0.015 },
  { rung: 803722500, max: 1.35, min: 0.01 },
  { rung: 964467000, max: 1.2, min: 0.005 },
  { rung: 1157360400, max: 1.2, min: 0.005 },
  { rung: 1388832480, max: 1.2, min: 0.005 },
  { rung: 1666598976, max: 1.2, min: 0.0 },
  { rung: 1999918771, max: 1.2, min: 0.0 },
  { rung: 2499898464, max: 1.25, min: 0.0 },
  { rung: 3749847696, max: 1.5, min: 0.0 },
];

export const MIN_GROSS = 60000000;
export const MAX_GROSS = 3749847696; // top rung of the ladder
export const START_MAX_GROSS = 200000000;
export const ENDGAME_TITLE = "Avengers: Endgame";

// Chance that Movie B grosses more than Movie A (50/50).
export const HIGHER_CHANCE = 0.5;

export function bandFor(gross) {
  let band = null;
  for (const row of LADDER) {
    if (gross >= row.rung) band = row;
    else break;
  }
  return band;
}

// Picks Movie B for a round.
// 1. B must be within A ÷ max to A × max, not already used, and not A itself.
// 2. B must also be outside the min band on either side of A.
//    If no film qualifies, the min band is ignored for this round.
// 3. Aim for a higher or lower B at HIGHER_CHANCE, falling back to the other side if empty.
export function pickNext(current, movies, usedIds, rng = Math.random) {
  const band = bandFor(current.gross);
  if (!band) return null;

  const a = current.gross;
  const lo = a / band.max;
  const hi = a * band.max;
  const inRange = movies.filter(
    (x) => !usedIds.has(x.id) && x.id !== current.id && x.gross >= lo && x.gross <= hi && x.gross !== a
  );
  const outside = inRange.filter((x) => x.gross <= a * (1 - band.min) || x.gross >= a * (1 + band.min));
  const candidates = outside.length ? outside : inRange;

  const higher = candidates.filter((x) => x.gross > a);
  const lower = candidates.filter((x) => x.gross < a);
  const preferHigher = rng() < HIGHER_CHANCE;
  const pool = preferHigher ? (higher.length ? higher : lower) : (lower.length ? lower : higher);
  if (pool.length === 0) return null;
  return pool[Math.floor(rng() * pool.length)];
}
