// A player's statistics, worked out from the darts every time they are shown.
// What each number means is written down in SPEC.md, section 6.

import type { SavedMatch } from '../db/db.ts';
import { playMatch, type Match, type OutRule, type StartScore } from '../game/index.ts';

export interface Stats {
  /** Finished matches the numbers come from, solo included. */
  matches: number;
  /** Matches and legs against others. Solo has nobody to win from. */
  matchesPlayed: number;
  matchesWon: number;
  legsPlayed: number;
  legsWon: number;
  /** Points per three darts. Null without darts, like everything below that can lack data. */
  average: number | null;
  firstNine: number | null;
  highestVisit: number | null;
  /** Visits of 100 to 139, 140 to 179, and 180. */
  tons: number;
  ton40s: number;
  ton80s: number;
  highestCheckout: number | null;
  /** Fewest darts in a leg won. */
  bestLeg: number | null;
}

export interface GameFilter {
  start: StartScore;
  out: OutRule;
}

const FIRST_NINE_VISITS = 3;

const highest = (values: number[]) => (values.length > 0 ? Math.max(...values) : null);
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** One player's seat in each match. */
function collect(seats: { match: Match; player: number }[]): Stats {
  const played = seats.map(({ match, player }) => ({ player, solo: match.settings.players.length === 1, ...playMatch(match) }));
  const versus = played.filter((m) => !m.solo);
  // For each leg, this player's own visits.
  const legs = played.flatMap(({ player, legs }) =>
    legs.map((leg) =>
      leg.visits
        .filter((visit) => visit.player === player)
        // `after` equals `before` in a bust, so that visit scores 0.
        .map((visit) => ({ ...visit, score: visit.before - visit.after })),
    ),
  );
  const visits = legs.flat();
  const average = (list: typeof visits) => {
    const darts = sum(list.map((v) => v.countedDarts));
    return darts > 0 ? (sum(list.map((v) => v.score)) / darts) * 3 : null;
  };
  const between = (low: number, high: number) => visits.filter((v) => v.score >= low && v.score <= high).length;
  const won = legs.filter((leg) => leg.at(-1)?.outcome === 'won');

  return {
    matches: played.length,
    matchesPlayed: versus.length,
    matchesWon: versus.filter((m) => m.winner === m.player).length,
    legsPlayed: sum(versus.map((m) => m.legs.length)),
    legsWon: sum(versus.map((m) => m.legsWon[m.player]!)),
    average: average(visits),
    firstNine: average(legs.flatMap((leg) => leg.slice(0, FIRST_NINE_VISITS))),
    highestVisit: highest(visits.map((v) => v.score)),
    tons: between(100, 139),
    ton40s: between(140, 179),
    ton80s: between(180, 180),
    highestCheckout: highest(won.map((leg) => leg.at(-1)!.before)),
    bestLeg: won.length > 0 ? Math.min(...won.map((leg) => sum(leg.map((v) => v.countedDarts)))) : null,
  };
}

/** One match that has been won, for the player in that place in the throwing order. */
export const matchStats = (match: Match, player: number): Stats => collect([{ match, player }]);

/** Every finished match of one kind. Abandoned, unfinished and deleted ones never count. */
export function playerStats(matches: SavedMatch[], playerId: string, { start, out }: GameFilter): Stats {
  return collect(
    matches
      .filter((m) => m.status === 'finished' && !m.deleted && m.match.settings.start === start && m.match.settings.out === out)
      .map(({ match }) => ({ match, player: match.settings.players.indexOf(playerId) }))
      .filter(({ player }) => player >= 0),
  );
}
