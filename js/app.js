import { startGame, guess, stats, progressFor } from "./game.js";

const $ = (id) => document.getElementById(id);
const fmt = (n) => "$" + Math.round(n).toLocaleString("en-US");
const REVEAL_MS = 1500; // how long a correct guess stays on screen before the next round
const BEST_KEY = "movieGuessPersonalBest";

let movies = [];
let state = null;      // current game state
let prev = null;       // state before the last guess (used for the reveal)
let revealed = false;  // true while a reveal is showing
let advanceTimer = null;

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

// Best is stored in this browser only. Storage can be blocked, so every access is guarded.
function loadBest() {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY)) || null;
  } catch (_) {
    return null;
  }
}

function saveBest(best) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch (_) {
    // ignore: the game still works without saved bests
  }
}

// Higher correct guesses is better. Fewer movies until Endgame is better (a win is 0).
function updateBest(s) {
  const previous = loadBest();
  const best = {
    correct: Math.max(previous?.correct ?? 0, s.correct),
    movesUntilEndgame: previous
      ? Math.min(previous.movesUntilEndgame, s.movesUntilEndgame)
      : s.movesUntilEndgame,
  };
  saveBest(best);
  return best;
}

function showBest() {
  const best = loadBest();
  $("bestText").textContent = best ? `Best: ${best.correct}` : "Best: none yet";
}

function fillCard(el, movie, showGross) {
  el.querySelector(".poster").style.backgroundImage = movie.poster_url
    ? `url("${movie.poster_url}")`
    : "none";
  el.querySelector(".poster").textContent = movie.poster_url ? "" : "No poster";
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

// Top bar: correct count and progress bar. The bar has no percentage label.
// Label under the progress bar: Endgame's gross from the data, e.g. "Endgame: $2.9B".
function setEndgameLabel() {
  const endgame = movies.find((m) => m.title === "Avengers: Endgame");
  if (endgame) $("endgameLabel").textContent = `Endgame: $${(endgame.gross / 1e9).toFixed(1)}B`;
}

function updateHud() {
  $("correctCount").textContent = state.correct;
  const p = progressFor(state);
  $("progressFill").style.width = (p * 100).toFixed(1) + "%";
  $("progressPct").textContent = Math.round(p * 100) + "%";
  $("progressFill").parentElement.setAttribute("aria-valuenow", String(Math.round(p * 100)));
}

function showGameOver() {
  clearTimeout(advanceTimer);
  advanceTimer = null;
  const s = stats(state);
  $("gameover").hidden = false;
  $("overTitle").textContent = s.won ? "You made it to the Endgame" : "Game over";

  const finished = state.status === "won" || state.status === "lost";
  const best = finished ? updateBest(s) : loadBest();
  const correctBest = best ? `Best: ${best.correct}` : "Best: none yet";
  const movesBest = best ? `Best: ${best.movesUntilEndgame}` : "Best: none yet";
  $("statsList").innerHTML =
    `<li>Correct guesses: ${s.correct}<small>${correctBest}</small></li>` +
    `<li>Movies until Endgame: ${s.movesUntilEndgame}<small>${movesBest}</small></li>`;
  showBest();

  setPickButtons(false);
  $("feedback").textContent = "";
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

  let message = lastResult.isCorrect ? "Correct!" : "Not quite.";
  if (state.status === "won") message += " You reached Avengers: Endgame!";
  $("feedback").textContent = message;

  // While a correct guess is showing, a click on either card skips the wait.
  setPickButtons(state.status === "playing");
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
  prev = state;
  state = guess(state, which);
  revealed = true;
  render();
  // A correct guess moves on by itself. A wrong guess or the win opens the results bubble.
  advanceTimer = setTimeout(state.status === "playing" ? advance : showGameOver, REVEAL_MS);
}

function start() {
  clearTimeout(advanceTimer);
  advanceTimer = null;
  prev = null;
  revealed = false;
  state = startGame(movies);
  setEndgameLabel();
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
$("restart").onclick = start;

loadMovies()
  .then((data) => {
    movies = data;
    $("prompt").textContent = "Click the movie that grossed more.";
    start();
  })
  .catch((err) => {
    $("prompt").textContent = err.message;
  });
