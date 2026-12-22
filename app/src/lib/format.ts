import { playMatch, type Field, type OutRule, type StartScore } from '../game/index.ts';
import type { SavedMatch } from '../db/db.ts';

export function fieldLabel(field: Field): string {
  return field === 'BULL' ? 'Bull' : field === 'MISS' ? 'Miss' : field;
}

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const gameLabel = ({ start, out }: { start: StartScore; out: OutRule }) => `${start}, ${out} out`;

export const dateLabel = (time: string) =>
  new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export const clockLabel = (time: string) =>
  new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** "Alex wins", "Finished" for a solo match, or "Abandoned". */
export function resultLabel({ match }: SavedMatch, name: (id: string) => string): string {
  const { winner } = playMatch(match);
  if (winner === null) return 'Abandoned';
  return match.settings.players.length === 1 ? 'Finished' : `${name(match.settings.players[winner]!)} wins`;
}
