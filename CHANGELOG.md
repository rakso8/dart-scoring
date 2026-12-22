# Changelog

## 2026-12-22: Step 5, the ghost

- **Ghost** (`app/src/match/ghost.ts`): in a solo match you can play against your own record leg, dart by dart. It has its own score opposite yours, and its darts are light blue on the board. Turn it on with **Play against ghost** under New match, or with **Ghost** in the bottom menu during a match. It is off for every new match.
- It keeps up with undo, corrections, busts and closing the app. If it finishes first, you play on. It never counts in statistics, records or hit maps.
- **Backup** includes whether the ghost is on. Older backup files still import.
- **Tests:** 300 random matches with undo, corrections and busts check that the ghost, the scores and the comparison line always agree.
- This was the last step of phase 1. Everything was checked once from start to finish on the computer, not yet on a phone.

## 2026-12-22: Step 4, solo records

- **Records** (`app/src/stats/records.ts`): fewest darts, best first nine, highest checkout and most 180s, per player and per kind of game, from finished solo matches. Worked out from the saved matches, so they follow when a match is deleted or a backup is imported.
- **During a solo match:** a line says how many points you are ahead of or behind your record leg after the same number of darts, or that the record is out of reach.
- **New match** shows the record to beat, and the **result screen** which records you broke or equalled.
- **Player screen:** the records for the chosen kind of game. Tap one to open its match.
- **Tests:** the fewest darts needed to finish is checked against every possible dart, for every score. Random matches check that the line agrees with how the leg ends.
- To confirm: best first nine replaces "highest average" (spec, section 7).
- Not yet: the ghost.

## 2026-12-22: Step 3, hit maps and statistics

- **Hit map during a match:** the board shows every dart the player about to throw has thrown in the match, with their latest visit in yellow. Tap another player's score to see theirs. **Hits** in the bottom menu hides it. The magnifier leaves out older darts, so you still see where you aim.
- **Result screen**, right after a match and for past matches: a hit map per player or for everyone, and statistics side by side.
- **Player screen:** tap a name under Players for all their darts in one hit map, and their statistics for 501 or 301, single or double out. Rename and remove have moved to **Edit player** there.
- **Statistics** (`app/src/stats/`): matches and legs won, average, first nine, highest visit, 100+, 140+, 180, highest checkout and best leg. Only finished matches count. Every number is defined in the spec, section 6.
- Not yet: solo records and the ghost.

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
