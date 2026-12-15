import { expect, test } from '@playwright/test';

import { config } from '../../../config';

test('Ensure people can be listed and that they have vehicles', async ({ page }) => {
	await page.goto(config.adminUiUrl);
	await page.getByTestId('Person-entity-link').click();
	await expect(page.locator('tbody')).toContainText('Luke Skywalker');
	await expect(page.locator('tbody')).toContainText('19BBY');
	await expect(page.locator('tbody')).toContainText('Snowspeeder, Imperial Speeder Bike');
	await page.getByRole('cell', { name: 'Leia Organa' }).click();
	await expect(page.getByTestId('detail-panel-field-vehicles')).toContainText(
		'vehiclesImperial Speeder Bike'
	);
});

test('Ensure vehicles can be listed and that they have pilots', async ({ page }) => {
	await page.goto(config.adminUiUrl);
	await page.getByTestId('Vehicle-entity-link').click();
	await expect(page.locator('tbody')).toContainText('Sand Crawler');
	await expect(page.locator('tbody')).toContainText('Snowspeeder');
	await expect(page.locator('tbody')).toContainText('Luke Skywalker, Wedge Antilles');
	await page.getByRole('cell', { name: 'Incom corporation', exact: true }).click();
	await expect(page.getByTestId('detail-panel-field-pilots')).toContainText(
		'pilotsLuke SkywalkerWedge Antilles'
	);
	await page.keyboard.press('Escape');
	await page.getByRole('cell', { name: 'AT-ST' }).click();
	await expect(page.getByTestId('detail-panel-field-pilots')).toContainText('pilotsChewbacca');
});

test('Ensure clicking another row while the detail panel closes opens that row', async ({
	page,
}) => {
	await page.goto(`${config.adminUiUrl}/Vehicle/14`);
	await expect(page.getByTestId('detail-panel-field-pilots')).toContainText(
		'pilotsLuke SkywalkerWedge Antilles'
	);

	// Click the next row before the drawer has finished sliding out.
	const atSt = page.getByRole('cell', { name: 'AT-ST' });
	const box = await atSt.boundingBox();
	if (!box) throw new Error('AT-ST row is not visible.');
	await page.keyboard.press('Escape');
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

	await expect(page.getByTestId('detail-panel-field-pilots')).toContainText('pilotsChewbacca');

	// The closing drawer briefly shows the new row too, so make sure it is still open once the
	// slide-out would have finished, rather than navigating back to the list.
	await page.waitForTimeout(500);
	await expect(page).toHaveURL(/\/Vehicle\/19(\?|$)/);
	await expect(page.getByTestId('detail-panel-field-pilots')).toContainText('pilotsChewbacca');
});

test('Ensure people can be filtered', async ({ page }) => {
	await page.goto(config.adminUiUrl);
	await page.getByTestId('Person-entity-link').click();
	await page.getByTestId('url-filter').getByRole('combobox').click();
	await page.getByRole('option', { name: '4', exact: true }).click();
	await page.waitForURL((url) => url.toString().includes('filters=eyJ1cmxfaW4iOlsiNCJdfQ%3D%3D'));
	await page.getByTestId('spinner').waitFor({ state: 'hidden' });

	// Only Darth Vader should be showing.
	await expect(page.getByTestId('table').locator('tbody').locator('tr')).toHaveCount(1);
	await expect(page.getByTestId('table').locator('tbody').locator('tr').nth(0)).toHaveText(
		'4Darth Vader202136none41.9BBY'
	);

	await page.getByTestId('url-filter').getByRole('combobox').click();
	await page.getByRole('option', { name: '2', exact: true }).click();
	await page.waitForURL((url) => url.toString().includes('filters=eyJ1cmxfaW4iOlsiNCIsIjIiXX0%3D'));
	await page.getByTestId('spinner').waitFor({ state: 'hidden' });

	// Now Darth Vader and C-3PO should be showing.
	await expect(page.getByTestId('table').locator('tbody').locator('tr')).toHaveCount(2);
	await expect(page.getByTestId('table').locator('tbody').locator('tr').nth(0)).toHaveText(
		'2C-3PO16775n/a112BBY'
	);
	await expect(page.getByTestId('table').locator('tbody').locator('tr').nth(1)).toHaveText(
		'4Darth Vader202136none41.9BBY'
	);

	// Clear the filters, and we should be back to everyone.
	await page.getByRole('button', { name: 'Clear Filters' }).click();
	await page.waitForURL((url) => !url.toString().includes('filters'));
	await page.getByTestId('spinner').waitFor({ state: 'hidden' });
	await expect(page.getByTestId('table').locator('tbody').locator('tr')).toHaveCount(50);
});

test('Ensure vehicles can be filtered', async ({ page }) => {
	await page.goto(config.adminUiUrl);
	await page.getByTestId('Vehicle-entity-link').click();
	await page.getByTestId('url-filter').getByRole('combobox').click();
	await page.getByRole('option', { name: '4', exact: true }).click();
	await page.waitForURL((url) => url.toString().includes('filters=eyJ1cmxfaW4iOlsiNCJdfQ%3D%3D'));
	await page.getByTestId('spinner').waitFor({ state: 'hidden' });

	// Only the Sand Crawler should be showing.
	await expect(page.getByTestId('table').locator('tbody').locator('tr')).toHaveCount(1);
	await expect(page.getByTestId('table').locator('tbody').locator('tr').nth(0)).toHaveText(
		'4Sand CrawlerDigger CrawlerCorellia Mining Corporation15000036.8 4630'
	);

	await page.getByTestId('url-filter').getByRole('combobox').click();
	await page.getByRole('option', { name: '14', exact: true }).click();
	await page.waitForURL((url) => url.toString().includes('filters=eyJ1cmxfaW4iOlsiNCIsIjE0Il19'));
	await page.getByTestId('spinner').waitFor({ state: 'hidden' });

	// Now Sand Crawler and Snowspeeder should be showing.
	await expect(page.getByTestId('table').locator('tbody').locator('tr')).toHaveCount(2);
	await expect(page.getByTestId('table').locator('tbody').locator('tr').nth(0)).toHaveText(
		'4Sand CrawlerDigger CrawlerCorellia Mining Corporation15000036.8 4630'
	);
	await expect(page.getByTestId('table').locator('tbody').locator('tr').nth(1)).toHaveText(
		'14Snowspeedert-47 airspeederIncom corporationunknown4.520Luke Skywalker, Wedge Antilles'
	);

	// Clear the filters, and we should be back to all vehicles.
	await page.getByRole('button', { name: 'Clear Filters' }).click();
	await page.waitForURL((url) => !url.toString().includes('filters'));
	await page.getByTestId('spinner').waitFor({ state: 'hidden' });
	await expect(page.getByTestId('table').locator('tbody').locator('tr')).toHaveCount(39);
});
