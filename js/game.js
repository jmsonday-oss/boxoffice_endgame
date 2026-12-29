import { pickNext, ENDGAME_TITLE, MIN_GROSS, START_MAX_GROSS } from "./rules.js";

// Rank every film in the list by gross (1 = highest).
function rankMap(movies) {
  const ranked = [...movies].sort((a, b) => b.gross - a.gross);
  return new Map(ranked.map((m, i) => [m.id, i + 1]));
}

// Pure game-state functions. No DOM code here, so these are easy to test.

export function startGame(movies, rng = Math.random) {
  if (!movies.some((m) => m.title === ENDGAME_TITLE)) {
    throw new Error(`"${ENDGAME_TITLE}" is missing from the movie data`);
  }
  const eligible = movies.filter(
    (m) => m.title !== ENDGAME_TITLE && m.gross >= MIN_GROSS && m.gross < START_MAX_GROSS
  );
  if (eligible.length === 0) throw new Error("No eligible movies to start with");

  const current = eligible[Math.floor(rng() * eligible.length)];
  const used = new Set([current.id]);
  const next = pickNext(current, movies, used, rng);

  return {
    movies,
    ranks: rankMap(movies),
    startId: current.id,
    current,            // Movie A
    next,               // Movie B (null if the game can't continue)
    used,
    seen: new Set([current.id]),
    correct: 0,
    status: next ? "playing" : "ended",   // playing | won | lost | ended
    lastResult: null,
  };
}

// pick is "A" or "B": the movie the player says grossed more.
export function guess(state, pick, rng = Math.random) {
  if (state.status !== "playing") return state;

  const { current, next, movies } = state;
  const higher = next.gross > current.gross ? "B" : "A";
  const isCorrect = pick === higher;

  const used = new Set(state.used); used.add(next.id);
  const seen = new Set(state.seen); seen.add(next.id);
  const lastResult = { pick, higher, isCorrect, next };

  if (!isCorrect) {
    return { ...state, used, seen, lastResult, status: "lost" };
  }

  const correct = state.correct + 1;
  // If B was picked and correct, B becomes the new A. If A was picked, A stays.
  const newCurrent = pick === "B" ? next : current;

  if (newCurrent.title === ENDGAME_TITLE) {
    return { ...state, current: newCurrent, next: null, used, seen, correct, lastResult, status: "won" };
  }

  const newNext = pickNext(newCurrent, movies, used, rng);
  if (!newNext) {
    return { ...state, current: newCurrent, next: null, used, seen, correct, lastResult, status: "ended" };
  }

  return { ...state, current: newCurrent, next: newNext, used, seen, correct, lastResult, status: "playing" };
}

// Progress toward Endgame: the box office of the last completed correct guess,
// as a share of Endgame's worldwide gross. Endgame itself is 1.
export function progressFor(state) {
  const endgame = state.movies.find((m) => m.title === ENDGAME_TITLE);
  return Math.max(0, Math.min(1, state.current.gross / endgame.gross));
}

// Final stats for the results screen.
// movesUntilEndgame = rank of the film the player was on after their last correct guess.
// A win counts as 0.
export function stats(state) {
  const endgame = state.movies.find((m) => m.title === ENDGAME_TITLE);
  const endedOn = state.status === "won" ? endgame : state.current;
  const movesUntilEndgame = endedOn.id === endgame.id ? 0 : state.ranks.get(endedOn.id);
  return {
    correct: state.correct,
    won: state.status === "won",
    movesUntilEndgame,
  };
}
