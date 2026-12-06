import { expect, test } from '@playwright/test';

test('featured recap reconciles the finish and shares an exact pit cycle', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Gamota Racing' })).toBeVisible();
  const finish = page.getByRole('region', { name: 'Finish reversal' });
  await expect(finish).toContainText('64.312s ahead');
  await expect(finish).toContainText('26.688s behind');
  await expect(finish).toContainText('P6 vs P5');
  await expect(page.locator('.gap-chart canvas')).toBeVisible();

  await page.getByRole('button', { name: /Pit-cycle swing/ }).click();
  await expect(page).toHaveURL(/\/cars\/23\?rival=123&from=19&to=23$/);
  await page.getByRole('button', { name: 'Copy view link' }).click();
  await expect(page.getByText('Link copied')).toBeVisible();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  const restored = await context.newPage();
  await restored.goto(clipboard);
  await expect(restored.locator('.range-heading')).toContainText('Laps 19–23');
  await expect(restored.getByLabel('Compare with')).toHaveValue('123');

  const activity = restored.getByRole('region', { name: 'Car activity by lap' });
  const gamota = activity.getByRole('group', { name: 'Car #23' });
  const muhlner = activity.getByRole('group', { name: 'Car #123' });
  await gamota.getByRole('button', { name: '#23 Pit-in · Lap 19', exact: true }).click();
  await expect(activity.getByRole('status')).toContainText('3:14.197 stationary');
  await muhlner.getByRole('button', { name: '#123 Pit-in · Lap 20', exact: true }).click();
  await expect(activity.getByRole('status')).toContainText('Stationary time unavailable');
  await gamota.getByRole('button', { name: '#23 Driver change · Lap 20', exact: true }).press('Enter');
  await expect(activity.getByRole('status')).toContainText('Antal Zsigo → David Jahn');

  await restored.getByText('Lap-by-lap timing').click();
  const lap20 = restored.getByRole('row').filter({ has: restored.getByRole('rowheader', { name: '20', exact: true }) });
  await expect(lap20).toContainText('189.063s behind');
  await expect(lap20).toContainText('David Jahn');
  await expect(lap20).toContainText('duration unavailable');
  await restored.getByRole('button', { name: 'Full race' }).click();
  await expect(restored.locator('.range-heading')).toContainText('Laps 1–27');
  await expect(restored.getByRole('link', { name: 'Official classification' })).toHaveAttribute('href', /^https:\/\/teilnehmer\.vln\.de\//);
  expect(errors).toEqual([]);
});

test('keyboard search finds numbered cars, drivers and accented teams', async ({ page }) => {
  await page.goto('/');
  const choose = page.getByRole('button', { name: 'Choose car' });
  await choose.focus();
  await choose.press('Enter');
  const search = page.getByRole('searchbox', { name: 'Find a car' });
  await expect(search).toBeFocused();
  await expect(page.locator('.picker-option')).toHaveCount(8);
  for (const query of ['#23', 'Gamota', 'Zsigo']) {
    await search.fill(query);
    await expect(page.locator('.picker-option').filter({ hasText: 'Gamota Racing' })).toBeVisible();
  }
  await search.fill('Muhlner');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/cars\/123$/);
  await expect(page.getByRole('heading', { name: 'Mühlner Motorsport' })).toBeVisible();
  await expect(choose).toBeFocused();
  await expect(choose).toHaveAttribute('aria-expanded', 'false');

  await choose.click();
  await search.fill('37');
  await search.press('Enter');
  await expect(page.getByRole('heading', { name: 'PROsport racing' })).toBeVisible();
  await expect(page.locator('.hero-stats')).toContainText('DNF');
  await expect(page.getByText('No rival met the fight threshold.', { exact: false })).toBeVisible();
  await choose.click();
  await search.fill('14');
  await search.press('Enter');
  await expect(page.getByText('2 laps down')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'PROsport racing' })).toBeVisible();
});

test('a fight card keeps the full duel visible and highlights its span on phones', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/races/nls-2026-08/cars/35');
  const fight = page.getByRole('button', { name: /Car Collection Motorsport/ });
  await fight.click();
  await expect(fight).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.range-heading')).toContainText('Laps 1–27');
  await expect(page.locator('.chart-legend')).toContainText('Fight span · Laps 1–5');
  await expect(page.getByLabel('Compare with')).toHaveValue('22');
  const chart = page.locator('.gap-chart');
  await expect(chart).toBeVisible();
  const bounds = await chart.boundingBox();
  expect(bounds?.width).toBeGreaterThan(300);
  await page.getByRole('button', { name: 'Replay duel' }).click();
  await expect(page.getByRole('slider', { name: 'Replay lap' })).toHaveAttribute('max', '27');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('duel replay follows the selected laps and reveals the penalty at the finish', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.install();
  await page.goto('/races/nls-2026-08/cars/23?rival=123&from=19&to=23');
  const replay = page.getByRole('region', { name: 'Duel replay' });
  const currentLap = replay.getByRole('group', { name: 'Current replay lap' });
  const slider = replay.getByRole('slider', { name: 'Replay lap' });
  const activity = page.getByRole('region', { name: 'Car activity by lap' });
  const futurePit = activity.getByRole('button', { name: '#123 Pit-in · Lap 20', exact: true });

  await page.getByRole('button', { name: 'Replay duel' }).click();
  await expect(slider).toHaveValue('19');
  await expect(currentLap).toContainText('20.655s ahead');
  await expect(futurePit).toHaveCount(0);
  await replay.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.clock.runFor(1_500);
  await expect(slider).toHaveValue('19');

  await replay.getByLabel('Playback speed').selectOption('2');
  await replay.getByRole('button', { name: 'Play', exact: true }).click();
  await page.clock.runFor(760);
  await expect(slider).toHaveValue('20');
  await expect(currentLap).toContainText('189.063s behind');
  await expect(currentLap).toContainText('Antal Zsigo → David Jahn');
  await expect(currentLap).toContainText('Stationary time unavailable');
  await expect(futurePit).toBeVisible();
  await slider.press('End');
  await expect(currentLap).toContainText('41.378s ahead');
  await expect(replay.getByRole('region', { name: 'Replay outcome' })).toHaveCount(0);
  await expect(replay.getByRole('button', { name: 'Replay', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Full race' }).click();
  await expect(replay).toHaveCount(0);
  await page.getByRole('button', { name: 'Replay duel' }).click();
  await slider.press('End');
  await expect(currentLap).toContainText('64.312s ahead');
  await expect(replay.getByRole('region', { name: 'Replay outcome' })).toContainText('26.688s behind');
  await expect(replay.getByRole('region', { name: 'Replay outcome' })).toContainText('Penalty changed the result');
  await page.getByRole('button', { name: 'Exit replay' }).click();
  await expect(replay).toHaveCount(0);
  await expect(activity.getByRole('button', { name: '#123 Pit-in · Lap 20', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
