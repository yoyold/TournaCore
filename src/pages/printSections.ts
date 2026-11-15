import type { DerivedStage } from '@domain/derive';
import type { ResolvedMatch } from '@domain/formats/types';
import type { MatchId } from '@models/index';

export interface PrintRound {
  round: number;
  matches: ResolvedMatch[];
}

export interface PrintStage {
  name: string;
  /** Whether to print a group column at all. */
  hasGroups: boolean;
  rounds: PrintRound[];
}

/**
 * The schedule as a sheet of paper wants it: by stage, by round, in number order.
 *
 * Byes are left out — there is nothing to write on a line for a match nobody
 * plays. Everything else is in, decided or not, because a fixture whose
 * participants are still being played for is exactly the one an organiser needs
 * a line for.
 */
export function printSections(
  stages: readonly DerivedStage[],
  matchNumbers: ReadonlyMap<MatchId, number>,
): PrintStage[] {
  return stages.flatMap((stage) => {
    const playable = stage.resolved.matches.filter((match) => !match.isBye);
    if (playable.length === 0) return [];

    const byRound = new Map<number, ResolvedMatch[]>();
    for (const match of playable) {
      const list = byRound.get(match.position.round) ?? [];
      list.push(match);
      byRound.set(match.position.round, list);
    }

    const numberOf = (match: ResolvedMatch): number =>
      matchNumbers.get(match.id) ?? Number.MAX_SAFE_INTEGER;

    return [
      {
        name: stage.stage.name,
        hasGroups: playable.some((match) => match.position.groupIndex !== undefined),
        rounds: [...byRound.entries()]
          .sort(([a], [b]) => a - b)
          .map(([round, list]) => ({
            round,
            matches: [...list].sort((a, b) => numberOf(a) - numberOf(b)),
          })),
      },
    ];
  });
}
