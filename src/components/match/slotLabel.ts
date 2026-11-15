import { assertNever } from '@utils/invariant';

import type { ResolvedSlot } from '@domain/formats/types';
import type { SeedOrigin } from '@domain/seeding/resolveSeeding';
import type { MatchId, Team } from '@models/index';
import type { TFunction } from 'i18next';

/** Match numbers as the derivation hands them out; absent for byes. */
export type MatchNumbers = ReadonlyMap<MatchId, number>;

/** What each entry slot of the stage is waiting for, 1-based. */
export type SeedOrigins = ReadonlyMap<number, SeedOrigin>;

/** A, B, C … as groups are captioned everywhere else. */
const groupName = (index: number): string => String.fromCharCode(65 + index);

export interface SlotLabelInput {
  slot: ResolvedSlot;
  /** The team, where the slot resolved to one. */
  team?: Team | undefined;
  t: TFunction;
  matchNumbers?: MatchNumbers | undefined;
  seedOrigins?: SeedOrigins | undefined;
}

/**
 * What to call a slot: the team, or what it is waiting for.
 *
 * An undetermined slot used to read "open", which is true and useless — it says
 * the same thing about the first round of a playoff nobody has reached and
 * about the final. Where the draw already fixes what feeds the slot, it can say
 * so instead: the winner of match 47. Two of those make a fixture that can be
 * read before it exists, which is the whole point of drawing a bracket in
 * advance.
 *
 * An entry slot of the stage itself is named by its seeding rule instead — the
 * runner-up of group C is every bit as identifiable as the winner of match 47,
 * and a playoff drawn before its group stage has finished consists of nothing
 * else.
 *
 * Falls back to the plain wording when there is nothing to name — a slot fed by
 * a bye, or by a hand-picked list that has not been picked yet.
 */
export function slotLabel({ slot, team, t, matchNumbers, seedOrigins }: SlotLabelInput): string {
  if (slot.kind === 'bye') return t('bracket.bye');
  if (slot.kind === 'participant') return team?.name ?? t('bracket.unknownTeam');

  const source = slot.source;

  if (source.kind === 'winner_of' || source.kind === 'loser_of') {
    const number = matchNumbers?.get(source.matchId);
    if (number === undefined) return t('bracket.tbd');

    return t(source.kind === 'winner_of' ? 'bracket.winnerOfMatch' : 'bracket.loserOfMatch', {
      number,
    });
  }

  if (source.kind === 'seeded') {
    const origin = seedOrigins?.get(source.slotIndex);
    return origin ? originLabel(origin, t) : t('bracket.tbd');
  }

  return t('bracket.tbd');
}

function originLabel(origin: SeedOrigin, t: TFunction): string {
  switch (origin.kind) {
    case 'seed':
      return t('bracket.fromSeed', { seed: origin.seed });

    case 'stage_place':
      return t('bracket.fromStagePlace', { place: origin.place });

    case 'group_place':
      return t('bracket.fromGroupPlace', {
        place: origin.place,
        group: groupName(origin.groupIndex),
      });

    case 'bracket_loser':
      return t('bracket.fromBracketLoser', { round: origin.round + 1 });

    default:
      return assertNever(origin, 'unhandled seed origin');
  }
}
