import { compareMatchPositions } from '@domain/matchNumbers';

import type { DerivedStage } from '@domain/derive';
import type { ResolvedMatch } from '@domain/formats/types';
import type { SeedOrigin } from '@domain/seeding/resolveSeeding';
import type { BracketSection } from '@models/index';

export interface PrintRound {
  /** Unique within the stage, so the page has a key and a heading to go on. */
  key: string;
  /** Absent in a format that has no sections, such as a group or a league. */
  bracket: BracketSection | undefined;
  round: number;
  matches: ResolvedMatch[];
}

export interface PrintStage {
  name: string;
  /** Whether to print a group column at all. */
  hasGroups: boolean;
  /**
   * Whether the stage has a loser bracket.
   *
   * Decides how a round is captioned: a single elimination has one tree and its
   * rounds need no further qualification, while in a double elimination "round
   * 2" alone would name two different blocks.
   */
  hasLoserBracket: boolean;
  /** What the stage's entry slots are waiting for, for the sides still open. */
  seedOrigins: ReadonlyMap<number, SeedOrigin>;
  rounds: PrintRound[];
}

/**
 * The schedule as a sheet of paper wants it: by stage, in the order it is played.
 *
 * Sorted by the same comparator that hands out the match numbers, so the sheet
 * reads top to bottom as the numbers rise and the tournament ends on its final
 * rather than on a loser bracket round that happens to carry a higher index.
 *
 * The sorted run is then cut into blocks wherever the section or the round
 * changes. Grouping by round alone would merge winner and loser bracket round 1
 * into one heading, since both are numbered from the top of their own tree.
 *
 * Byes are left out — there is nothing to write on a line for a match nobody
 * plays. Everything else is in, decided or not, because a fixture whose
 * participants are still being played for is exactly the one an organiser needs
 * a line for.
 */
export function printSections(stages: readonly DerivedStage[]): PrintStage[] {
  return stages.flatMap((stage) => {
    const playable = [...stage.resolved.matches]
      .filter((match) => !match.isBye)
      .sort((a, b) => compareMatchPositions(a.position, b.position));

    if (playable.length === 0) return [];

    return [
      {
        name: stage.stage.name,
        hasGroups: playable.some((match) => match.position.groupIndex !== undefined),
        hasLoserBracket: playable.some((match) => match.position.bracket === 'loser'),
        seedOrigins: stage.seedOrigins,
        rounds: blocksOf(playable),
      },
    ];
  });
}

function blocksOf(sorted: readonly ResolvedMatch[]): PrintRound[] {
  const blocks: PrintRound[] = [];

  for (const match of sorted) {
    const { bracket, round } = match.position;
    const current = blocks.at(-1);

    if (current && current.bracket === bracket && current.round === round) {
      current.matches.push(match);
      continue;
    }

    blocks.push({ key: `${bracket ?? 'main'}/${String(round)}`, bracket, round, matches: [match] });
  }

  return blocks;
}
