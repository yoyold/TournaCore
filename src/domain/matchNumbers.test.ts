import { describe, expect, it } from 'vitest';

import { asId, type MatchId, type MatchPosition } from '@models/index';

import { assignMatchNumbers, compareMatchPositions } from './matchNumbers';

import type { ResolvedMatch } from './formats/types';

function match(id: string, position: MatchPosition, isBye = false): ResolvedMatch {
  return {
    id: asId<MatchId>(id),
    position,
    format: { kind: 'bo', games: 3 },
    slotA: { kind: 'tbd', source: { kind: 'tbd' } },
    slotB: { kind: 'tbd', source: { kind: 'tbd' } },
    status: isBye ? 'walkover' : 'pending',
    isBye,
  };
}

const numbersOf = (stages: { matches: ResolvedMatch[] }[]): [string, number][] =>
  [...assignMatchNumbers(stages).entries()].sort(([, a], [, b]) => a - b);

describe('compareMatchPositions', () => {
  it('runs through a round before moving on to the next', () => {
    expect(
      compareMatchPositions({ round: 0, indexInRound: 3 }, { round: 1, indexInRound: 0 }),
    ).toBeLessThan(0);
  });

  it('orders a round by its own index', () => {
    expect(
      compareMatchPositions({ round: 0, indexInRound: 1 }, { round: 0, indexInRound: 2 }),
    ).toBeLessThan(0);
  });

  /** A loser bracket round is fed by the winner bracket round it follows. */
  it('drops to the loser bracket within the same round', () => {
    const wb: MatchPosition = { bracket: 'winner', round: 1, indexInRound: 0 };
    const lb: MatchPosition = { bracket: 'loser', round: 1, indexInRound: 0 };
    const laterWb: MatchPosition = { bracket: 'winner', round: 2, indexInRound: 0 };

    expect(compareMatchPositions(wb, lb)).toBeLessThan(0);
    expect(compareMatchPositions(lb, laterWb)).toBeLessThan(0);
  });

  /** The tournament ends on its final, whatever round the structure gives it. */
  it('holds the grand final back past everything', () => {
    const gf: MatchPosition = { bracket: 'grand_final', round: 0, indexInRound: 0 };
    const reset: MatchPosition = { bracket: 'grand_final', round: 1, indexInRound: 0 };
    const lastLoserRound: MatchPosition = { bracket: 'loser', round: 9, indexInRound: 0 };

    expect(compareMatchPositions(lastLoserRound, gf)).toBeLessThan(0);
    expect(compareMatchPositions(gf, reset)).toBeLessThan(0);
  });

  /** It shares a round with the final, and is played before it. */
  it('puts the third place match ahead of the final', () => {
    const thirdPlace: MatchPosition = { bracket: 'third_place', round: 2, indexInRound: 0 };
    const final: MatchPosition = { bracket: 'winner', round: 2, indexInRound: 0 };
    const semifinal: MatchPosition = { bracket: 'winner', round: 1, indexInRound: 0 };

    expect(compareMatchPositions(thirdPlace, final)).toBeLessThan(0);
    expect(compareMatchPositions(semifinal, thirdPlace)).toBeLessThan(0);
  });

  /** Groups run side by side, which is how the schedule lists them. */
  it('takes the groups of a round in order', () => {
    expect(
      compareMatchPositions(
        { round: 1, indexInRound: 5, groupIndex: 0 },
        { round: 1, indexInRound: 0, groupIndex: 1 },
      ),
    ).toBeLessThan(0);
  });
});

describe('assignMatchNumbers', () => {
  it('numbers a bracket from one, round by round', () => {
    const numbers = numbersOf([
      {
        matches: [
          match('wb/r1/m0', { bracket: 'winner', round: 1, indexInRound: 0 }),
          match('wb/r0/m1', { bracket: 'winner', round: 0, indexInRound: 1 }),
          match('wb/r0/m0', { bracket: 'winner', round: 0, indexInRound: 0 }),
        ],
      },
    ]);

    expect(numbers).toEqual([
      ['wb/r0/m0', 1],
      ['wb/r0/m1', 2],
      ['wb/r1/m0', 3],
    ]);
  });

  /**
   * A bye is not a match. Numbering one would either leave a gap in the
   * sequence or give a number to something nobody can watch or report on.
   */
  it('passes over byes without spending a number on them', () => {
    const numbers = numbersOf([
      {
        matches: [
          match('r0/m0', { bracket: 'winner', round: 0, indexInRound: 0 }, true),
          match('r0/m1', { bracket: 'winner', round: 0, indexInRound: 1 }),
          match('r0/m2', { bracket: 'winner', round: 0, indexInRound: 2 }),
        ],
      },
    ]);

    expect(numbers).toEqual([
      ['r0/m1', 1],
      ['r0/m2', 2],
    ]);
  });

  /** One sequence for the whole tournament, so a number names one fixture. */
  it('carries on counting into the next stage', () => {
    const numbers = numbersOf([
      {
        matches: [
          match('groups/r0/g0', { round: 0, indexInRound: 0, groupIndex: 0 }),
          match('groups/r0/g1', { round: 0, indexInRound: 0, groupIndex: 1 }),
        ],
      },
      { matches: [match('playoffs/r0/m0', { bracket: 'winner', round: 0, indexInRound: 0 })] },
    ]);

    expect(numbers).toEqual([
      ['groups/r0/g0', 1],
      ['groups/r0/g1', 2],
      ['playoffs/r0/m0', 3],
    ]);
  });

  /** The whole point of the order: the sheet reads top to bottom as it is played. */
  it('numbers a double elimination in the order it is played', () => {
    const numbers = numbersOf([
      {
        matches: [
          match('gf', { bracket: 'grand_final', round: 0, indexInRound: 0 }),
          match('lb/r0/m0', { bracket: 'loser', round: 0, indexInRound: 0 }),
          match('wb/r1/m0', { bracket: 'winner', round: 1, indexInRound: 0 }),
          match('wb/r0/m0', { bracket: 'winner', round: 0, indexInRound: 0 }),
          match('wb/r0/m1', { bracket: 'winner', round: 0, indexInRound: 1 }),
          match('lb/r1/m0', { bracket: 'loser', round: 1, indexInRound: 0 }),
        ],
      },
    ]);

    expect(numbers.map(([id]) => id)).toEqual([
      'wb/r0/m0',
      'wb/r0/m1',
      'lb/r0/m0',
      'wb/r1/m0',
      'lb/r1/m0',
      'gf',
    ]);
  });

  it('has nothing to number in an empty tournament', () => {
    expect(assignMatchNumbers([]).size).toBe(0);
    expect(assignMatchNumbers([{ matches: [] }]).size).toBe(0);
  });
});
