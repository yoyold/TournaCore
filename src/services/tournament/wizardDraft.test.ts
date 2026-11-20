import { describe, expect, it } from 'vitest';

import { asId, type TeamId } from '@models/index';

import { EMPTY_DRAFT, isDraftEmpty } from './wizardDraft';

describe('isDraftEmpty', () => {
  it('calls an untouched draft empty', () => {
    expect(isDraftEmpty(EMPTY_DRAFT)).toBe(true);
  });

  it('counts a typed name', () => {
    expect(isDraftEmpty({ ...EMPTY_DRAFT, name: 'Winter Cup' })).toBe(false);
  });

  it('counts a field of teams, picked or typed', () => {
    expect(isDraftEmpty({ ...EMPTY_DRAFT, participantsText: 'Alpha\nBeta' })).toBe(false);
    expect(isDraftEmpty({ ...EMPTY_DRAFT, pickedTeamIds: [asId<TeamId>('t1')] })).toBe(false);
  });

  /** Whitespace is not an entry; restoring it would restore nothing. */
  it('sees through blank input', () => {
    expect(isDraftEmpty({ ...EMPTY_DRAFT, name: '   ', participantsText: '\n\n' })).toBe(true);
  });

  /**
   * The wizard will not leave its first step without a name, so a format
   * setting on its own is not something anyone can have entered deliberately.
   */
  it('does not count the format settings on their own', () => {
    expect(isDraftEmpty({ ...EMPTY_DRAFT, formatKind: 'swiss', swissRounds: 9 })).toBe(true);
  });
});
