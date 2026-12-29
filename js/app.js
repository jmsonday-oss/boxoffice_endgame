import { startGame, guess, stats, progressFor } from "./game.js";
import { dayKey, puzzleNumber, replay, lastSevenDays, totals, shareText } from "./daily.js";

const $ = (id) => document.getElementById(id);
const fmt = (n) => "$" + Math.round(n).toLocaleString("en-US");
const REVEAL_MS = 1500; // how long a correct guess stays on screen before the next round
const WIN_MS = 2600;    // longer pause on a win so the marquee lights can run
const BULBS = 40;
const STORE_KEY = "boxOfficeEndgame.v1";

let movies = [];
let state = null;      // current game state
let prev = null;       // state before the last guess (used for the reveal)
let revealed = false;  // true while a reveal is showing
let advanceTimer = null;
let mode = "daily";    // "daily" or "practice"
let day = null;        // puzzle day of the daily run on screen
let picks = [];        // daily picks so far
let rng = Math.random; // seeded for the daily puzzle
let memory = null;     // used if the browser blocks storage

async function loadMovies() {
  for (const url of ["data/movies.json", "data/sample_movies.json"]) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch (_) {
      // try the next file
    }
  }
  throw new Error("No movie data found. Run scripts/prepare_data.py first.");
}

// Everything is saved in this browser only: one record per day, plus the run in progress.
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY));
    if (saved) return saved;
  } catch (_) {
    // storage blocked: fall through to memory
  }
  return memory ?? { history: {}, run: null };
}

function save(data) {
  memory = data;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(data));
  } catch (_) {
    // ignore: the game still works for this visit
  }
}

function recordOf(st) {
  const s = stats(st);
  return { correct: s.correct, moves: s.movesUntilEndgame, won: s.won, lost: st.status === "lost", done: st.status !== "playing" };
}

function showBest() {
  if (mode === "practice") {
    $("bestText").textContent = "Practice";
    return;
  }
  const best = totals(load().history, dayKey()).bestCorrect;
  $("bestText").textContent = best === null ? "Best: none yet" : `Best: ${best}`;
}

function fillCard(el, movie, showGross) {
  const poster = el.querySelector(".poster");
  poster.style.backgroundImage = movie.poster_url ? `url("${movie.poster_url}")` : "none";
  poster.dataset.empty = movie.poster_url ? "" : "1";
  el.querySelector(".title").textContent = movie.title;
  el.querySelector(".year").textContent = movie.year ?? "";
  el.querySelector(".gross").textContent = showGross
    ? `Worldwide gross: ${fmt(movie.gross)}`
    : "Worldwide gross: ?";
}

function setPickButtons(enabled) {
  for (const id of ["cardA", "cardB"]) {
    const el = $(id);
    el.classList.toggle("disabled", !enabled);
    el.tabIndex = enabled ? 0 : -1;
  }
}

// Label under the lights: Endgame's gross from the data, e.g. "Endgame: $2.9B".
function setEndgameLabel() {
  const endgame = movies.find((m) => m.title === "Avengers: Endgame");
  if (endgame) $("endgameLabel").textContent = `Endgame: $${(endgame.gross / 1e9).toFixed(1)}B`;
}

// Marquee: flip-board score and the row of bulbs that shows progress.
function updateHud() {
  const count = $("correctCount");
  if (count.textContent !== String(state.correct)) {
    count.textContent = state.correct;
    count.classList.remove("turn");
    if (state.correct > 0) {
      void count.offsetWidth; // restart the flip
      count.classList.add("turn");
    }
  }

  const p = progressFor(state);
  const lit = p >= 1 ? BULBS : Math.floor(p * BULBS);
  [...$("lights").children].forEach((bulb, i) => {
    const on = i < lit;
    bulb.classList.toggle("new", on && !bulb.classList.contains("on") && state.correct > 0);
    bulb.classList.toggle("on", on);
  });
  $("progressPct").textContent = Math.round(p * 100) + "%";
  $("lights").setAttribute("aria-valuenow", String(Math.round(p * 100)));
}

function resetMarquee() {
  $("boardMessage").hidden = true;
  $("scoreView").hidden = false;
  $("marquee").classList.remove("chase");
  $("lights").classList.remove("flicker");
  for (const bulb of $("lights").children) bulb.className = "";
  $("correctCount").textContent = "";
}

function weekHtml(history, today) {
  return lastSevenDays(history, today).map(({ day: d, record, isToday }) => {
    const letter = "SMTWTFS"[new Date(`${d}T00:00:00Z`).getUTCDay()];
    const played = record && (record.done || !isToday);
    const kind = played ? (record.won ? "won" : "played") : isToday ? "open" : "missed";
    const value = played ? record.correct : Number(d.slice(8));
    const label = `${d}: ${played ? `${record.correct} correct${record.won ? ", reached Endgame" : ""}` : isToday ? "today, not finished" : "not played"}`;
    return `<li class="${kind}${isToday ? " today" : ""}" aria-label="${label}"><span>${letter}</span><b>${played && record.won ? "★ " : ""}${value}</b></li>`;
  }).join("");
}

function showGameOver() {
  clearTimeout(advanceTimer);
  advanceTimer = null;
  const practice = mode === "practice";
  const today = dayKey();
  const data = load();
  const record = practice ? recordOf(state) : data.history[day] ?? recordOf(state);
  const sum = totals(data.history, today);
  const headline = record.won ? "You made it to the Endgame" : "Game over";

  $("boardMessage").textContent = headline;
  $("boardMessage").hidden = false;
  $("scoreView").hidden = true;

  $("overTitle").textContent = record.won ? headline : practice ? "Practice run" : `Your run · #${puzzleNumber(day)}`;
  const best = (value) => practice || value === null ? "" : `<small>Best: ${value}</small>`;
  $("statsList").innerHTML =
    `<li><b>${record.correct}</b>Correct guesses${best(sum.bestCorrect)}</li>` +
    `<li><b>${record.moves}</b>Movies until Endgame${best(sum.bestMoves)}</li>`;

  $("calendar").hidden = practice;
  if (!practice) {
    $("week").innerHTML = weekHtml(data.history, today);
    $("average").textContent = sum.average === null ? "–" : sum.average.toFixed(1);
    $("endgames").textContent = `★ ${sum.endgames}`;
  }

  const newDay = day !== today;
  $("share").hidden = practice;
  $("share").textContent = "Share";
  $("shareText").hidden = true;
  $("practice").textContent = practice ? "Play again" : "Practice";
  $("daily").hidden = !(practice || newDay);
  $("daily").textContent = newDay ? "Play today's puzzle" : "Today's result";
  $("nextNote").hidden = practice || newDay;

  $("gameover").hidden = false;
  window.scrollTo(0, 0);
  (practice ? $("practice") : $("share")).focus({ preventScroll: true });
  setPickButtons(false);
  $("feedback").textContent = "";
}

async function share() {
  const text = shareText(load().history[day] ?? recordOf(state), puzzleNumber(day));
  try {
    await navigator.clipboard.writeText(text);
    $("share").textContent = "Copied!";
  } catch (_) {
    // copying is blocked: show the text so it can be copied by hand
    $("shareText").value = text;
    $("shareText").hidden = false;
    $("shareText").select();
  }
}

function render() {
  updateHud();

  if (!revealed) {
    if (!state.next) return showGameOver();

    fillCard($("cardA"), state.current, true);
    fillCard($("cardB"), state.next, false);
    $("prompt").textContent = "Click the movie that grossed more.";
    $("feedback").textContent = "";
    $("gameover").hidden = true;
    for (const id of ["cardA", "cardB"]) $(id).classList.remove("correct", "wrong");
    setPickButtons(true);
    return;
  }

  const { lastResult } = state;
  fillCard($("cardA"), prev.current, true);
  fillCard($("cardB"), lastResult.next, true);

  const clickedId = lastResult.pick === "A" ? "cardA" : "cardB";
  for (const id of ["cardA", "cardB"]) $(id).classList.remove("correct", "wrong");
  $(clickedId).classList.add(lastResult.isCorrect ? "correct" : "wrong");

  if (!lastResult.isCorrect) $("lights").classList.add("flicker");
  if (state.status === "won") $("marquee").classList.add("chase");

  let message = lastResult.isCorrect ? "Correct!" : "Not quite.";
  message += ` ${lastResult.next.title} grossed ${fmt(lastResult.next.gross)}.`;
  if (state.status === "won") message += " You made it to the Endgame!";
  $("feedback").textContent = message;

  // Cards stay clickable during the reveal so a tap can skip the wait.
  setPickButtons(true);
}

// Click or keypress on a card: skips the reveal wait, or makes a guess.
function onCard(which) {
  if (revealed) {
    if (state.status === "playing") advance();
    else showGameOver();
    return;
  }
  pick(which);
}

function advance() {
  clearTimeout(advanceTimer);
  advanceTimer = null;
  if (state.status === "playing") {
    revealed = false;
    render();
  }
}

function pick(which) {
  if (mode === "daily") {
    const data = load();
    // Another tab may have moved on. Never allow a second attempt.
    const other = data.run && (data.run.day > day || (data.run.day === day && data.run.picks.length !== picks.length));
    if (other) return startDaily();
  }
  prev = state;
  state = guess(state, which, rng);
  if (mode === "daily") {
    picks.push(which);
    const data = load();
    data.run = { day, picks };
    data.history[day] = recordOf(state);
    save(data);
  }
  revealed = true;
  render();
  // A correct guess moves on by itself. A wrong guess or the win opens the results ticket.
  const wait = state.status === "won" ? WIN_MS : REVEAL_MS;
  advanceTimer = setTimeout(state.status === "playing" ? advance : showGameOver, wait);
}

function resetScreen() {
  clearTimeout(advanceTimer);
  advanceTimer = null;
  prev = null;
  revealed = false;
  $("gameover").hidden = true;
  resetMarquee();
  setEndgameLabel();
}

// Today's puzzle: resume it, show its result, or begin it.
function startDaily() {
  mode = "daily";
  day = dayKey();
  const data = load();
  picks = data.run?.day === day ? [...data.run.picks] : [];
  resetScreen();
  const run = replay(movies, day, picks);
  state = run.state;
  rng = run.rng;
  showBest();
  const finished = data.history[day]?.done || state.status !== "playing";
  if (finished) {
    if (run.prev) {
      prev = run.prev;
      revealed = true;
    }
    render();
    showGameOver();
  } else {
    render();
  }
}

function startPractice() {
  mode = "practice";
  rng = Math.random;
  resetScreen();
  state = startGame(movies, rng);
  showBest();
  render();
}

for (const [id, which] of [["cardA", "A"], ["cardB", "B"]]) {
  const el = $(id);
  el.onclick = () => { if (!el.classList.contains("disabled")) onCard(which); };
  el.onkeydown = (e) => {
    if ((e.key === "Enter" || e.key === " ") && !el.classList.contains("disabled")) {
      e.preventDefault();
      onCard(which);
    }
  };
}
$("share").onclick = share;
$("practice").onclick = startPractice;
$("daily").onclick = startDaily;

// Build the marquee bulbs and scatter the stars once.
for (let i = 0; i < BULBS; i++) $("lights").appendChild(document.createElement("i"));
for (let i = 0; i < 60; i++) {
  const star = document.createElement("i");
  star.style.cssText = `left:${(i * 61.8) % 100}%;top:${(i * 37.9) % 70}%;animation-delay:${(i % 13) * 0.35}s`;
  $("sky").appendChild(star);
}

loadMovies()
  .then((data) => {
    movies = data;
    $("prompt").textContent = "Click the movie that grossed more.";
    startDaily();
  })
  .catch((err) => {
    $("prompt").textContent = err.message;
  });
