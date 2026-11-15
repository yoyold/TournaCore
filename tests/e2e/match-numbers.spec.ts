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

/** Creates a tournament, optionally picking a format other than the default. */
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

/**
 * The point of numbering a draw: a fixture nobody has reached yet can say which
 * matches decide who turns up, so it is clear in advance who might still meet.
 */
test('a later round names the matches that feed it', async ({ page }) => {
  await create(page, 'Numbered Cup', EIGHT);

  // Eight teams, no byes: four first-round matches, then two semifinals.
  await expect(page.getByRole('button', { name: /· Spiel 1$/ })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /· Spiel 7$/ })).toHaveCount(1);

  await expect(
    page.getByRole('button', { name: /Sieger Spiel 1 gegen Sieger Spiel 2/ }),
  ).toBeVisible();

  // And the final, waiting on both semifinals.
  await expect(
    page.getByRole('button', { name: /Sieger Spiel 5 gegen Sieger Spiel 6/ }),
  ).toBeVisible();
});

/**
 * A bye is not a match. Numbering one would either leave a gap in the sequence
 * or hand a number to something nobody can watch or report on.
 */
test('byes are passed over rather than numbered', async ({ page }) => {
  await create(
    page,
    'Bye Cup',
    ['Alpha, DE', 'Beta, US', 'Gamma, SE', 'Delta, KR', 'Epsilon, FR'].join('\n'),
  );

  // Of the first round only one pairing is real; the other three are byes. Four
  // matches are played in all, so the three byes spent no numbers between them.
  await expect(page.getByRole('button', { name: /· Spiel 1$/ })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /· Spiel 4$/ })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /· Spiel 5$/ })).toHaveCount(0);

  // So the match waiting on the one real pairing is numbered 2, not 4.
  await expect(page.getByRole('button', { name: /Sieger Spiel 1/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /· Spiel 2$/ })).toHaveCount(1);
});

test('a loser bracket says where its entrants drop from', async ({ page }) => {
  await create(page, 'Double Cup', EIGHT, /Doppel-K\.-o\./);

  await expect(
    page.getByRole('button', { name: /Verlierer Spiel 1 gegen Verlierer Spiel 2/ }),
  ).toBeVisible();
});

test('a league numbers every fixture in its schedule', async ({ page }) => {
  await create(
    page,
    'League Cup',
    ['Alpha, DE', 'Beta, US', 'Gamma, SE', 'Delta, KR'].join('\n'),
    /Liga \/ Round Robin/,
  );

  // Four teams play six fixtures, numbered through.
  await expect(page.getByRole('button', { name: /· Spiel 1$/ })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /· Spiel 6$/ })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /· Spiel 7$/ })).toHaveCount(0);

  // Visible on the row, not only to a screen reader.
  await expect(page.getByText('Spiel 1', { exact: true })).toBeVisible();
});
