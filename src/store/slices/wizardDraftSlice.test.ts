import { beforeEach, describe, expect, it } from 'vitest';

import { EMPTY_DRAFT, type WizardDraft } from '@services/tournament/wizardDraft';

import { useWizardDraftStore, WIZARD_DRAFT_STORAGE_KEY } from './wizardDraftSlice';

const withName = (name: string): WizardDraft => ({ ...EMPTY_DRAFT, name });

interface StoredDraft {
  state: { draft: WizardDraft; step: number; savedAt?: string };
}

const stored = (): StoredDraft | undefined => {
  const raw = localStorage.getItem(WIZARD_DRAFT_STORAGE_KEY);
  return raw === null ? undefined : (JSON.parse(raw) as StoredDraft);
};

describe('the tournament draft store', () => {
  beforeEach(() => {
    useWizardDraftStore.getState().clear();
    localStorage.clear();
  });

  it('keeps a draft and the step it was left on', () => {
    useWizardDraftStore.getState().save(withName('Winter Cup'), 2);

    const state = useWizardDraftStore.getState();
    expect(state.draft.name).toBe('Winter Cup');
    expect(state.step).toBe(2);
    expect(state.savedAt).toBeDefined();
  });

  /** The point of the whole thing: the next visit has to find it. */
  it('writes the draft to storage, not only to memory', () => {
    useWizardDraftStore.getState().save(withName('Winter Cup'), 1);

    expect(stored()?.state.draft.name).toBe('Winter Cup');
    expect(stored()?.state.step).toBe(1);
  });

  /**
   * Emptying every field is how someone starts over. Treating that as a draft
   * would hand the cleared entries back on the next visit.
   */
  it('saves nothing for a draft with nothing in it', () => {
    useWizardDraftStore.getState().save(withName('Winter Cup'), 2);
    useWizardDraftStore.getState().save(EMPTY_DRAFT, 2);

    const state = useWizardDraftStore.getState();
    expect(state.draft).toEqual(EMPTY_DRAFT);
    expect(state.step).toBe(0);
    expect(state.savedAt).toBeUndefined();
  });

  it('forgets a discarded draft', () => {
    useWizardDraftStore.getState().save(withName('Winter Cup'), 3);
    useWizardDraftStore.getState().clear();

    expect(useWizardDraftStore.getState().draft).toEqual(EMPTY_DRAFT);
    expect(useWizardDraftStore.getState().savedAt).toBeUndefined();
    expect(stored()?.state.draft).toEqual(EMPTY_DRAFT);
  });
});
