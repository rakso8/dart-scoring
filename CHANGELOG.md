# Changelog

## 2026-12-22: Step 1, the game rules

- **Rules** (`app/src/game/`): 501 and 301, single or double out, 1 to 4 players, first to X legs, busts, undo, correcting an earlier dart, and checkout suggestions. Separate from the interface.
- **Tests:** every rule has tests. Checkout suggestions are compared with every possible finish, for every score and 1 to 3 darts left. A test also plays random matches with corrections and undos.
- **Spec:** `app/SPEC.md` holds everything agreed so far.
- **Design:** three mockups in `app/design/mockups.html`. Chosen: C, Versus, with a bigger number for the player throwing.
