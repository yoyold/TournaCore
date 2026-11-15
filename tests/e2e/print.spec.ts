import { expect, test, type Page } from '@playwright/test';

const EIGHT = [
  'Alpha, DE',
  'Beta, US',
  'Gamma, SE',
  'Delta, KR',
  'Epsilon, FR',
  'Zeta, CA',
  'Eta, BR',
  'Theta, PL',
].join('\n');

async function create(page: Page, name: string, teams: string, format?: RegExp): Promise<void> {
  await page.goto('./#/tournaments/new');
  await page.getByLabel(/Turniername/).fill(name);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByLabel(/Teilnehmer \(einer pro Zeile\)/).fill(teams);
  await page.getByRole('button', { name: 'Weiter' }).click();
  if (format) await page.getByRole('radio', { name: format }).check();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Turnier erstellen' }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}

const row = (page: Page, number: string) =>
  page.getByRole('row').filter({ has: page.getByRole('cell', { name: number, exact: true }) });

test('the tournament page opens a sheet to print', async ({ page }) => {
  await create(page, 'Print Cup', EIGHT);

  await page.getByRole('button', { name: 'Drucken' }).click();

  await expect(page).toHaveURL(/\/print$/);
  await expect(page.getByRole('heading', { name: 'Print Cup', level: 1 })).toBeVisible();

  // No application chrome on a sheet of paper.
  await expect(page.getByRole('navigation')).toHaveCount(0);
});

/**
 * The reason the sheet carries numbers: a fixture whose participants are still
 * being played for has no team names to print, but it has a number, and that is
 * what the result gets entered under afterwards.
 */
test('every fixture is on the sheet, settled or not', async ({ page }) => {
  await create(page, 'Sheet Cup', EIGHT);
  await page.goto(`${page.url()}/print`);

  // The first round, with both teams known.
  await expect(row(page, '1')).toContainText('Alpha');

  // The final: nobody is in it yet, so it is named by what it waits on.
  const final = row(page, '7');
  await expect(final).toContainText('Sieger Spiel 5');
  await expect(final).toContainText('Sieger Spiel 6');

  // Seven matches for eight teams, and no line for anything beyond them.
  await expect(row(page, '8')).toHaveCount(0);
});

test('a recorded result is printed, an open one leaves room to write', async ({ page }) => {
  await create(page, 'Recorded Cup', EIGHT);

  await page.getByRole('button', { name: /Alpha gegen Theta/ }).click();
  const scores = page.getByRole('spinbutton');
  await scores.nth(0).fill('2');
  await scores.nth(1).fill('1');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('dialog', { name: 'Ergebnis eintragen' })).toHaveCount(0);

  await page.goto(`${page.url()}/print`);

  await expect(row(page, '1')).toContainText('2 : 1');
  // The next fixture has no result yet, so the sheet claims none — only the
  // two rules to write one on.
  await expect(row(page, '2')).not.toContainText(/\d : \d/);
});

test('a group stage prints its groups', async ({ page }) => {
  await create(page, 'Group Cup', EIGHT, /Gruppenphase/);
  await page.goto(`${page.url()}/print`);

  await expect(page.getByRole('columnheader', { name: 'Gruppe' })).toBeVisible();
  await expect(row(page, '1')).toContainText('A');
});

test('a tournament with no draw says so instead of printing an empty sheet', async ({ page }) => {
  await page.goto('./#/tournaments/new');
  await page.getByLabel(/Turniername/).fill('Empty Cup');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Turnier erstellen' }).click();
  await expect(page.getByRole('heading', { name: 'Empty Cup', level: 1 })).toBeVisible();

  await page.goto(`${page.url()}/print`);
  await expect(page.getByText('noch keine Paarungen')).toBeVisible();
});

/**
 * A playoff drawn from a group stage has no teams in it yet, and before the
 * groups finish it never will have. What it does have is the rule that will
 * fill it, which is enough to tell the desk what each line is waiting for.
 */
test('a playoff slot names the group place it is waiting for', async ({ page }) => {
  await create(page, 'Qualifier Cup', EIGHT, /Gruppenphase/);
  await page.goto(`${page.url()}/print`);

  await expect(page.getByText('1. der Gruppe A').first()).toBeVisible();
  await expect(page.getByText('2. der Gruppe B').first()).toBeVisible();
});

/** The sheet is worked through top to bottom, and the tournament ends on its final. */
test('a double elimination prints in the order it is played', async ({ page }) => {
  await create(page, 'Double Cup', EIGHT, /Doppel-K\.-o\./);
  await page.goto(`${page.url()}/print`);

  const headings = page
    .getByRole('columnheader')
    .filter({ hasNotText: /^(Nr\.|Team A|Team B|Ergebnis|Modus)$/ });

  await expect(headings).toHaveText([
    'Gewinnerbaum · Runde 1',
    'Verliererbaum · Runde 1',
    'Gewinnerbaum · Runde 2',
    'Verliererbaum · Runde 2',
    'Gewinnerbaum · Runde 3',
    'Verliererbaum · Runde 3',
    'Verliererbaum · Runde 4',
    'Finale',
    'Bracket Reset',
  ]);
});
