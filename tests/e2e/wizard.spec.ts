import { expect, test } from '@playwright/test';

/**
 * The full create-a-tournament path, end to end.
 *
 * Also guards the route ranking: `/tournaments/new` must resolve to the wizard
 * rather than being swallowed by `/tournaments/:id` with id "new".
 */
test('creates a tournament through the wizard and lands on its bracket', async ({ page }) => {
  await page.goto('./#/tournaments/new');
  await expect(page.getByRole('heading', { name: 'Neues Turnier', level: 1 })).toBeVisible();

  // Step 1 — basics.
  await page.getByLabel(/Turniername/).fill('Playwright Cup');
  await page.getByRole('button', { name: 'Weiter' }).click();

  // Step 2 — participants. Five teams, so the bracket pads to eight with byes.
  await page
    .getByLabel(/Teilnehmer \(einer pro Zeile\)/)
    .fill(
      'Nova Collective, DE\nIron Meridian, US\nSolstice Nine, SE\nPale Horizon, KR\nVerdant Order, FR',
    );
  await expect(page.getByText('5 Teilnehmer')).toBeVisible();
  await page.getByRole('button', { name: 'Weiter' }).click();

  // Step 3 — format defaults are fine.
  await page.getByRole('button', { name: 'Weiter' }).click();

  // Step 4 — preview shows the bracket, then create.
  await expect(page.getByRole('group', { name: /Turnierbaum/i })).toBeVisible();
  await page.getByRole('button', { name: 'Turnier erstellen' }).click();

  // Landed on the new tournament, built from what the wizard assembled.
  await expect(page.getByRole('heading', { name: 'Playwright Cup', level: 1 })).toBeVisible();
  await expect(page.getByText('5 Teilnehmer')).toBeVisible();

  // The teams entered are placed in the bracket, and byes exist for the odd count.
  const bracket = page.getByRole('group', { name: /Turnierbaum/i });
  await expect(bracket.getByText('Nova Collective').first()).toBeVisible();
  await expect(bracket.getByText('Freilos').first()).toBeVisible();
});

test('will not advance past the basics without a name', async ({ page }) => {
  await page.goto('./#/tournaments/new');
  // The step gate keeps a nameless tournament from proceeding.
  await expect(page.getByRole('button', { name: 'Weiter' })).toBeDisabled();
});

/**
 * An organiser announces an event before the field is settled, so a tournament
 * has to exist before it can be drawn. There is no bracket to preview yet, and
 * the last step says as much rather than showing an empty one.
 */
test('creates a tournament whose field is not complete yet', async ({ page }) => {
  await page.goto('./#/tournaments/new');
  await page.getByLabel(/Turniername/).fill('Solo Cup');
  await page.getByRole('button', { name: 'Weiter' }).click();

  await page.getByLabel(/Teilnehmer \(einer pro Zeile\)/).fill('Only One Team');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();

  await expect(page.getByText('Wird zur Anmeldung angelegt')).toBeVisible();
  await expect(page.getByRole('group', { name: /Turnierbaum/i })).toHaveCount(0);

  await page.getByRole('button', { name: 'Turnier erstellen' }).click();

  await expect(page.getByRole('heading', { name: 'Solo Cup', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Turnier starten' })).toBeDisabled();
  await expect(page.getByText('Noch 1 Teilnehmer bis zum Start.')).toBeVisible();
});

/**
 * The wizard saves nothing until its last step, so leaving the page used to
 * throw away everything typed. Switching to another part of the application
 * mid-draft is normal — looking a team up, checking an earlier tournament —
 * and it must not cost the organiser their work.
 */
test('keeps an unfinished tournament when the page is left', async ({ page }) => {
  await page.goto('./#/tournaments/new');
  await page.getByLabel(/Turniername/).fill('Interrupted Cup');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByLabel(/Teilnehmer \(einer pro Zeile\)/).fill('Alpha, DE\nBeta, US');
  await expect(page.getByText('2 Teilnehmer')).toBeVisible();

  // Off to another page entirely, then back the usual way.
  await page.goto('./#/teams');
  await expect(page.getByRole('heading', { name: 'Teams', level: 1 })).toBeVisible();
  await page.goto('./#/tournaments/new');

  // The step it was left on, with what was entered still there.
  await expect(page.getByLabel(/Teilnehmer \(einer pro Zeile\)/)).toHaveValue(
    'Alpha, DE\nBeta, US',
  );
  await expect(page.getByText(/Entwurf vom .* fortgesetzt/)).toBeVisible();

  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(page.getByLabel(/Turniername/)).toHaveValue('Interrupted Cup');
});

/** A reload is the other way the work disappears, and the same answer applies. */
test('keeps an unfinished tournament across a reload', async ({ page }) => {
  await page.goto('./#/tournaments/new');
  await page.getByLabel(/Turniername/).fill('Reloaded Cup');

  await page.reload();

  await expect(page.getByLabel(/Turniername/)).toHaveValue('Reloaded Cup');
});

test('the draft can be thrown away, and stays away', async ({ page }) => {
  await page.goto('./#/tournaments/new');
  await page.getByLabel(/Turniername/).fill('Abandoned Cup');

  await page.getByRole('button', { name: 'Entwurf verwerfen' }).first().click();
  await page
    .getByRole('alertdialog', { name: 'Entwurf verwerfen?' })
    .getByRole('button', { name: 'Entwurf verwerfen' })
    .click();

  await expect(page.getByLabel(/Turniername/)).toHaveValue('');

  await page.reload();
  await expect(page.getByLabel(/Turniername/)).toHaveValue('');
});

/** Once it is a tournament it is no longer a draft, and must not reappear as one. */
test('the draft is gone once the tournament is created', async ({ page }) => {
  await page.goto('./#/tournaments/new');
  await page.getByLabel(/Turniername/).fill('Finished Cup');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByLabel(/Teilnehmer \(einer pro Zeile\)/).fill('Alpha, DE\nBeta, US');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Turnier erstellen' }).click();
  await expect(page.getByRole('heading', { name: 'Finished Cup', level: 1 })).toBeVisible();

  await page.goto('./#/tournaments/new');
  await expect(page.getByLabel(/Turniername/)).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Entwurf verwerfen' })).toHaveCount(0);
});
