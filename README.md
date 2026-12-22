# Dart scoring

The goal is automatic dart scoring like in a pub: cameras that recognise the darts, and a fixed screen in the frame around the board.

**Phase 1 (now):** an app for the phone where you enter each dart by hand. It will be a web app you install on the home screen (a PWA), work offline, and keep all data on the device. So far only the game rules exist.

**Later:** cameras. No hardware has been chosen and nothing is built for it yet. The game rules already take one dart at a time and don't care where it came from.

## Where things are

- [app/](app/): the app
- [app/src/game/](app/src/game/): the game rules and their tests
- [app/SPEC.md](app/SPEC.md): what the app does and every rule we agreed on
- [app/design/mockups.html](app/design/mockups.html): the design, open it in a browser (direction C is the chosen one)
- [CHANGELOG.md](CHANGELOG.md): what has been done

## Run the tests

```powershell
cd app
npm install
npm test
```

There is nothing to open on the phone yet. That comes with step 2, the board.
