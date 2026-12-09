import { expect, test } from '@playwright/test';

test('featured recap reconciles the finish and shares an exact pit cycle', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/races/nls-2026-08/cars/23');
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
  await page.goto('/races/nls-2026-08/cars/23');
  const choose = page.getByRole('button', { name: 'Choose car' });
  await choose.focus();
  await choose.press('Enter');
  const search = page.getByRole('searchbox', { name: 'Find a car' });
  await expect(search).toBeFocused();
  await expect(page.locator('.picker-option')).toHaveCount(76);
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
  await search.fill('#37 PROsport');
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

test('the landing page links to both seasons and both featured duels', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/The Ring\.\s*Lap by lap\./i);
  await page.getByRole('link', { name: 'Explore seasons' }).click();
  await expect(page).toHaveURL('/#seasons');
  await page.getByRole('link', { name: 'View 2027 calendar' }).click();
  await expect(page.getByRole('heading', { name: '2027 Season' })).toBeVisible();
  await expect(page.getByText('Provisional date')).toHaveCount(8);
  await page.getByRole('link', { name: '2026 season', exact: true }).click();
  await expect(page.getByRole('heading', { name: '2026 Season' })).toBeVisible();
  await page.getByRole('link', { name: 'Seasons', exact: true }).click();
  await expect(page).toHaveURL('/#seasons');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.getByRole('link', { name: 'Ring Replay home' }).click();
  await expect(page).toHaveURL('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(page.getByRole('heading', { name: '#80 RAVENOL vs. #3 Verstappen' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Replay laps 1–132' })).toHaveAttribute(
    'href', '/races/n24-2026/cars/80?rival=3&from=1&to=132',
  );
  await page.getByRole('link', { name: 'Watch the 24h duel' }).click();
  await expect(page).toHaveURL('/races/n24-2026/cars/80?rival=3&from=1&to=132');
  await expect(page.getByRole('heading', { name: /Mercedes-AMG Team RAVENOL/ })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Compare with' })).toHaveValue('3');
  await expect(page.locator('.gap-chart canvas')).toBeVisible();
  await page.goBack();
  await page.getByRole('link', { name: 'Replay the NLS 8 duel' }).click();
  await expect(page).toHaveURL('/races/nls-2026-08/cars/23?rival=123&from=19&to=23');
  await expect(page.getByRole('heading', { name: 'Gamota Racing' })).toBeVisible();
});

test('the 24h chart keeps the battle readable when late gaps spike', async ({ page }) => {
  await page.goto('/races/n24-2026/cars/80?rival=3');
  await expect(page.getByText(/Triangles mark 2 gaps outside/)).toBeVisible();
  await page.getByRole('button', { name: 'Show full scale' }).click();
  await expect(page.getByText('Showing all gap values.')).toBeVisible();
  await page.getByRole('button', { name: 'Focus on the battle' }).click();
  await expect(page.getByText(/Triangles mark 2 gaps outside/)).toBeVisible();
});

test('season calendar opens a race, filters the race field, and finds a car recap', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?year=2026');
  await expect(page.getByRole('heading', { name: '2026 Season' })).toBeVisible();
  await expect(page.locator('.round-card')).toHaveCount(10);
  await expect(page.locator('a.round-card-link')).toHaveCount(8);
  await expect(page.getByText('Cancelled before the start')).toBeVisible();
  await expect(page.getByText('Abandoned · No official result')).toBeVisible();
  await page.getByRole('link', { name: /NLS 2 .*Barbarossapreis/ }).click();
  await expect(page).toHaveURL('/races/nls-2026-02');
  await expect(page.getByRole('heading', { name: 'Race field' })).toBeVisible();
  await expect(page.locator('.race-entry')).toHaveCount(74);
  await page.getByRole('button', { name: 'SP9 Pro', exact: true }).click();
  await expect(page.locator('.race-entry')).toHaveCount(15);
  await page.getByRole('searchbox', { name: 'Find a team, car, or driver' }).fill('Verstappen');
  await expect(page.locator('.race-entry')).toHaveCount(1);
  await page.getByRole('link', { name: /DSQ.*Verstappen Racing/ }).click();
  await expect(page).toHaveURL('/races/nls-2026-02/cars/3');
  await expect(page.getByRole('heading', { name: 'Mercedes-AMG Team Verstappen Racing' })).toBeVisible();
  await expect(page.locator('.gap-chart canvas')).toBeVisible();
  await page.getByRole('combobox', { name: 'Race', exact: true }).selectOption('nls-2026-10');
  await expect(page).toHaveURL('/races/nls-2026-10');
  await expect(page.getByRole('heading', { name: '2. NLS Sportwarte-Trophy' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('season search finds races and car recaps across the season', async ({ page }) => {
  await page.goto('/?year=2026');
  const search = page.getByRole('searchbox', { name: 'Search the season' });
  const cars = page.getByRole('list', { name: 'Matching car recaps' });

  await search.fill('NLS8');
  await expect(page.locator('.round-card')).toHaveCount(1);
  await expect(page.getByRole('link', { name: /NLS 8.*Reinoldus/ })).toHaveAttribute('href', '/races/nls-2026-08');

  await search.fill('#23');
  await expect(cars.getByRole('link')).toHaveCount(8);
  await expect(cars).not.toContainText('#123');

  await search.fill('Muhlner');
  await expect(cars.getByRole('link', { name: /#123 Mühlner Motorsport.*NLS 8/ })).toBeVisible();
  await search.fill('Antal Zsigo');
  await expect(cars.getByRole('link', { name: /#23 Gamota Racing.*NLS 8/ })).toBeVisible();
  await cars.getByRole('link', { name: /#23 Gamota Racing.*NLS 8/ }).click();
  await expect(page).toHaveURL('/races/nls-2026-08/cars/23');
  await page.goBack();
  await expect(search).toHaveValue('Antal Zsigo');

  await search.fill('no matching entrant');
  await expect(page.getByRole('status')).toContainText('No races or entries match');
  await search.clear();
  await expect(page.locator('.round-card')).toHaveCount(10);
});

test('driver search finds an accented name and opens entries across races', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('link', { name: 'Drivers', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search drivers' }).fill('muller tobias');
  await page.getByRole('link', { name: /Tobias Müller.*8 races/ }).click();
  await expect(page.getByRole('heading', { name: 'Tobias Müller', exact: true })).toBeVisible();
  const entries = page.getByRole('list', { name: 'Race entries' });
  await expect(entries.getByRole('link')).toHaveCount(8);
  await expect(entries.getByRole('link', { name: /NLS 8/ })).toHaveAttribute('href', '/races/nls-2026-08/cars/48');
  await entries.getByRole('link', { name: /Nürburgring 24h/ }).click();
  await expect(page).toHaveURL('/races/n24-2026/cars/48');
  await expect(page.locator('.hero-drivers').getByRole('link', { name: 'Tobias Müller' })).toBeVisible();
  await page.goBack();
  await page.getByRole('link', { name: '← Drivers' }).click();
  await expect(page.getByRole('searchbox', { name: 'Search drivers' })).toHaveValue('muller tobias');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('the 24-hour race is a separate event with full-distance timing and lap ranges', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?year=2026');
  await page.getByRole('link', { name: /54th ADAC RAVENOL 24 Hours of Nürburgring/ }).click();
  await expect(page).toHaveURL('/races/n24-2026');
  await expect(page.locator('.race-entry')).toHaveCount(93);
  await page.getByRole('link', { name: 'Race analysis', exact: true }).click();
  await expect(page.getByRole('slider', { name: 'Leader chart lap' })).toHaveAttribute('max', '156');
  await expect(page.getByRole('row').filter({ hasText: 'Red Bull Team ABT' }).filter({ hasText: 'DSQ' })).toBeVisible();
  await page.getByRole('link', { name: /SP9 WINNER.*Mercedes-AMG Team RAVENOL/ }).click();
  await expect(page).toHaveURL('/races/n24-2026/cars/80');
  const range = page.getByRole('combobox', { name: 'Lap range' });
  await expect(range.locator('option:checked')).toHaveText('Full race · Laps 1–156');
  await range.selectOption('121-156');
  await expect(page).toHaveURL(/\/cars\/80\?rival=34&from=121&to=156$/);
  await page.getByRole('button', { name: 'Replay duel' }).click();
  const replay = page.getByRole('region', { name: 'Duel replay' });
  await replay.getByRole('slider', { name: 'Replay lap' }).press('End');
  await expect(replay.getByRole('region', { name: 'Replay outcome' })).toContainText('148.750s ahead');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('race analysis filters the field and connects stint selection to lap pace', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/races/nls-2026-08');
  await page.getByRole('link', { name: 'Race analysis', exact: true }).click();
  await expect(page).toHaveURL('/races/nls-2026-08/analysis');
  await expect(page.locator('.race-lap-plot-gap canvas')).toBeVisible();
  await page.getByRole('button', { name: 'SP9 Pro-Am', exact: true }).click();
  const slider = page.getByRole('slider', { name: 'Leader chart lap' });
  const snapshot = page.getByLabel('Gaps at selected lap');
  await expect(snapshot).toContainText('#23 Gamota Racing');
  await slider.press('End');
  await expect(snapshot).toContainText('#48 48 LOSCH Motorsport');
  await page.getByText('Cars on chart').click();
  await page.getByRole('checkbox', { name: '#23', exact: true }).check();
  await expect(snapshot).toContainText('+188.000s');
  const stint = page.getByRole('button', { name: '#23 Antal Zsigo · Laps 16–19' });
  await stint.click();
  await expect(stint).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('combobox', { name: 'Lap pace car' })).toHaveValue('23');
  await expect(page.getByRole('region', { name: 'Lap pace', exact: true })).toContainText('3:14.197 stationary');
  await expect(page.locator('.race-lap-plot-pace canvas')).toBeVisible();
  const row = page.getByRole('row').filter({ has: page.getByRole('link', { name: '#23 Gamota Racing' }) });
  await expect(row).toContainText('P6');
  await expect(row).toContainText('279.000s');
  await expect(row).toContainText('91s penalty included');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(errors).toEqual([]);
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

test('24h recap track map shows sector pace and follows the replay', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/races/n24-2026/cars/80?rival=54&from=1&to=2');
  const map = page.getByRole('region', { name: 'Track map' });
  await expect(map.getByRole('img')).toBeVisible();

  const mapLap = map.getByRole('slider', { name: 'Track map lap' });
  await mapLap.press('End');
  await map.getByRole('button', { name: /Sector 2, #80 faster/ }).press('Enter');
  await expect(map).toContainText('Lap 2 · #80 faster by 1.111s');
  await expect(map).toContainText('0.997s ahead');

  await page.getByRole('button', { name: 'Replay duel' }).click();
  await expect(mapLap).toBeDisabled();
  await expect(mapLap).toHaveValue('2');
  await expect(map).toContainText('Following replay');

  await expect(map.getByRole('button', { name: 'Pass hotspots' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('24h race analysis has field hotspots and theoretical laps for every entry', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/races/n24-2026/analysis');
  const map = page.getByRole('region', { name: 'Pass hotspots' });
  await expect(map.getByRole('img')).toBeVisible();
  await map.getByLabel('Car', { exact: true }).selectOption('80');
  await map.getByLabel('From lap').fill('2');
  await map.getByLabel('To lap').fill('2');
  await map.getByRole('button', { name: 'Sector 2, 1 order change' }).click();
  const moves = map.getByRole('region', { name: 'Sector order changes' });
  await expect(moves).toContainText('#80 moved ahead of #54');
  await expect(moves).toContainText('0.114s behind → 0.997s ahead');
  await map.getByLabel('From lap').fill('3');
  await expect(map.getByText('Choose an ordered lap range', { exact: false })).toBeVisible();

  const classification = page.getByRole('region', { name: 'Race classification table' });
  await expect(classification.getByRole('columnheader', { name: 'Theoretical best lap' })).toBeVisible();
  const times = classification.locator('tbody tr td:last-child');
  await expect(times).toHaveCount(41);
  await expect(times.filter({ hasText: /^[0-9]:[0-9]{2}\.[0-9]{3}$/ })).toHaveCount(41);

  const pace = page.getByRole('region', { name: 'Lap pace', exact: true });
  await pace.getByLabel('Lap pace car').selectOption('80');
  await pace.getByText('Theoretical best lap').click();
  await expect(pace).toContainText('8:07.315');
  await expect(pace).toContainText('0:39.836 · Lap 105');

  await map.getByRole('button', { name: 'Best sectors', exact: true }).click();
  const records = page.getByRole('region', { name: 'Best sectors' });
  const mapCar = records.getByRole('combobox', { name: 'Theoretical lap car' });
  await expect(mapCar).toHaveValue('80');
  const fieldBest = records.locator('.track-theoretical div').filter({ hasText: 'Field theoretical best' });
  await expect(fieldBest).toContainText('8:04.051');
  await records.getByRole('button', { name: 'Sector 1, #84 fastest · 0:39.522' }).click();
  await expect(records).toContainText('#84 Red Bull Team ABT');
  await expect(records).toContainText('0:39.522 · Lap 69');
  await expect(records).toContainText('0:39.836 · Lap 105');
  await expect(records).toContainText('+0.314s to fastest');
  await mapCar.selectOption('54');
  await expect(pace.getByLabel('Lap pace car')).toHaveValue('54');
  await expect(records).toContainText('0:40.255 · Lap 68');
  await expect(fieldBest).toContainText('8:04.051');

  await page.getByRole('group', { name: 'Analysis class' }).getByRole('button', { name: 'SP9 Pro-Am', exact: true }).click();
  await expect(records.getByRole('button', { name: 'Sector 1, #86 fastest · 0:40.135' })).toBeVisible();
  await expect(fieldBest).toContainText('8:10.639');
  await expect(mapCar.locator('option[value="80"]')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('NLS uses the official five splits and the Qualifier uses the nine-sector layout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/races/nls-2026-08/cars/23?rival=123&from=2&to=2');
  const duel = page.getByRole('region', { name: 'Track map' });
  await expect(duel.getByRole('img', { name: 'Nürburgring NLS circuit showing 5 timed sectors' })).toBeVisible();
  await expect(duel).toContainText('Approximate sector boundaries');
  await duel.getByRole('button', { name: 'Sector 2, #23 faster by 0.812s' }).click();
  await expect(duel).toContainText('1:03.165');
  await expect(duel).toContainText('1:03.977');

  await page.goto('/races/nls-2026-08/analysis');
  const hotspots = page.getByRole('region', { name: 'Pass hotspots' });
  await hotspots.getByLabel('Car', { exact: true }).selectOption('23');
  await hotspots.getByLabel('From lap').fill('3');
  await hotspots.getByLabel('To lap').fill('3');
  await hotspots.getByRole('button', { name: 'Sector 5, 1 order change' }).click();
  await expect(hotspots).toContainText('#23 moved ahead of #77');
  await hotspots.getByRole('button', { name: 'Best sectors' }).click();
  const best = page.getByRole('region', { name: 'Best sectors' });
  await expect(best.locator('.track-theoretical')).toContainText('7:53.403');
  await expect(page.getByRole('region', { name: 'Race classification table' }).getByRole('row', { name: /Gamota Racing/ })).toContainText('7:56.876');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.goto('/races/nls-2026-05/analysis');
  const qualifier = page.getByRole('region', { name: 'Pass hotspots' });
  await expect(qualifier.getByRole('img', { name: 'Nürburgring 24h circuit showing 9 timed sectors' })).toBeVisible();
  await expect(qualifier).toContainText('25.378 km');
});

test('CUP2 standings, timing and driver search share the new entries', async ({ page }) => {
  await page.goto('/races/nls-2026-08');
  await page.getByRole('button', { name: 'CUP2', exact: true }).click();
  await expect(page.locator('.race-entry')).toHaveCount(12);
  await page.getByRole('link', { name: 'Race analysis', exact: true }).click();
  await page.getByRole('button', { name: 'CUP2', exact: true }).click();
  await expect(page.locator('.race-lap-plot-gap canvas')).toBeVisible();
  const classification = page.getByRole('region', { name: 'Race classification table' });
  await classification.getByRole('link', { name: /#900 BLACK FALCON/ }).click();
  await expect(page.locator('.gap-chart canvas')).toBeVisible();
  await page.locator('.hero-drivers').getByRole('link', { name: 'Alexander Hardt' }).click();
  await page.getByRole('link', { name: /Alexander Hardt.*races/ }).click();
  const entries = page.getByRole('list', { name: 'Race entries' });
  await expect(entries).toContainText('Nürburgring 24h');
  await expect(entries).toContainText('CUP2');
});
