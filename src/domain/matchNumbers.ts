import type { ResolvedMatch } from './formats/types';
import type { BracketSection, MatchId, MatchPosition } from '@models/index';

/**
 * Numbers the matches of a tournament, the way bracket software does.
 *
 * A number is what makes a match referable. Without one a bracket can only say
 * that a quarterfinalist is "undetermined"; with one it can say the quarterfinal
 * is between the winners of match 47 and match 48, and anyone looking at the
 * draw can work out who might still meet whom.
 *
 * Derived rather than stored, like everything else here. The consequence is that
 * numbers move if the structure does — adding a participant turns a bye into a
 * real match and shifts everything after it — so they are a reading aid for the
 * draw as it stands, not a permanent name for a fixture.
 */

const SECTION_ORDER: Record<BracketSection, number> = {
  winner: 0,
  loser: 1,
  grand_final: 2,
  third_place: 3,
};

/**
 * The order matches are numbered and read in.
 *
 * Section first, so a double elimination bracket numbers its winner side
 * through before dropping to the losers — which is how it is drawn and how it
 * is talked about. Then round, so numbers rise as the tournament progresses,
 * and within a round the groups side by side, which is the order the schedule
 * lists them in.
 */
export function compareMatchPositions(a: MatchPosition, b: MatchPosition): number {
  const section = sectionRank(a) - sectionRank(b);
  if (section !== 0) return section;
  if (a.round !== b.round) return a.round - b.round;

  const group = (a.groupIndex ?? 0) - (b.groupIndex ?? 0);
  if (group !== 0) return group;

  return a.indexInRound - b.indexInRound;
}

/**
 * Assigns consecutive numbers across every stage of a tournament.
 *
 * Byes are skipped and left unnumbered. Nothing is played in them, and numbering
 * them would either put gaps in the sequence or hand a number to something that
 * cannot be watched, reported or referred back to.
 */
export function assignMatchNumbers(
  stages: readonly { readonly matches: readonly ResolvedMatch[] }[],
): ReadonlyMap<MatchId, number> {
  const numbers = new Map<MatchId, number>();
  let next = 1;

  for (const stage of stages) {
    const played = stage.matches
      .filter((match) => !match.isBye)
      .sort((a, b) => compareMatchPositions(a.position, b.position));

    for (const match of played) {
      numbers.set(match.id, next);
      next += 1;
    }
  }

  return numbers;
}

function sectionRank(position: MatchPosition): number {
  // A format without sections — a group or a league — keeps them all level.
  return position.bracket === undefined ? 0 : SECTION_ORDER[position.bracket];
}
