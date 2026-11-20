import type { BestOf } from './assembleTournament';
import type { TeamId } from '@models/index';

export type FormatKind =
  'single_elimination' | 'double_elimination' | 'swiss' | 'round_robin' | 'group_stage';

/**
 * Everything the creation wizard collects, before any of it becomes a tournament.
 *
 * Deliberately flat and made of plain values: it is written to storage on every
 * keystroke so that leaving the page does not throw the work away, and anything
 * that does not survive `JSON.stringify` could not be brought back.
 */
export interface WizardDraft {
  name: string;
  gameName: string;
  organizer: string;
  startsAt: string;
  description: string;
  /** Entrants chosen from the teams already on record, in the order picked. */
  pickedTeamIds: TeamId[];
  /** Entrants typed rather than picked. Only these bring a new team into being. */
  participantsText: string;
  formatKind: FormatKind;
  thirdPlaceMatch: boolean;
  defaultBestOf: BestOf;
  finalBestOf: BestOf;
  /** Round robin and group stage: one round or home and away. */
  legs: 1 | 2;
  groupCount: number;
  /** Places per group that advance. Zero means the groups are the whole event. */
  advancePerGroup: number;
  /** Which bracket the qualifiers of a group stage play. */
  playoffFormat: 'single_elimination' | 'double_elimination';
  /** Double elimination: whether the grand final can go to a second match. */
  grandFinal: 'single' | 'bracket_reset';
  /** Swiss: how many rounds are played. */
  swissRounds: number;
}

/** What the wizard starts from, and what a discarded draft returns to. */
export const EMPTY_DRAFT: WizardDraft = {
  name: '',
  gameName: '',
  organizer: '',
  startsAt: '',
  description: '',
  pickedTeamIds: [],
  participantsText: '',
  formatKind: 'single_elimination',
  thirdPlaceMatch: false,
  defaultBestOf: 3,
  finalBestOf: 5,
  legs: 1,
  groupCount: 4,
  advancePerGroup: 2,
  playoffFormat: 'single_elimination',
  grandFinal: 'bracket_reset',
  swissRounds: 5,
};

/**
 * Whether a draft holds anything the organiser typed or chose.
 *
 * Only the entered values count. The format settings all have defaults, and the
 * wizard will not leave its first step without a name, so nobody reaches them
 * without having entered something first. Judging emptiness by the entries
 * alone means opening the wizard, looking around and leaving again does not
 * leave a draft behind to be offered back later — which would be noise rather
 * than protection.
 */
export function isDraftEmpty(draft: WizardDraft): boolean {
  return (
    draft.name.trim() === '' &&
    draft.gameName.trim() === '' &&
    draft.organizer.trim() === '' &&
    draft.startsAt === '' &&
    draft.description.trim() === '' &&
    draft.participantsText.trim() === '' &&
    draft.pickedTeamIds.length === 0
  );
}
