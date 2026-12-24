# Chess Game Review

Unlimited game reviews for your chess.com games: best moves, mistakes, accuracy and an
evaluation graph. Everything is in one file, `index.html`.

## Use it

1. Download `index.html` and open it in a browser (double-click it).
2. Enter your chess.com username and pick a finished game.
3. Press **My next mistake** to jump through your errors. The green arrow is the best move.
   Click any move in the suggested lines, or move the pieces yourself, to explore.

You can also paste a game's PGN instead of using a username.

Games come from chess.com's public API, so no password is needed. The Stockfish engine runs
in your browser.

## On an Android phone

Download [`android/chess-review.apk`](android/chess-review.apk) on the phone, open it, and allow the
install when Android asks. It needs Android 10 or later. Loading games needs the internet; analysis
runs on the phone.

## How moves are graded

Each move is graded by how much it lowers your winning chances:

| Drop | Grade |
| --- | --- |
| engine's first choice | Best |
| under 2 points | Excellent |
| 2 to 5 | Good |
| 5 to 10 | Inaccuracy |
| 10 to 20 | Mistake |
| 20 or more | Blunder |

chess.com's exact formulas are private, so labels and accuracy will not match its numbers exactly.

## Change it

Edit the files in `src/`, then run `python3 build.py` to rebuild `index.html`.
To rebuild the Android app after that, see `android/build.sh`.

## Licences

Stockfish.js and the chess pieces (from chessground) are GPLv3, so the bundled app is GPLv3 too;
see `vendor/LICENSE-stockfish-GPLv3.txt`. chess.js is BSD-2-Clause.
Stockfish.js source: https://github.com/nmrugg/stockfish.js
