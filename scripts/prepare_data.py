"""Build data/movies.json from the TMDB_all_movies.csv export.

Usage:
    pip install pandas
    python scripts/prepare_data.py path/to/TMDB_all_movies.csv

Keeps films that are marked "Released", have a poster, grossed between
$60,000,000 and the top rung of the spreadsheet ladder ($3,749,847,696), have more
than 2,000 TMDB votes, and have English as the original language.
Output: data/movies.json with {id, title, year, gross, poster_url} per movie.
"""
import json
import sys
from pathlib import Path

import pandas as pd

MIN_GROSS = 60_000_000
MAX_GROSS = 3_749_847_696          # top rung of the spreadsheet ladder
MIN_VOTES = 2000                   # keep films with more than this many TMDB votes
LANGUAGE = "en"                    # original language code
ENDGAME = "Avengers: Endgame"
POSTER_BASE = "https://image.tmdb.org/t/p/w500"
OUT = Path(__file__).resolve().parent.parent / "data" / "movies.json"


def main(csv_path: str) -> None:
    df = pd.read_csv(csv_path, low_memory=False)

    required = {"id", "title", "revenue", "release_date", "poster_path", "status", "vote_count", "original_language"}
    missing = required - set(df.columns)
    if missing:
        sys.exit(f"CSV is missing columns: {sorted(missing)}. Check the header row.")

    df = df[df["status"] == "Released"]
    df = df.rename(columns={"revenue": "gross"})
    df = df[(df["gross"] >= MIN_GROSS) & (df["gross"] <= MAX_GROSS)]
    df = df[(df["vote_count"] > MIN_VOTES) & (df["original_language"] == LANGUAGE)]
    df = df.dropna(subset=["title", "poster_path"]).drop_duplicates(subset="id").copy()
    df["year"] = pd.to_datetime(df["release_date"], errors="coerce").dt.year

    movies = [
        {
            "id": int(r["id"]),
            "title": str(r["title"]),
            "year": None if pd.isna(r["year"]) else int(r["year"]),
            "gross": int(r["gross"]),
            "poster_url": POSTER_BASE + str(r["poster_path"]),
        }
        for r in df.to_dict("records")
    ]

    if not any(m["title"] == ENDGAME for m in movies):
        print(f"Warning: '{ENDGAME}' is not in the output. The game needs it.")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(movies, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {len(movies):,} movies to {OUT}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python scripts/prepare_data.py path/to/TMDB_all_movies.csv")
    main(sys.argv[1])
