# Changelog

## 2026-12-22: Step 2, the board and the app

- **The app:** a home screen, match setup, players, past matches, a simple result with rematch, and backup. Installs on the phone as "Darts" and works offline. On an iPhone, a browser tab shows how to install it.
- **Match screen** as in design C, for one to four players: press, drag and release on the board with a magnifier, number keys, a two-second pause after each visit, undo, correcting any dart in the leg, checkout suggestions, and a screen that stays on.
- **Board** (`app/src/board/`): turns a position in millimetres into a field, tested on both sides of every ring and wire.
- **Saving** (`app/src/db/`): every dart is saved at once with its position, and an unfinished match continues on the same dart.
- **Backup:** save everything to a file, then merge it or replace everything. A reminder comes after 14 days. Tested by exporting and importing without losing a dart.
- **Publishing:** `.github/workflows/deploy.yml` is written but has never run.
- Not yet: hit maps, statistics, records and the ghost.

## 2026-12-22: Step 1, the game rules

- **Rules** (`app/src/game/`): 501 and 301, single or double out, 1 to 4 players, first to X legs, busts, undo, correcting an earlier dart, and checkout suggestions. Separate from the interface.
- **Tests:** every rule has tests. Checkout suggestions are compared with every possible finish, for every score and 1 to 3 darts left. A test also plays random matches with corrections and undos.
- **Spec:** `app/SPEC.md` holds everything agreed so far.
- **Design:** three mockups in `app/design/mockups.html`. Chosen: C, Versus, with a bigger number for the player throwing.
