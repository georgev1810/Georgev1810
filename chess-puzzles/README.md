# Chess Puzzles for Android

An offline chess puzzle app with Easy, Normal and Hard levels, a Famous Games section, a daily puzzle, themes, hints, step-through solutions and a puzzle rating.

**Install:** copy [`release/chess-puzzles.apk`](release/chess-puzzles.apk) to an Android 8.0+ phone, open it, and allow installs from that source when Android asks.

## Layout
- `app/src/main/assets/`: the game (plain HTML, CSS and JavaScript). `puzzles.js` is generated.
- `app/src/main/java/`: small full-screen Android host.
- `tools/`: puzzle pipeline and UI test.

## Build
```
ANDROID_HOME=/path/to/sdk gradle assembleRelease
```
Needs JDK 17+, Gradle 8.11+, and Android SDK 35. `sideload.keystore` is a public sideloading key, so new builds install over old ones. Use a private key if you ever publish to a store.

## Puzzle pipeline
Needs Stockfish and `pip install chess`. Run in `tools/`:
1. `fetch_games.py` and `fetch_mates.py` get titled-player games from Chess.com's public data API.
2. `mine.py famous|positions|master|studies` finds positions with a single winning move. `positions` reads the PGN named by `POSITIONS_PGN`.
3. `finalize.py` re-checks every line and estimates difficulty. `emit.py` writes `puzzles.js`.

`node tools/ui_test.js` plays every puzzle through the real interface (needs Playwright).

Difficulty ratings are engine-based estimates, not measured from human solvers.

## Credits
Grandmaster positions from [chess-console-puzzles](https://github.com/shaack/chess-console-puzzles) (MIT), [chess.js](https://github.com/jhlywa/chess.js) (BSD-2-Clause), Montserrat (OFL). Piece artwork is original (`tools/pieces.py`). Not affiliated with Chess.com.
