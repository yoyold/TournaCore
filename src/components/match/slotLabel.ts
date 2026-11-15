import type { ResolvedSlot } from '@domain/formats/types';
import type { MatchId, Team } from '@models/index';
import type { TFunction } from 'i18next';

/** Match numbers as the derivation hands them out; absent for byes. */
export type MatchNumbers = ReadonlyMap<MatchId, number>;

export interface SlotLabelInput {
  slot: ResolvedSlot;
  /** The team, where the slot resolved to one. */
  team?: Team | undefined;
  t: TFunction;
  matchNumbers?: MatchNumbers | undefined;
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
 * Falls back to the plain wording when there is no number to name — a slot fed
 * by a bye, or by a stage whose entrants are still being played for.
 */
export function slotLabel({ slot, team, t, matchNumbers }: SlotLabelInput): string {
  if (slot.kind === 'bye') return t('bracket.bye');
  if (slot.kind === 'participant') return team?.name ?? t('bracket.unknownTeam');

  const source = slot.source;
  if (source.kind !== 'winner_of' && source.kind !== 'loser_of') return t('bracket.tbd');

  const number = matchNumbers?.get(source.matchId);
  if (number === undefined) return t('bracket.tbd');

  return t(source.kind === 'winner_of' ? 'bracket.winnerOfMatch' : 'bracket.loserOfMatch', {
    number,
  });
}
