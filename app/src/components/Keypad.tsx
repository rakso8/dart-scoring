// The number keys: one dart at a time, without a position.

import { useState } from 'react';
import type { Field } from '../game/index.ts';

type Times = 'S' | 'D' | 'T';

export function Keypad({ onEnter }: { onEnter: ((field: Field) => void) | null }) {
  const [times, setTimes] = useState<Times>('S');

  const enter = (field: Field) => {
    setTimes('S'); // double and triple are for one dart
    onEnter?.(field);
  };
  const toggle = (value: Times, label: string) => (
    <button type="button" className="wide" aria-pressed={times === value} disabled={!onEnter} onClick={() => setTimes(times === value ? 'S' : value)}>
      {label}
    </button>
  );
  return (
    <div className="keypad">
      {Array.from({ length: 20 }, (_, i) => (
        <button key={i} type="button" disabled={!onEnter} onClick={() => enter(`${times}${i + 1}` as Field)}>{i + 1}</button>
      ))}
      {toggle('D', 'Double')}
      {toggle('T', 'Triple')}
      {/* Double 25 is the bull, and there is no triple 25. */}
      <button type="button" disabled={!onEnter || times === 'T'} onClick={() => enter(times === 'D' ? 'BULL' : '25')}>25</button>
      <button type="button" className="wide" disabled={!onEnter} onClick={() => enter('BULL')}>Bull</button>
      <button type="button" className="wider" disabled={!onEnter} onClick={() => enter('MISS')}>Miss</button>
    </div>
  );
}
