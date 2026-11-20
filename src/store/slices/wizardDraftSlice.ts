import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { EMPTY_DRAFT, isDraftEmpty, type WizardDraft } from '@services/tournament/wizardDraft';

export interface WizardDraftState {
  /** The draft as last edited, or the empty one when there is nothing saved. */
  draft: WizardDraft;
  /** Which wizard step was open, so it reopens where it was left. */
  step: number;
  /** When the draft was last written, or undefined when there is none. */
  savedAt: string | undefined;

  save: (draft: WizardDraft, step: number) => void;
  clear: () => void;
}

export const WIZARD_DRAFT_STORAGE_KEY = 'tournacore.wizard-draft';

/**
 * Keeps an unfinished tournament while it is being put together.
 *
 * The wizard collects a lot before anything is saved: a name, a field of teams
 * typed out by hand, a format. All of it lived in component state, so switching
 * to another page — or reloading, or closing the tab by accident — threw the
 * lot away with no warning and nothing to go back to.
 *
 * LocalStorage rather than IndexedDB, for the same reason the settings live
 * there: this is small, it is interface state rather than tournament data, and
 * it has to be readable the moment the wizard mounts. It deliberately does not
 * go into the exportable database either — an unfinished draft is not something
 * anyone wants to carry to another device or restore from a backup.
 */
export const useWizardDraftStore = create<WizardDraftState>()(
  persist(
    (set) => ({
      draft: EMPTY_DRAFT,
      step: 0,
      savedAt: undefined,

      save: (draft, step) => {
        /*
         * An untouched draft is not saved and, more importantly, clears what is
         * already there: emptying every field is how someone starts over, and
         * the draft they just cleared must not come back the next time.
         */
        if (isDraftEmpty(draft)) {
          set({ draft: EMPTY_DRAFT, step: 0, savedAt: undefined });
          return;
        }

        set({ draft, step, savedAt: new Date().toISOString() });
      },

      clear: () => {
        set({ draft: EMPTY_DRAFT, step: 0, savedAt: undefined });
      },
    }),
    {
      name: WIZARD_DRAFT_STORAGE_KEY,
      version: 1,
      partialize: (state) => ({
        draft: state.draft,
        step: state.step,
        savedAt: state.savedAt,
      }),
    },
  ),
);
