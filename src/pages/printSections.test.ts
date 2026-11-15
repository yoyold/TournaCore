import { describe, expect, it } from 'vitest';

import { asId, now, type MatchId, type MatchPosition, type StageId } from '@models/index';

import { printSections } from './printSections';

import type { DerivedStage } from '@domain/derive';
import type { ResolvedMatch, ResolvedStructure } from '@domain/formats/types';

function resolved(id: string, position: MatchPosition, isBye = false): ResolvedMatch {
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

/** Only the parts `printSections` reads; the rest of a derived stage is noise here. */
function stage(name: string, matches: ResolvedMatch[]): DerivedStage {
  const structure: ResolvedStructure = {
    stageId: asId<StageId>(name),
    matches,
    byId: new Map(matches.map((match) => [match.id, match])),
    isComplete: false,
  };

  return {
    stage: {
      id: asId<StageId>(name),
      tournamentId: asId<DerivedStage['stage']['tournamentId']>('t1'),
      name,
      order: 0,
      format: {
        kind: 'single_elimination',
        thirdPlaceMatch: false,
        byePlacement: 'seeded',
        matchFormats: { default: { kind: 'bo', games: 3 } },
      },
      entrySeeding: [],
      createdAt: now(),
      updatedAt: now(),
    },
    structure: { stageId: asId<StageId>(name), slotCount: 0, matches: [], rounds: [] },
    resolved: structure,
    standings: [],
    groupStandings: [],
    seededSlots: new Map(),
    isComplete: false,
  };
}

const numbers = (entries: [string, number][]): ReadonlyMap<MatchId, number> =>
  new Map(entries.map(([id, value]) => [asId<MatchId>(id), value]));

describe('printSections', () => {
  it('groups a stage by round and orders each round by match number', () => {
    const sections = printSections(
      [
        stage('Playoffs', [
          resolved('r1m0', { round: 1, indexInRound: 0 }),
          resolved('r0m1', { round: 0, indexInRound: 1 }),
          resolved('r0m0', { round: 0, indexInRound: 0 }),
        ]),
      ],
      numbers([
        ['r0m0', 1],
        ['r0m1', 2],
        ['r1m0', 3],
      ]),
    );

    expect(sections).toHaveLength(1);
    expect(sections[0]?.rounds.map((entry) => entry.round)).toEqual([0, 1]);
    expect(sections[0]?.rounds[0]?.matches.map((match) => match.id)).toEqual(['r0m0', 'r0m1']);
  });

  /** Nothing is played in a bye, so there is no line to write on. */
  it('leaves byes off the sheet', () => {
    const sections = printSections(
      [
        stage('Playoffs', [
          resolved('m0', { round: 0, indexInRound: 0 }, true),
          resolved('m1', { round: 0, indexInRound: 1 }),
        ]),
      ],
      numbers([['m1', 1]]),
    );

    expect(sections[0]?.rounds[0]?.matches.map((match) => match.id)).toEqual(['m1']);
  });

  it('skips a stage that has nothing to play', () => {
    const sections = printSections(
      [
        stage('Empty', [resolved('m0', { round: 0, indexInRound: 0 }, true)]),
        stage('Playoffs', [resolved('m1', { round: 0, indexInRound: 0 })]),
      ],
      numbers([['m1', 1]]),
    );

    expect(sections.map((section) => section.name)).toEqual(['Playoffs']);
  });

  it('reports whether a stage needs a group column at all', () => {
    const [groups, bracket] = printSections(
      [
        stage('Groups', [resolved('g0', { round: 0, indexInRound: 0, groupIndex: 0 })]),
        stage('Playoffs', [resolved('m0', { round: 0, indexInRound: 0 })]),
      ],
      numbers([
        ['g0', 1],
        ['m0', 2],
      ]),
    );

    expect(groups?.hasGroups).toBe(true);
    expect(bracket?.hasGroups).toBe(false);
  });

  it('has nothing to print for a tournament with no stages', () => {
    expect(printSections([], numbers([]))).toEqual([]);
  });
});
