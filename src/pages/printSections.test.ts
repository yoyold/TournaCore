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
    seedOrigins: new Map(),
    isComplete: false,
  };
}

describe('printSections', () => {
  it('groups a stage by round and plays each round from the top', () => {
    const sections = printSections([
      stage('Playoffs', [
        resolved('r1m0', { round: 1, indexInRound: 0 }),
        resolved('r0m1', { round: 0, indexInRound: 1 }),
        resolved('r0m0', { round: 0, indexInRound: 0 }),
      ]),
    ]);

    expect(sections).toHaveLength(1);
    expect(sections[0]?.rounds.map((entry) => entry.round)).toEqual([0, 1]);
    expect(sections[0]?.rounds[0]?.matches.map((match) => match.id)).toEqual(['r0m0', 'r0m1']);
  });

  /**
   * Both trees number their rounds from the top of their own bracket, so a
   * sheet grouped by round alone would print winner and loser round 1 under one
   * heading and leave the desk guessing which half of the draw it is looking at.
   */
  it('keeps the two trees of a double elimination apart', () => {
    const sections = printSections([
      stage('Playoffs', [
        resolved('gf', { bracket: 'grand_final', round: 0, indexInRound: 0 }),
        resolved('lb/r0', { bracket: 'loser', round: 0, indexInRound: 0 }),
        resolved('wb/r1', { bracket: 'winner', round: 1, indexInRound: 0 }),
        resolved('wb/r0', { bracket: 'winner', round: 0, indexInRound: 0 }),
      ]),
    ]);

    expect(sections[0]?.rounds.map((entry) => entry.key)).toEqual([
      'winner/0',
      'loser/0',
      'winner/1',
      'grand_final/0',
    ]);
    expect(sections[0]?.hasLoserBracket).toBe(true);
  });

  /** The sheet is read in the order it is played, and that ends on the final. */
  it('prints the final last', () => {
    const sections = printSections([
      stage('Playoffs', [
        resolved('third', { bracket: 'third_place', round: 1, indexInRound: 0 }),
        resolved('final', { bracket: 'winner', round: 1, indexInRound: 0 }),
        resolved('semi', { bracket: 'winner', round: 0, indexInRound: 0 }),
      ]),
    ]);

    expect(sections[0]?.rounds.flatMap((entry) => entry.matches.map((match) => match.id))).toEqual([
      'semi',
      'third',
      'final',
    ]);
  });

  /** Nothing is played in a bye, so there is no line to write on. */
  it('leaves byes off the sheet', () => {
    const sections = printSections([
      stage('Playoffs', [
        resolved('m0', { round: 0, indexInRound: 0 }, true),
        resolved('m1', { round: 0, indexInRound: 1 }),
      ]),
    ]);

    expect(sections[0]?.rounds[0]?.matches.map((match) => match.id)).toEqual(['m1']);
  });

  it('skips a stage that has nothing to play', () => {
    const sections = printSections([
      stage('Empty', [resolved('m0', { round: 0, indexInRound: 0 }, true)]),
      stage('Playoffs', [resolved('m1', { round: 0, indexInRound: 0 })]),
    ]);

    expect(sections.map((section) => section.name)).toEqual(['Playoffs']);
  });

  it('reports whether a stage needs a group column at all', () => {
    const [groups, bracket] = printSections([
      stage('Groups', [resolved('g0', { round: 0, indexInRound: 0, groupIndex: 0 })]),
      stage('Playoffs', [resolved('m0', { round: 0, indexInRound: 0 })]),
    ]);

    expect(groups?.hasGroups).toBe(true);
    expect(bracket?.hasGroups).toBe(false);
  });

  it('has nothing to print for a tournament with no stages', () => {
    expect(printSections([])).toEqual([]);
  });
});
