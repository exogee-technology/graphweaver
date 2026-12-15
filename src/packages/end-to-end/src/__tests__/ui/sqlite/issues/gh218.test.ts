import { test, expect } from '@playwright/test';
import { config } from '../../../../config';

test('Ensure filtering by multiple items works', async ({ page }) => {
	await page.goto(config.adminUiUrl);
	await page.getByRole('link', { name: 'Album' }).click();

	await page.getByTestId('artist-filter').getByRole('combobox').click();
	await page.getByRole('option', { name: 'AC/DC', exact: true }).click();
	await page.getByTestId('artist-filter').getByRole('combobox').click();
	await page
		.getByRole('option', { name: 'Aaron Copland & London Symphony Orchestra', exact: true })
		.click();

	// Those rows should look like this:
	await expect(page.getByTestId('table').getByRole('row').nth(1)).toContainText(
		'For Those About To Rock We Salute You'
	);
	await expect(page.getByTestId('table').getByRole('row').nth(2)).toContainText(
		'Let There Be Rock'
	);
	await expect(page.getByTestId('table').getByRole('row').nth(3)).toContainText(
		'A Copland Celebration, Vol. I'
	);

	// And there should be exactly 4 rows in the table: one header and 3 data rows. The table only
	// has a footer row while it's loading.
	await expect(page.getByTestId('table').getByRole('row')).toHaveCount(4);
});
