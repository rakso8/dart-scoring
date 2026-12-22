# Dart scoring

The goal is automatic dart scoring like in a pub: cameras that recognise the darts, and a fixed screen in the frame around the board.

**Phase 1 (now):** an app for the phone where you enter each dart by hand. It is a web app you install on the home screen (a PWA). It works offline and keeps all data on the device. You can play and save matches, see where the darts landed (hit maps), follow each player's statistics, and play alone against your own records, with or without a ghost that replays your best leg.

**Later:** cameras. No hardware has been chosen and nothing is built for it yet. The game rules already take one dart at a time and don't care where it came from.

## Where things are

- [app/](app/): the app
- [app/src/game/](app/src/game/): the game rules and their tests
- [app/src/board/](app/src/board/): from a position on the board to a score
- [app/src/match/](app/src/match/): what the match screen does, without the drawing, and the ghost
- [app/src/stats/](app/src/stats/): statistics, solo records and which darts a hit map shows
- [app/src/db/](app/src/db/): saving and backup
- [app/src/screens/](app/src/screens/) and [app/src/components/](app/src/components/): what you see
- [app/SPEC.md](app/SPEC.md): what the app does and every rule we agreed on
- [app/design/mockups.html](app/design/mockups.html): the design, open it in a browser (direction C is the chosen one)
- [CHANGELOG.md](CHANGELOG.md): what has been done

## Run it on the computer

Needs [Node.js](https://nodejs.org) 24.

```powershell
cd app
npm install
npm run dev
```

Open http://localhost:5173/dart-scoring/. Matches saved there stay in that browser and are not on the phone.

`npm test` runs the tests, and `npm run build` makes the finished app in `app/dist/`.

## Put it on the phone

The phone installs it from GitHub Pages, which is not switched on yet. When it is (on GitHub: Settings, Pages, Source: GitHub Actions), every push to `main` tests and publishes the app through [deploy.yml](.github/workflows/deploy.yml). Then open `https://<your GitHub name>.github.io/dart-scoring/` on the phone. On an iPhone the page shows how to install it. On Android, choose Install app in the browser menu.
