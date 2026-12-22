// Shorthand for tests: 'T20 S5 MISS' is three darts.

import { throwDart, type Dart, type Field, type Match, type Visit } from './index.ts';

export const darts = (text: string): Dart[] =>
  text.split(' ').filter(Boolean).map((field) => ({ field: field as Field }));

/** Visits separated by '/'. */
export const visits = (text: string): Visit[] => text.split('/').map((v) => ({ darts: darts(v) }));

/** Throw darts one by one, as the app does. '/' is only there for reading. */
export const play = (match: Match, text: string): Match =>
  darts(text.replaceAll('/', ' ')).reduce((m, dart) => {
    const { match: next, removed } = throwDart(m, dart);
    if (removed.length > 0) throw new Error('Unexpected removed darts');
    return next;
  }, match);

/** The darts of the last leg, written the same way. */
export const written = (match: Match): string =>
  match.legs
    .at(-1)!
    .visits.map((v) => v.darts.map((d) => d.field).join(' ') + (v.skipped ? ' -' : ''))
    .join(' / ');
