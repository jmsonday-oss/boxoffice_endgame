import { test } from "node:test";
import assert from "node:assert/strict";
import { bandFor, pickNext, ENDGAME_TITLE } from "../js/rules.js";
import { startGame, guess, stats, progressFor } from "../js/game.js";

// Gross ranking: Endgame #1, Big #2, Far #3, Close #4, Small #5
const sample = [
  { id: 1, title: "Small", gross: 65e6 },
  { id: 2, title: "Close", gross: 70e6 },
  { id: 3, title: "Far", gross: 100e6 },
  { id: 4, title: "Big", gross: 2.6e9 },
  { id: 5, title: ENDGAME_TITLE, gross: 2.8e9 },
];

const ranks = new Map(
  [...sample].sort((a, b) => b.gross - a.gross).map((m, i) => [m.id, i + 1])
);

function stateAt(current, next, startId = current.id) {
  return {
    movies: sample, ranks, startId, current, next,
    used: new Set([current.id, next.id]),
    seen: new Set([current.id, next.id]),
    correct: 0, status: "playing", lastResult: null,
  };
}

test("band lookup follows the spreadsheet rows", () => {
  assert.deepEqual(bandFor(60e6), { rung: 60000000, max: 1.8, min: 0.15 });
  assert.equal(bandFor(2.5e9).max, 1.25);
  assert.equal(bandFor(59e6), null);
});

test("Movie B stays within A's max band and is not a repeat", () => {
  // A = $65M, max 1.75 gives 37.1M to 113.75M. Far ($100M) is the only film
  // outside the min band of 15% (55.25M to 74.75M), so it is the only valid B.
  const next = pickNext(sample[0], sample, new Set([1]), () => 0.9);
  assert.equal(next.id, 3);
  // With Far used, only Close ($70M) is left. It is inside the min band, so the fallback
  // ignores the min band for this round and returns it.
  assert.equal(pickNext(sample[0], sample, new Set([1, 3]), () => 0.9).id, 2);
  // With everything used, no film is left and the game has no next round.
  assert.equal(pickNext(sample[0], sample, new Set([1, 2, 3, 4, 5]), () => 0.9), null);
});

test("Movie B cannot fall inside the min band", () => {
  // Close ($70M) is inside A's 15% min band, so it must never be picked.
  for (const r of [0.01, 0.3, 0.6, 0.99]) {
    const next = pickNext(sample[0], sample, new Set([1]), () => r);
    assert.notEqual(next.id, 2);
  }
});

test("starting movie is always below $200M", () => {
  const s = startGame(sample, () => 0.99);
  assert.ok(s.current.gross < 200e6);
});

test("correct guess on B reaching Endgame wins with 0 moves until Endgame", () => {
  const after = guess(stateAt(sample[3], sample[4]), "B", () => 0);
  assert.equal(after.status, "won");
  assert.equal(stats(after).won, true);
  assert.equal(stats(after).movesUntilEndgame, 0);
});

test("wrong guess: moves until Endgame is the rank of the last correct-guess film", () => {
  // Close ($70M, rank #4) vs Far ($100M): guessing A is wrong. The last correct-guess film is Close.
  const after = guess(stateAt(sample[1], sample[2]), "A", () => 0);
  assert.equal(after.status, "lost");
  assert.equal(stats(after).movesUntilEndgame, 4);
  assert.equal(stats(after).correct, 0);
});

test("progress bar: the current film's gross as a share of Endgame's gross", () => {
  assert.equal(progressFor(stateAt(sample[4], sample[3], sample[0].id)), 1);
  assert.ok(Math.abs(progressFor(stateAt(sample[1], sample[2], sample[0].id)) - 70e6 / 2.8e9) < 1e-9);
  assert.ok(Math.abs(progressFor(stateAt(sample[0], sample[1], sample[0].id)) - 65e6 / 2.8e9) < 1e-9);
});
