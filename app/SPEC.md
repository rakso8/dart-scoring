# Darts: spec

Source of truth for phase 1. Update it when a decision changes.

## 1. Build order

Each step is tested on the phone before the next one starts.

1. Rules
2. Board and input (first version on the phone). Also saving every match and dart on the device, resuming an unfinished match, and backup (section 8)
3. Hit map. Also the player statistics (section 6)
4. Records
5. Ghost opponent

Not now: spread and mean-deviation measures, Cricket and other games, anything for cameras.

## 2. Setup

- Same stack as `golf_app`: React, TypeScript, Vite, Dexie (IndexedDB), vite-plugin-pwa, Vitest.
- Installed on the phone from GitHub Pages. On an iPhone, a normal browser tab shows an "install first" screen and saves nothing (`?show=install` shows it anywhere). The deploy file in `.github/workflows/` is the only file outside `README.md`, `CHANGELOG.md` and `app/`.
- English interface. Home-screen name: "Darts". Dark only, made for a phone held upright. Works on a PC without a special layout.
- The screen stays awake during a match only.
- New versions install themselves. After opening the app you start on the home screen, with **Continue match** at the top.
- **Players:** names are up to 12 characters and used once. Removing a player keeps their matches. Adding the same name again brings the same player back.
- A new match starts from the settings of the last one.

## 3. Game rules

- 501 or 301, straight in, 1 to 4 saved players on one phone.
- **Single out** or **double out**, chosen before each match.
- **Match:** first to X legs, 1 to 10, default 1. No sets. Solo is always one leg.
- **Order:** set before the match. The starter moves one step every leg. A rematch also moves the starter one step.
- A leg ends the moment someone checks out.
- The inner bull is 50 and counts as double 25. The outer bull is 25.

### Bust

The visit ends at once and the score goes back to what it was before the visit.

| | Single out | Double out |
|---|---|---|
| Below 0 | bust | bust |
| Exactly 1 left | play on | bust |
| 0 on a double or the bull | win | win |
| 0 on any other field | win | bust |

### Counting darts

A finished or bust visit counts as three darts. The winning visit counts only the darts thrown. A visit in progress counts the darts thrown so far. This is the usual convention for averages. Only real darts are saved.

### Undo and correction

- Undo works back into the leg before. It removes the latest dart entered. If that dart filled a short earlier visit, it is the one that goes, and any darts it removed come back.
- Any dart in the current leg can be corrected. A finished leg can be corrected until the first dart of the next one, and the last leg until the result screen is closed.
- **Edit** lists every dart of the leg. Tap one there, or in the visit on screen, and enter the right one on the board or with the number keys.
- Darts stay with the player and visit they were thrown in. Everything after is recalculated.
- If a visit now ends earlier (bust or win), the darts after that point are removed. The app says which ones and asks first.
- If an earlier visit is now short, the next dart entered fills it. It can also be marked "not thrown": the missing darts score 0, and the visit counts as three darts. The app asks right after the correction.

### Checkout suggestions

One route, updated after every dart, shown only when the leg can be finished with the darts left in the visit.
- Double out: the usual chart.
- Single out: fewest darts, then the easiest fields (singles, then 25, then doubles and trebles, then the bull).

## 4. Input

- **Board:** press, drag, release. A magnifier shows above the finger. The dart lands exactly under the finger. Drag off the board (the round edge, 226.5 mm) to cancel.
- Outside the double ring counts as a miss and keeps its position.
- **Numbers** in the bottom menu swaps the board for number keys, at any time, one dart at a time: 1 to 20, 25, Bull and Miss. Double or Triple is tapped before the number and applies to one dart. Double 25 is the bull, and there is no triple 25. The button then says **Board** and swaps back. Those darts have no position and are not drawn. A bounce-out is "Miss" here.
- **End of a visit:** two-second pause with a visible countdown, then the next player. "Next" skips it. Undo or correct stops it. After a correction it starts again if the visit is still over. Board and number taps are ignored during the pause. A won leg waits for "Next leg".

### Board measurements

Millimetres from the centre, to the outer edge of each ring. 20 is at the top.

| Bull | Outer bull | Treble | Double | Whole board |
|---|---|---|---|---|
| 6.35 | 15.9 | 99 to 107 | 162 to 170 | 226.5 |

Source: WDF rules, 1995 edition, clause 4.01. A ring includes its outer edge.

## 5. Hit map

- **During a match:** on the input board, can be hidden. Shows the player about to throw, with their own latest visit marked. Tap another player to see theirs.
- **Afterwards:** per player, for one match or all matches.

## 6. Statistics

Per player, filtered by 501/301 and single/double out: matches and legs won, average, first-nine average, highest visit, number of 100+, 140+ and 180, highest checkout, best leg.

## 7. Solo and records

- Each player has their own records, from finished solo matches only, separately for every combination of 501/301 and single/double out.
- **Main record:** fewest darts. The average is shown beside it, since in a finished leg it follows directly from the number of darts.
- Also: best first-nine average (replaces highest average; **not yet confirmed by the owner, ask before step 4**), highest checkout, most 180s in a match.
- A tie is shown as "equalled" and the older record stays.
- **During play:** points ahead of or behind the record leg after the same number of darts. Changes to "record out of reach" when it can no longer be equalled.
- **Ghost** (off by default, unavailable without a record): replays the fewest-darts leg. Its dart appears right after each of yours. Darts without a position show as text only. If the ghost finishes first, you play on.

## 8. Data

- Every dart in every match: field, plus position in mm from the centre when there is one (x to the right, y downwards), rounded to 0.1 mm. The field is worked out from the rounded position.
- Scores and statistics are calculated, never stored.
- One active match. Closing the app loses nothing, except that a running pause is skipped. A won match stays active until its result screen is closed. Starting a new match abandons an unfinished one, after asking.
- A match you give up is saved as abandoned: its darts show in hit maps but never count in records or averages. One without any darts is not kept.
- Finished matches can be deleted but not edited.
- **Backup:** export and import of everything to a file, as merge or replace all.
  - Merge keeps the newest version of each player and match, deletions included, and shows what will change first. If both sides have an unfinished match, the one in the file is saved as abandoned.
  - Replace all asks first. A file with any error is refused as a whole.
  - Reminder on the home screen when a played match is in no backup and the last backup is 14 days old or missing.
- Tables: `players`, `matches` (settings, legs and darts exactly as in `src/game/`) and `meta`. Deleted players and matches stay as hidden rows, so skip `deleted` when reading.

## 9. Design

Accepted 2026-12-22: direction C, Versus, in `design/mockups.html`: flat console colours, each score as an energy bar draining towards zero, block digits. The player throwing has the bigger number, which grows downwards: names and bars stay on one line, and nothing else moves when the turn changes. With 3 or 4 players, the thrower is on the left and the others are stacked in throwing order.

Built in step 2, in the same style: home, players, past matches and backup. In a match to more than one leg, the number of legs won stands beside each name. The result screen shows only the winner and legs (solo: the number of darts) until step 3.
