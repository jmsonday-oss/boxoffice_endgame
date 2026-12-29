# Box Office Higher or Lower

A guessing game: two movies are shown, and the player picks which one grossed more worldwide. Correct guesses keep going until the player reaches Avengers: Endgame.

## Run locally

Browsers block module loading from `file://`, so start a small local server:

```bash
python -m http.server 8000
```

Then open http://localhost:8000.

## Load your movie data

1. Download the TMDB dataset CSV (for example, the Kaggle "TMDB Movies Dataset").
2. Run:
   ```bash
   pip install pandas
   python scripts/prepare_data.py path/to/TMDB_all_movies.csv
   ```
3. This writes `data/movies.json`. If it is missing, the game falls back to `data/sample_movies.json`, which has approximate grosses for testing only.

The script expects the columns `id`, `title`, `revenue`, `release_date`, `poster_path`, and `status`. If your CSV has no `poster_path`, get it from the TMDB API (`/movie/{id}`) using a free API key.

## Run tests

```bash
npm test
```
(Requires Node 18 or newer. The tests have no dependencies.)

## Put it on GitHub Pages

1. Create a GitHub repo and push this folder to it.
2. In the repo, go to **Settings > Pages**.
3. Under "Build and deployment," choose **Deploy from a branch**, select `main` and `/ (root)`, and save.
4. Your site will be live at `https://<your-username>.github.io/<repo-name>/`.

The movie data is committed to the repo, so the site works without a server.

## Rules implemented

- Each row of the spreadsheet sets a max (within A ÷ max to A × max) and a min (B must be at least that fraction away from A on either side). The row is chosen by the gross A reaches.
- Movies under $60M and over $3,749,847,696 are excluded.
- Only English-language films with more than 2,000 TMDB votes are included.
- Movie A (the starting movie) always grosses less than $200,000,000.
- Each movie appears at most once per game.
- Movie B is higher 50% of the time (`HIGHER_CHANCE` in `js/rules.js`).
- If no film qualifies outside the min band, the min band is ignored for that round.
- The game ends on a wrong guess, or when Avengers: Endgame becomes Movie A.
- After a correct guess, the reveal stays for 1.5 seconds, then the next round starts. Tapping a card skips the wait. After a wrong guess or the win, the player clicks "See results."
- Results show the number of correct guesses and "Movies until Endgame," which is the rank of the film the player ended on. Films are ranked by worldwide gross across the whole list, with the highest-grossing film at rank 1.

## Assumptions to confirm

- Movie A's gross is shown, and Movie B's is hidden until the guess.
- Movies above $2.88B are excluded.
- "Movies until Endgame" equals the rank of the final film (see above). If the player wins, it is 0.
- If no movie exists on the chosen side of A, the game uses the other side, which can shift the 50/50 split slightly.
