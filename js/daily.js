import { startGame, guess } from "./game.js";

// Daily puzzle logic. No DOM or storage here, so it is easy to test.

export const LAUNCH_DAY = "2026-12-29"; // puzzle #1. Change this if you launch on a later day.
export const SITE_URL = "https://jmsonday-oss.github.io/boxoffice_endgame/";

// The puzzle day is the calendar date in Los Angeles, so it rolls over at
// midnight Pacific, which is 3 AM Eastern all year.
export function dayKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

const toUTC = (day) => Date.parse(`${day}T00:00:00Z`);
export const shiftDay = (day, n) => new Date(toUTC(day) + n * 86400000).toISOString().slice(0, 10);
export const puzzleNumber = (day) => Math.max(1, Math.round((toUTC(day) - toUTC(LAUNCH_DAY)) / 86400000) + 1);

// Same text in, same random sequence out, on every device.
export function seededRng(text) {
  let a = 2166136261;
  for (const ch of text) a = Math.imul(a ^ ch.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Rebuild a day's run from the picks made so far (used to resume after a refresh).
export function replay(movies, day, picks) {
  const rng = seededRng(`box-office-endgame:${day}`);
  let state = startGame(movies, rng);
  let prev = null;
  for (const pick of picks) {
    if (state.status !== "playing") break;
    prev = state;
    state = guess(state, pick, rng);
  }
  return { state, prev, rng };
}

// The seven days ending today. record is null for days with no play.
export function lastSevenDays(history, today) {
  return Array.from({ length: 7 }, (_, i) => {
    const day = shiftDay(today, i - 6);
    return { day, record: history[day] ?? null, isToday: day === today };
  });
}

// A day counts once it is finished, or once it is over (an abandoned run).
const counts = (history, today) =>
  Object.entries(history).filter(([day, r]) => r.done || day < today);

export function totals(history, today) {
  const all = counts(history, today).map(([, r]) => r);
  const week = lastSevenDays(Object.fromEntries(counts(history, today)), today)
    .filter((d) => d.record).map((d) => d.record.correct);
  return {
    average: week.length ? week.reduce((a, b) => a + b, 0) / week.length : null,
    endgames: all.filter((r) => r.won).length,
    bestCorrect: all.length ? Math.max(...all.map((r) => r.correct)) : null,
    bestMoves: all.length ? Math.min(...all.map((r) => r.moves)) : null,
  };
}

// Spoiler-free result: one square per guess, ten to a line.
export function shareText(record, number) {
  const squares = [...Array(record.correct).fill("🟩"), ...(record.lost ? ["🟥"] : [])];
  const rows = [];
  for (let i = 0; i < squares.length; i += 10) rows.push(squares.slice(i, i + 10).join(""));
  const summary = record.won
    ? `⭐ ${record.correct} correct, made it to Endgame!`
    : `${record.correct} correct`;
  return [`🎬 Box Office Endgame #${number}`, ...rows, summary, SITE_URL].join("\n");
}
