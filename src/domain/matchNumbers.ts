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

/**
 * Where a section sits among the others played in the same round.
 *
 * The third place match is decided before the trophy is handed over, and a
 * loser bracket round is fed by the winner bracket round of the same index, so
 * it follows it.
 */
const SECTION_ORDER: Record<BracketSection, number> = {
  third_place: 0,
  winner: 1,
  loser: 2,
  // Never compared by this; the grand final is held back to the end entirely.
  grand_final: 3,
};

/**
 * The order matches are numbered, read and played in.
 *
 * Round first, so the numbers rise with the tournament: a double elimination
 * drops to the loser bracket round that the winner bracket round just fed,
 * rather than numbering one whole side before starting the other. Groups within
 * a round run side by side, which is the order the schedule lists them in.
 *
 * Two exceptions, both so that the tournament ends on its final. The third
 * place match shares a round with the final and is placed ahead of it. The
 * grand final of a double elimination is held back past everything, because it
 * carries round 0 — and, where a bracket reset is possible, round 1 after it.
 */
export function compareMatchPositions(a: MatchPosition, b: MatchPosition): number {
  const closing = Number(isGrandFinal(a)) - Number(isGrandFinal(b));
  if (closing !== 0) return closing;

  if (a.round !== b.round) return a.round - b.round;

  const section = sectionRank(a) - sectionRank(b);
  if (section !== 0) return section;

  const group = (a.groupIndex ?? 0) - (b.groupIndex ?? 0);
  if (group !== 0) return group;

  return a.indexInRound - b.indexInRound;
}

const isGrandFinal = (position: MatchPosition): boolean => position.bracket === 'grand_final';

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
  // A format without sections — a group or a league — has only ordinary matches.
  return position.bracket === undefined ? SECTION_ORDER.winner : SECTION_ORDER[position.bracket];
}
