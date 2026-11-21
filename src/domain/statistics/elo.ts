import { deriveTournamentState } from '../derive';

import type { ResolvedSlot } from '../formats/types';
import type { Match, MatchId, ParticipantId, Stage, TeamId, Tournament } from '@models/index';

/** Rating every team starts from. */
export const ELO_START = 1000;

/**
 * How far a single match can move a rating.
 *
 * 32 is the long-standing default and suits the scale of a tournament circuit:
 * a run of results moves a team noticeably within a season, while one upset does
 * not rewrite the table.
 */
export const ELO_K = 32;

/**
 * Below this many matches a rating says more about the schedule than the team,
 * so it is flagged rather than hidden — hiding it would make teams vanish from
 * their own leaderboard.
 */
export const PROVISIONAL_BELOW = 5;

export interface EloRating {
  teamId: TeamId;
  /** Full precision; round only for display. */
  rating: number;
  peak: number;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  /** Points gained or lost in this team's most recent rated match. */
  lastChange: number;
  /** True while the rating rests on too few matches to mean much. */
  provisional: boolean;
}

/** One step of a team's rating, as it stood after a single match. */
export interface EloPoint {
  matchId: MatchId;
  /** When the match was decided. */
  at: string;
  /** The team's rating after this match. */
  rating: number;
  /** What this match added or took away. */
  change: number;
  opponentId: TeamId;
  result: EloResult;
}

/** How a rated match went for the team the point belongs to. */
export type EloResult = 'win' | 'loss' | 'draw';

export interface EloInput {
  tournaments: readonly Tournament[];
  stages: readonly Stage[];
  matches: readonly Match[];
}

interface RatedMatch {
  id: MatchId;
  teamA: TeamId;
  teamB: TeamId;
  /** What side A scored: 1 for a win, 0.5 for a draw, 0 for a loss. */
  scoreA: number;
  playedAt: string;
}

/**
 * Computes Elo ratings from every played match.
 *
 * Unlike win rate, Elo depends on the order results arrive in: beating a strong
 * team early is worth less than beating them once they have climbed. Matches are
 * therefore sorted by the time they were decided, with the match identifier as a
 * tie-breaker so the order is total. Without that second key, two matches decided
 * in the same millisecond could be processed either way round and the table would
 * shift on reload — the exact non-determinism the rest of the derivation avoids.
 *
 * Walkovers and forfeits are excluded. Elo measures playing strength, and not
 * turning up is not a performance; counting it would let a team climb without
 * playing.
 *
 * A draw scores half a point for each side. That is the original formulation
 * rather than an extension of it: the stronger team gives up rating for failing
 * to win and the weaker one gains it. Passing over drawn matches instead, as
 * this used to, left a team that only ever drew with no rating at all.
 *
 * Byes never appear here at all, since they produce no match.
 */
export function computeEloRatings(input: EloInput): Map<TeamId, EloRating> {
  return walk(input).ratings;
}

/**
 * How one team's rating moved, match by match.
 *
 * Derived by replaying the whole circuit rather than by storing a trajectory: a
 * rating is a function of every result that came before it, so a corrected score
 * from three years ago changes the shape of the line from that point on. A
 * stored history would have to be invalidated on every edit, and would be wrong
 * in the meantime.
 *
 * The line starts wherever the team's first match left it. Where it started
 * before that is `ELO_START` for everyone, which is the reader's reference
 * rather than a data point.
 */
export function eloHistory(input: EloInput, teamId: TeamId): EloPoint[] {
  return walk(input, teamId).history;
}

function walk(
  input: EloInput,
  track?: TeamId,
): { ratings: Map<TeamId, EloRating>; history: EloPoint[] } {
  const ratings = new Map<TeamId, EloRating>();
  const history: EloPoint[] = [];
  const rated = collectRatedMatches(input);

  const ensure = (teamId: TeamId): EloRating => {
    let entry = ratings.get(teamId);
    if (!entry) {
      entry = {
        teamId,
        rating: ELO_START,
        peak: ELO_START,
        matches: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        lastChange: 0,
        provisional: true,
      };
      ratings.set(teamId, entry);
    }
    return entry;
  };

  for (const match of rated) {
    const a = ensure(match.teamA);
    const b = ensure(match.teamB);

    /*
     * Both expectations are computed from the ratings as they stand before this
     * match. Updating one side first and then deriving the other's expectation
     * from the new value would make the exchange asymmetric, and the pair would
     * no longer sum to zero.
     */
    const beforeA = a.rating;
    const beforeB = b.rating;

    const change = ELO_K * (match.scoreA - expectedScore(beforeA, beforeB));

    a.rating = beforeA + change;
    b.rating = beforeB - change;

    a.lastChange = change;
    b.lastChange = -change;

    a.matches += 1;
    b.matches += 1;
    tally(a, resultOf(match.scoreA));
    tally(b, resultOf(1 - match.scoreA));

    a.peak = Math.max(a.peak, a.rating);
    b.peak = Math.max(b.peak, b.rating);

    if (track !== undefined && (match.teamA === track || match.teamB === track)) {
      const isA = match.teamA === track;
      history.push({
        matchId: match.id,
        at: match.playedAt,
        rating: isA ? a.rating : b.rating,
        change: isA ? change : -change,
        opponentId: isA ? match.teamB : match.teamA,
        result: resultOf(isA ? match.scoreA : 1 - match.scoreA),
      });
    }
  }

  for (const entry of ratings.values()) {
    entry.provisional = entry.matches < PROVISIONAL_BELOW;
  }

  return { ratings, history };
}

const resultOf = (score: number): EloResult =>
  score === 1 ? 'win' : score === 0 ? 'loss' : 'draw';

function tally(entry: EloRating, result: EloResult): void {
  if (result === 'win') entry.wins += 1;
  else if (result === 'loss') entry.losses += 1;
  else entry.draws += 1;
}

/**
 * Ratings sorted for display: strongest first, then by matches played so a
 * settled rating outranks a provisional one on the same points, then by team id
 * so the order never depends on iteration order.
 */
export function eloLeaderboard(input: EloInput): EloRating[] {
  return [...computeEloRatings(input).values()].sort(
    (a, b) => b.rating - a.rating || b.matches - a.matches || a.teamId.localeCompare(b.teamId),
  );
}

/** Probability that a player of `rating` beats one of `opponentRating`. */
export function expectedScore(rating: number, opponentRating: number): number {
  return 1 / (1 + 10 ** ((opponentRating - rating) / 400));
}

/**
 * Extracts the matches that count towards a rating, in a stable chronological
 * order.
 */
function collectRatedMatches(input: EloInput): RatedMatch[] {
  const { tournaments, stages, matches } = input;
  const stored = new Map(matches.map((match) => [match.id, match]));
  const rated: RatedMatch[] = [];

  for (const tournament of tournaments) {
    const teamOf = new Map(
      tournament.participants.map((participant) => [participant.id, participant.teamId]),
    );
    const state = deriveTournamentState({ tournament, stages, matches });

    for (const stage of state.stages) {
      for (const resolved of stage.resolved.matches) {
        if (resolved.isBye || resolved.outcome === undefined) continue;
        // Only results that were actually played on the server count.
        if (resolved.outcome.reason !== 'played' && resolved.outcome.reason !== 'manual') continue;

        /*
         * Read off the two sides rather than the winner: a drawn match has no
         * winner and is still a match that was played.
         */
        const participantA = occupant(resolved.slotA);
        const participantB = occupant(resolved.slotB);
        if (participantA === undefined || participantB === undefined) continue;

        const teamA = teamOf.get(participantA);
        const teamB = teamOf.get(participantB);
        if (teamA === undefined || teamB === undefined) continue;
        // A team cannot rate against itself; guards against corrupt input.
        if (teamA === teamB) continue;

        const winner = resolved.outcome.winner;

        rated.push({
          id: resolved.id,
          teamA,
          teamB,
          scoreA: winner === 'draw' ? 0.5 : winner === 'A' ? 1 : 0,
          playedAt: resolved.outcome.decidedAt || (stored.get(resolved.id)?.updatedAt ?? ''),
        });
      }
    }
  }

  // Chronological, with the identifier as a total tie-breaker.
  return rated.sort((a, b) => a.playedAt.localeCompare(b.playedAt) || a.id.localeCompare(b.id));
}

/** The participant on a resolved side, or undefined for a bye or an open slot. */
const occupant = (slot: ResolvedSlot): ParticipantId | undefined =>
  slot.kind === 'participant' ? slot.participantId : undefined;
