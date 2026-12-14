import { test, expect } from '@playwright/test';
import { config } from '../../../config';

test('Detail Panel - should allow deselecting of an entity in a one to many relationship field', async ({
	page,
}) => {
	await page.goto(config.adminUiUrl);

	await page.getByTestId('Invoice-entity-link').click();
	await page.getByRole('cell', { name: '1', exact: true }).click();

	const invoiceLines = page.getByTestId('detail-panel-field-invoiceLines');
	const pills = invoiceLines.locator('.mantine-Pill-label');

	// We should begin in this state
	await expect(pills).toHaveCount(2);
	await expect(invoiceLines).toContainText('2');

	// Choosing a selected option again deselects it.
	await invoiceLines.getByRole('combobox').click();
	await page.getByRole('option', { name: '2', exact: true }).click();

	await expect(pills).toHaveText(['1']);
});

test('Filter - should be able to interact with and select options using the keyboard', async ({
	page,
}) => {
	await page.goto(config.adminUiUrl);
	await page.getByTestId('Album-entity-link').click();

	const input = page.getByTestId('artist-filter').getByRole('combobox');

	// Focusing opens the list; wait for the options to load before moving through them.
	await input.focus();
	await expect(page.getByRole('option').first()).toBeVisible();

	// Go down to the third option and select it
	await input.press('ArrowDown');
	await input.press('ArrowDown');
	await input.press('ArrowDown');
	await input.press('Enter');
	await expect(page.getByTestId('artist-filter').locator('.mantine-Pill-label')).toHaveText([/^A/]);
});

test('Filter - should be able to deselect options using the keyboard', async ({ page }) => {
	await page.goto(config.adminUiUrl);
	await page.getByTestId('Album-entity-link').click();

	const input = page.getByTestId('artist-filter').getByRole('combobox');
	const pills = page.getByTestId('artist-filter').locator('.mantine-Pill-label');

	await input.click();
	await page.getByRole('option', { name: 'AC/DC' }).click();
	await expect(pills).toHaveText(['AC/DC']);

	// Backspace in an empty search removes the last selected item.
	await input.press('Backspace');
	await expect(pills).toHaveCount(0);
});
