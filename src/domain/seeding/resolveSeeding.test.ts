import { describe, expect, it } from 'vitest';

import {
  asId,
  type Participant,
  type ParticipantId,
  type SeedingRule,
  type StageId,
} from '@models/index';

import {
  describeSeeding,
  entriesPending,
  resolveSeeding,
  type SeedingSourceStage,
} from './resolveSeeding';

import type { ResolvedMatch, ResolvedStructure, Standing } from '../formats/types';

const STAGE = asId<StageId>('stage-source');

const pid = (n: number | string): ParticipantId => asId<ParticipantId>(`p${String(n)}`);

function participants(count: number): Participant[] {
  return Array.from({ length: count }, (_, i) => ({
    id: pid(i + 1),
    teamId: asId<Participant['teamId']>(`t${String(i + 1)}`),
    seed: i + 1,
    status: 'active' as const,
  }));
}

function rule(source: SeedingRule['source'], to: number, order: SeedingRule['order']): SeedingRule {
  return {
    id: asId<SeedingRule['id']>('rule-1'),
    source,
    targetSlots: { from: 1, to },
    order,
  };
}

function standings(ids: readonly ParticipantId[]): Standing[] {
  return ids.map((participantId, i) => ({
    participantId,
    rank: i + 1,
    wins: 0,
    losses: 0,
    draws: 0,
    mapsWon: 0,
    mapsLost: 0,
  }));
}

function sourceStage(overrides: Partial<SeedingSourceStage> = {}): SeedingSourceStage {
  const empty: ResolvedStructure = {
    stageId: STAGE,
    matches: [],
    byId: new Map(),
    isComplete: true,
  };
  return {
    stageId: STAGE,
    standings: [],
    resolved: empty,
    isComplete: true,
    ...overrides,
  };
}

const run = (
  rules: SeedingRule[],
  people: Participant[] = participants(8),
  previous: Map<StageId, SeedingSourceStage> = new Map(),
) => resolveSeeding({ rules, participants: people, previousStages: previous, drawSeed: 'seed' });

describe('resolveSeeding from the participant list', () => {
  it('fills slots in seed order', () => {
    const slots = run([rule({ kind: 'participants' }, 4, 'as_ranked')], participants(4));

    expect([...slots.entries()]).toEqual([
      [1, 'p1'],
      [2, 'p2'],
      [3, 'p3'],
      [4, 'p4'],
    ]);
  });

  it('skips withdrawn and disqualified entries', () => {
    const people = participants(4);
    people[1] = { ...people[1]!, status: 'withdrawn' };
    people[2] = { ...people[2]!, status: 'disqualified' };

    const slots = run([rule({ kind: 'participants' }, 4, 'as_ranked')], people);

    expect([...slots.values()]).toEqual(['p1', 'p4']);
  });

  it('honours a seed range', () => {
    const slots = run(
      [rule({ kind: 'participants', seedRange: { from: 3, to: 5 } }, 3, 'as_ranked')],
      participants(8),
    );

    expect([...slots.values()]).toEqual(['p3', 'p4', 'p5']);
  });

  it('leaves surplus slots empty rather than repeating entries', () => {
    // Eight slots, four participants: the rest become byes downstream.
    const slots = run([rule({ kind: 'participants' }, 8, 'as_ranked')], participants(4));

    expect(slots.size).toBe(4);
    expect(slots.get(5)).toBeUndefined();
  });

  it('respects the target slot offset', () => {
    const shifted: SeedingRule = {
      ...rule({ kind: 'participants' }, 4, 'as_ranked'),
      targetSlots: { from: 5, to: 8 },
    };

    const slots = run([shifted], participants(4));
    expect([...slots.keys()]).toEqual([5, 6, 7, 8]);
  });

  it('sorts an unsorted participant list by seed', () => {
    const shuffled = [...participants(4)].reverse();
    const slots = run([rule({ kind: 'participants' }, 4, 'as_ranked')], shuffled);

    expect([...slots.values()]).toEqual(['p1', 'p2', 'p3', 'p4']);
  });
});

describe('resolveSeeding from a previous stage', () => {
  it('takes the configured placements', () => {
    const previous = new Map([
      [STAGE, sourceStage({ standings: standings([pid(3), pid(1), pid(4), pid(2)]) })],
    ]);

    const slots = run(
      [
        rule(
          { kind: 'stage_standings', stageId: STAGE, placeRange: { from: 1, to: 2 } },
          2,
          'as_ranked',
        ),
      ],
      participants(4),
      previous,
    );

    expect([...slots.values()]).toEqual(['p3', 'p1']);
  });

  it('produces nothing while the source stage is unfinished', () => {
    // Standings of a running stage are provisional. Feeding them forward would
    // reshuffle the later bracket on every result.
    const previous = new Map([
      [STAGE, sourceStage({ standings: standings([pid(1), pid(2)]), isComplete: false })],
    ]);

    const slots = run(
      [
        rule(
          { kind: 'stage_standings', stageId: STAGE, placeRange: { from: 1, to: 2 } },
          2,
          'as_ranked',
        ),
      ],
      participants(4),
      previous,
    );

    expect(slots.size).toBe(0);
  });

  it('produces nothing when the source stage does not exist', () => {
    const slots = run([
      rule(
        { kind: 'stage_standings', stageId: STAGE, placeRange: { from: 1, to: 2 } },
        2,
        'as_ranked',
      ),
    ]);

    expect(slots.size).toBe(0);
  });

  it('collects group placements place by place', () => {
    const previous = new Map([
      [
        STAGE,
        sourceStage({
          groupStandings: [
            standings([pid('a1'), pid('a2'), pid('a3')]),
            standings([pid('b1'), pid('b2'), pid('b3')]),
          ],
        }),
      ],
    ]);

    const slots = run(
      [
        rule(
          { kind: 'group_standings', stageId: STAGE, placeRange: { from: 1, to: 2 } },
          4,
          'as_ranked',
        ),
      ],
      participants(4),
      previous,
    );

    // Group winners first, then the runners-up.
    expect([...slots.values()]).toEqual(['pa1', 'pb1', 'pa2', 'pb2']);
  });

  it('produces nothing from group placements when the stage has no groups', () => {
    const previous = new Map([[STAGE, sourceStage()]]);

    const slots = run(
      [
        rule(
          { kind: 'group_standings', stageId: STAGE, placeRange: { from: 1, to: 1 } },
          2,
          'as_ranked',
        ),
      ],
      participants(4),
      previous,
    );

    expect(slots.size).toBe(0);
  });

  it('collects the losers of a bracket round in match order', () => {
    const match = (indexInRound: number, loserId?: ParticipantId): ResolvedMatch => ({
      id: asId<ResolvedMatch['id']>(`m${String(indexInRound)}`),
      position: { bracket: 'winner', round: 0, indexInRound },
      format: { kind: 'bo', games: 3 },
      slotA: { kind: 'tbd', source: { kind: 'tbd' } },
      slotB: { kind: 'tbd', source: { kind: 'tbd' } },
      status: 'completed',
      isBye: false,
      ...(loserId !== undefined ? { loserId } : {}),
    });

    const previous = new Map([
      [
        STAGE,
        sourceStage({
          resolved: {
            stageId: STAGE,
            // Deliberately out of order, and one match still undecided.
            matches: [match(2, pid(6)), match(0, pid(4)), match(1)],
            byId: new Map(),
            isComplete: false,
          },
        }),
      ],
    ]);

    const slots = run(
      [rule({ kind: 'bracket_losers', stageId: STAGE, round: 0 }, 4, 'as_ranked')],
      participants(8),
      previous,
    );

    expect([...slots.values()]).toEqual(['p4', 'p6']);
  });

  it('takes a manual list verbatim', () => {
    const slots = run([rule({ kind: 'manual', participantIds: [pid(7), pid(2)] }, 2, 'as_ranked')]);

    expect([...slots.values()]).toEqual(['p7', 'p2']);
  });
});

describe('seeding order', () => {
  it('snake reverses every second pair', () => {
    const slots = run([rule({ kind: 'participants' }, 8, 'snake')], participants(8));

    // Pairs (1,2) (3,4) (5,6) (7,8) become 1,2 then 4,3 then 5,6 then 8,7.
    expect([...slots.values()]).toEqual(['p1', 'p2', 'p4', 'p3', 'p5', 'p6', 'p8', 'p7']);
  });

  it('snake handles an odd count without dropping the last entry', () => {
    const slots = run([rule({ kind: 'participants' }, 5, 'snake')], participants(5));
    expect([...slots.values()]).toHaveLength(5);
    expect(new Set(slots.values()).size).toBe(5);
  });

  it('random draws reproducibly for the same seed', () => {
    const draw = (drawSeed: string) => [
      ...resolveSeeding({
        rules: [rule({ kind: 'participants' }, 8, 'random')],
        participants: participants(8),
        previousStages: new Map(),
        drawSeed,
      }).values(),
    ];

    // Determinism is not optional: a reload must not redraw a running tournament.
    expect(draw('alpha')).toEqual(draw('alpha'));
    expect(draw('alpha')).not.toEqual(draw('beta'));
  });

  it('random keeps every participant exactly once', () => {
    const slots = run([rule({ kind: 'participants' }, 8, 'random')], participants(8));
    expect(new Set(slots.values()).size).toBe(8);
  });
});

describe('multiple rules', () => {
  it('merges disjoint sources into one slot range', () => {
    // The shape a multi-qualifier main event takes.
    const rules: SeedingRule[] = [
      {
        id: asId<SeedingRule['id']>('direct'),
        source: { kind: 'participants', seedRange: { from: 1, to: 2 } },
        targetSlots: { from: 1, to: 2 },
        order: 'as_ranked',
      },
      {
        id: asId<SeedingRule['id']>('qualified'),
        source: { kind: 'manual', participantIds: [pid('q1'), pid('q2')] },
        targetSlots: { from: 3, to: 4 },
        order: 'as_ranked',
      },
    ];

    const slots = run(rules, participants(8));

    expect([...slots.entries()]).toEqual([
      [1, 'p1'],
      [2, 'p2'],
      [3, 'pq1'],
      [4, 'pq2'],
    ]);
  });

  it('lets a later rule overwrite an overlapping slot', () => {
    const rules: SeedingRule[] = [
      {
        id: asId<SeedingRule['id']>('first'),
        source: { kind: 'manual', participantIds: [pid(1)] },
        targetSlots: { from: 1, to: 1 },
        order: 'as_ranked',
      },
      {
        id: asId<SeedingRule['id']>('second'),
        source: { kind: 'manual', participantIds: [pid(2)] },
        targetSlots: { from: 1, to: 1 },
        order: 'as_ranked',
      },
    ];

    expect(run(rules).get(1)).toBe('p2');
  });

  it('returns nothing for an empty rule set', () => {
    expect(run([]).size).toBe(0);
  });
});

/**
 * Whether the slots a rule leaves empty are waiting for somebody or are simply
 * surplus. The slot map cannot tell the two apart, and a format that guesses
 * wrong either stalls a finished bracket or walks an empty one over itself.
 */
describe('entriesPending', () => {
  const waiting = (rules: SeedingRule[], previous = new Map<StageId, SeedingSourceStage>()) =>
    entriesPending({ rules, previousStages: previous });

  it('is false for a stage seeded from the entry list', () => {
    expect(waiting([rule({ kind: 'participants' }, 8, 'as_ranked')])).toBe(false);
  });

  it('is false for a manual list, which names its entrants outright', () => {
    expect(waiting([rule({ kind: 'manual', participantIds: [pid(1)] }, 1, 'as_ranked')])).toBe(
      false,
    );
  });

  it('waits while the stage it reads from is unfinished', () => {
    const previous = new Map([[STAGE, sourceStage({ isComplete: false })]]);
    const source = {
      kind: 'stage_standings' as const,
      stageId: STAGE,
      placeRange: { from: 1, to: 2 },
    };

    expect(waiting([rule(source, 2, 'as_ranked')], previous)).toBe(true);
  });

  it('stops waiting once that stage finishes', () => {
    const previous = new Map([[STAGE, sourceStage({ isComplete: true })]]);
    const source = {
      kind: 'group_standings' as const,
      stageId: STAGE,
      placeRange: { from: 1, to: 2 },
    };

    expect(waiting([rule(source, 2, 'as_ranked')], previous)).toBe(false);
  });

  /** A stage that is not there yet cannot have produced anybody. */
  it('waits on a source stage that has not been derived', () => {
    const source = {
      kind: 'stage_standings' as const,
      stageId: STAGE,
      placeRange: { from: 1, to: 2 },
    };
    expect(waiting([rule(source, 2, 'as_ranked')])).toBe(true);
  });

  /**
   * Losers of one round, not of the whole bracket: a repechage fed by round one
   * can start while the winner bracket is still running, and holding it until
   * the stage finishes would hold it for nothing.
   */
  it('waits only for the round it takes losers from', () => {
    const match = (
      round: number,
      indexInRound: number,
      loserId?: ParticipantId,
    ): ResolvedMatch => ({
      id: asId<ResolvedMatch['id']>(`m${String(round)}-${String(indexInRound)}`),
      position: { bracket: 'winner', round, indexInRound },
      format: { kind: 'bo', games: 3 },
      slotA: { kind: 'tbd', source: { kind: 'tbd' } },
      slotB: { kind: 'tbd', source: { kind: 'tbd' } },
      status: loserId === undefined ? 'ready' : 'completed',
      isBye: false,
      ...(loserId !== undefined ? { loserId } : {}),
    });

    const stage = (matches: ResolvedMatch[]) =>
      new Map([
        [
          STAGE,
          sourceStage({
            isComplete: false,
            resolved: { stageId: STAGE, matches, byId: new Map(), isComplete: false },
          }),
        ],
      ]);

    const source = { kind: 'bracket_losers' as const, stageId: STAGE, round: 0 };

    // Round 0 decided, round 1 still running: nothing to wait for.
    expect(waiting([rule(source, 2, 'as_ranked')], stage([match(0, 0, pid(4)), match(1, 0)]))).toBe(
      false,
    );

    expect(waiting([rule(source, 2, 'as_ranked')], stage([match(0, 0)]))).toBe(true);
  });

  /** A cancelled match produces nobody, and waiting for it would never end. */
  it('does not wait on a match that will never be played', () => {
    const cancelled: ResolvedMatch = {
      id: asId<ResolvedMatch['id']>('m0'),
      position: { bracket: 'winner', round: 0, indexInRound: 0 },
      format: { kind: 'bo', games: 3 },
      slotA: { kind: 'bye' },
      slotB: { kind: 'bye' },
      status: 'cancelled',
      isBye: false,
    };

    const previous = new Map([
      [
        STAGE,
        sourceStage({
          isComplete: false,
          resolved: { stageId: STAGE, matches: [cancelled], byId: new Map(), isComplete: false },
        }),
      ],
    ]);

    expect(
      waiting(
        [rule({ kind: 'bracket_losers', stageId: STAGE, round: 0 }, 2, 'as_ranked')],
        previous,
      ),
    ).toBe(false);
  });

  it('waits when any one rule of several is waiting', () => {
    const previous = new Map([[STAGE, sourceStage({ isComplete: false })]]);
    const rules: SeedingRule[] = [
      rule({ kind: 'participants' }, 4, 'as_ranked'),
      {
        ...rule(
          { kind: 'stage_standings', stageId: STAGE, placeRange: { from: 1, to: 2 } },
          2,
          'as_ranked',
        ),
        id: asId<SeedingRule['id']>('rule-2'),
      },
    ];

    expect(waiting(rules, previous)).toBe(true);
  });
});

describe('describeSeeding', () => {
  const describe_ = (
    rules: SeedingRule[],
    previous: Map<StageId, SeedingSourceStage> = new Map(),
  ) =>
    describeSeeding({
      rules,
      participants: participants(8),
      previousStages: previous,
      drawSeed: 'seed',
    });

  const groupStage = () =>
    new Map([
      [
        STAGE,
        sourceStage({
          groupStandings: [standings([pid('a1'), pid('a2')]), standings([pid('b1'), pid('b2')])],
        }),
      ],
    ]);

  it('names the group and the place a slot is waiting for', () => {
    const origins = describe_(
      [
        rule(
          { kind: 'group_standings', stageId: STAGE, placeRange: { from: 1, to: 2 } },
          4,
          'as_ranked',
        ),
      ],
      groupStage(),
    );

    expect([...origins.entries()]).toEqual([
      [1, { kind: 'group_place', stageId: STAGE, place: 1, groupIndex: 0 }],
      [2, { kind: 'group_place', stageId: STAGE, place: 1, groupIndex: 1 }],
      [3, { kind: 'group_place', stageId: STAGE, place: 2, groupIndex: 0 }],
      [4, { kind: 'group_place', stageId: STAGE, place: 2, groupIndex: 1 }],
    ]);
  });

  /**
   * The whole value of a description is that it is the truth. Describing a slot
   * from one rule and filling it from another would put the wrong group on the
   * bracket, which is worse than putting nothing there.
   */
  it('describes the slot that the same draw goes on to fill', () => {
    const rules = [
      rule({ kind: 'group_standings', stageId: STAGE, placeRange: { from: 1, to: 2 } }, 4, 'snake'),
    ];

    const origins = describeSeeding({
      rules,
      participants: participants(8),
      previousStages: groupStage(),
      drawSeed: 'seed',
    });
    const slots = run(rules, participants(8), groupStage());

    // Group A is listed first, so its winner is the one the standings name.
    const winnerOfA = standings([pid('a1'), pid('a2')])[0]!.participantId;
    for (const [slot, participantId] of slots) {
      const origin = origins.get(slot);
      if (participantId !== winnerOfA) continue;
      expect(origin).toEqual({ kind: 'group_place', stageId: STAGE, place: 1, groupIndex: 0 });
    }
  });

  it('numbers the places of an overall table', () => {
    const origins = describe_([
      rule(
        { kind: 'stage_standings', stageId: STAGE, placeRange: { from: 3, to: 4 } },
        2,
        'as_ranked',
      ),
    ]);

    expect([...origins.values()]).toEqual([
      { kind: 'stage_place', stageId: STAGE, place: 3 },
      { kind: 'stage_place', stageId: STAGE, place: 4 },
    ]);
  });

  /** A hand-picked list has its entrants from the start; nothing is waiting. */
  it('has nothing to say about a manual list', () => {
    const origins = describe_([
      rule({ kind: 'manual', participantIds: [pid(1), pid(2)] }, 2, 'as_ranked'),
    ]);

    expect(origins.size).toBe(0);
  });
});
