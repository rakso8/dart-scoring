# Darts: spec

Source of truth for phase 1. Update it when a decision changes.

## 1. Build order

All five steps were built on 2026-12-22 and checked in a browser on the computer. Testing on the phone remains.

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
- A new match starts from the settings of the last one, except the ghost, which is always off at first.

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

- **During a match:** on the input board. Shows every dart the player about to throw has thrown in the match, earlier legs too. Older darts are small and white, their latest visit is big and yellow.
  - Tap another player's score to see theirs, with a frame around the score. The next dart or Undo goes back to the thrower.
  - **Hits** in the bottom menu hides and shows it. It is on each time the match is opened. Hidden, only the visit on screen is drawn.
  - The magnifier leaves out the older darts and the ghost's, so the wires stay visible. While a dart is being corrected, only its visit is drawn.
- **Afterwards:** on the result screen and for past matches, per player or everyone together ("All"). On the player's own screen: all their past matches together, whatever the kind of game.
- Abandoned matches are included. The match being played joins "all matches" when its result screen is closed or it is abandoned.
- Misses outside the double ring are drawn. Darts from the number keys are not, and the text under the map says how many there are.
- The squares get smaller above 250 and 600 darts, so a tight group doesn't hide the fields.

## 6. Statistics

Worked out in `src/stats/`. Shown in two places:

- **For one match**, side by side per player, on the result screen and for past matches.
- **Per player**, under Players, for one kind of game at a time: 501 or 301, single or double out. There is no "all" choice, because the numbers can't be compared between kinds. It opens on the kind played last.

Only finished matches count. Abandoned, unfinished and deleted ones never do. An abandoned match shows its hit map and legs won, but no other numbers. A dash means there is no data.

| Number | Meaning |
|---|---|
| Matches finished | Matches the numbers come from, solo included |
| Matches won, legs won | Against others only, as "3 of 5". Solo doesn't count here |
| Average | Points scored / darts counted × 3 (see "Counting darts"). Over several matches: all points / all darts, not the average of averages |
| First nine | The same, for the first three visits of each leg |
| Highest visit | Most points in one visit |
| 100+ | Visits of 100 to 139 |
| 140+ | Visits of 140 to 179 |
| 180 | Visits of 180 |
| Highest checkout | Most points left before a winning visit |
| Best leg | Fewest darts in a leg won, solo included |

- A bust visit scores 0 and counts as three darts, also in the first nine.
- Darts marked "not thrown" score 0 and count.
- A leg won within the first three visits counts only the darts thrown.
- Legs the player lost count in everything except highest checkout and best leg.

## 7. Solo and records

- Each player has their own records, from finished solo matches only, separately for every combination of 501/301 and single/double out. Worked out in `src/stats/records.ts`, never stored.
- **Main record:** fewest darts. The average is shown beside it, since in a finished leg it follows directly from the number of darts.
- Also: best first-nine average, highest checkout, most 180s in a match. A match without a 180 doesn't set that last one.
- **To confirm by the owner:** best first-nine average replaces the "highest average" first asked for. It was built that way overnight on 2026-12-22, as recommended. The average beside the main record covers the original wish.
- On a tie the older match keeps the record.
- **New match:** in solo, the record to beat for the chosen player and kind of game.
- **During play:** one line with the points ahead of or behind the record leg after the same number of counted darts (section 3).
  - The record leg is followed dart by dart. A bust shows on the dart that caused it, then the score stands still until its three darts are up. The player's own bust counts as three darts at once.
  - "Record out of reach" when even a perfect finish from the current score can't equal the record.
  - While an earlier visit lacks darts after a correction, the comparison is at that visit, like the score on screen.
- **Result screen:** which records were broken or equalled, compared with the records before that match. It follows corrections. Past matches don't show this.
- **Player's screen:** the records for the chosen kind of game. Tapping one opens its match, and going back returns to the same kind.
- **Ghost:** replays the fewest-darts leg next to yours. Worked out in `src/match/ghost.ts`, from the same count of darts as the comparison line, so the two always agree.
  - Off for every new match, "Play again" included. **Play against ghost** under New match turns it on, and **Ghost** in the bottom menu hides and shows it in any solo match. Without a record for that player and kind of game, both are unavailable.
  - After each of your darts comes its dart with the same number: on the board in light blue, and written under its score. Darts without a position are only written. They stay until your next dart. With the hits hidden, they leave the board when your visit does.
  - A dart it never threw, after a bust or marked "not thrown", is a dash. Your own bust counts as three darts, so the ghost then throws the rest of its visit at once.
  - If it finishes first, its score says "Finished" and the line "Ghost finished first". You play on.
  - It follows the record as it is now. If the record match is deleted during a match, the next best leg takes over, or the ghost goes when there is none.
  - It is only shown: its darts are never saved again, and never count in hit maps, statistics or records.

## 8. Data

- Every dart in every match: field, plus position in mm from the centre when there is one (x to the right, y downwards), rounded to 0.1 mm. The field is worked out from the rounded position.
- Scores and statistics are calculated, never stored.
- One active match. Closing the app loses nothing, except that a running pause is skipped. A won match stays active until its result screen is closed. Starting a new match abandons an unfinished one, after asking.
- A match you give up is saved as abandoned: its darts show in hit maps but never count in records or averages. One without any darts is not kept.
- Whether the ghost is shown is saved with the match (`ghost`, optional) and is in the backup. Matches and backups from before it still work.
- Finished matches can be deleted but not edited.
- **Backup:** export and import of everything to a file, as merge or replace all.
  - Merge keeps the newest version of each player and match, deletions included, and shows what will change first. If both sides have an unfinished match, the one in the file is saved as abandoned.
  - Replace all asks first. A file with any error is refused as a whole.
  - Reminder on the home screen when a played match is in no backup and the last backup is 14 days old or missing.
- Tables: `players`, `matches` (settings, legs and darts exactly as in `src/game/`) and `meta`. Deleted players and matches stay as hidden rows, so skip `deleted` when reading.

## 9. Design

Accepted 2026-12-22: direction C, Versus, in `design/mockups.html`: flat console colours, each score as an energy bar draining towards zero, block digits. The player throwing has the bigger number, which grows downwards: names and bars stay on one line, and nothing else moves when the turn changes. With 3 or 4 players, the thrower is on the left and the others are stacked in throwing order.

Built in step 2, in the same style: home, players, past matches and backup. In a match to more than one leg, the number of legs won stands beside each name.

Built in step 3: the result screen as in the mockup, with the legs won, 100+ and 140+ added to the table. The score beside the title has the winner first and is shown for two players (solo: the number of darts). With 3 or 4 players, the table shows the legs. Tapping a name under Players opens that player's hit map and statistics. Renaming and removing are under **Edit player** there.

Built in step 4: the comparison with the record has its own line at the bottom of the box, so it fits beside **Edit** and **Next** and nothing moves. New records are in a card above the hit map on the result screen.

Built in step 5: the ghost as in the mockup, with its darts of the visit written under its score. Alone, the player has the full width; with the ghost, the two stand side by side like two players.
