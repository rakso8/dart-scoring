import { useEffect, useLayoutEffect } from 'react';
import { DialogHost } from './components/Dialog.tsx';
import { Guard } from './components/ui.tsx';
import { keepStorage } from './db/repo.ts';
import { paths, usePath } from './lib/router.ts';
import { BackupScreen } from './screens/BackupScreen.tsx';
import { HomeScreen } from './screens/HomeScreen.tsx';
import { MatchesScreen } from './screens/MatchesScreen.tsx';
import { MatchScreen } from './screens/MatchScreen.tsx';
import { PlayerScreen } from './screens/PlayerScreen.tsx';
import { PlayersScreen } from './screens/PlayersScreen.tsx';
import { PastMatchScreen, ResultScreen } from './screens/ResultScreen.tsx';
import { SetupScreen } from './screens/SetupScreen.tsx';

function screenFor(path: string) {
  switch (path) {
    case paths.setup: return <SetupScreen />;
    case paths.match: return <MatchScreen />;
    case paths.result: return <ResultScreen />;
    case paths.matches: return <MatchesScreen />;
    case paths.players: return <PlayersScreen />;
    case paths.backup: return <BackupScreen />;
  }
  const [, list, id, ...rest] = path.split('/');
  if (list === 'matches' && id) return <PastMatchScreen id={id} from={rest[0]} />;
  if (list === 'players' && id) {
    const [start, out] = rest;
    const known = (start === '501' || start === '301') && (out === 'single' || out === 'double');
    return <PlayerScreen id={id} kind={known ? { start: start === '501' ? 501 : 301, out } : undefined} />;
  }
  return <HomeScreen />;
}

function Screens() {
  const path = usePath();
  useEffect(() => {
    void keepStorage();
  }, []);
  useLayoutEffect(() => {
    void window.scrollTo(0, 0);
  }, [path]);
  return (
    <Guard key={path}>
      {screenFor(path)}
      <DialogHost />
      <div className="upright">Turn the phone upright</div>
    </Guard>
  );
}

export default function App() {
  return <Guard><Screens /></Guard>;
}
