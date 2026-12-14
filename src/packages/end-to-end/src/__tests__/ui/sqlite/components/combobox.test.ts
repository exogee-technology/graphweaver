import { expect, test, type Page } from '@playwright/test';
import { config } from '../../../../config';

const selectedPills = (page: Page, testId: string) =>
	page.getByTestId(testId).locator('.mantine-Pill-label');

test('Check Select field displays a pill for each selected item based on initial values', async ({
	page,
}) => {
	await page.goto(config.adminUiUrl);
	await page.getByRole('link', { name: 'Album' }).click();
	await page.getByRole('cell', { name: 'For Those About To Rock' }).first().click();

	// "For Those About To Rock" has 10 tracks or more, as other tests may have added one.
	await expect(selectedPills(page, 'detail-panel-field-tracks').nth(9)).toBeVisible();
});

test('Check Select field shows the added item after adding it to the selection', async ({
	page,
}) => {
	await page.goto(config.adminUiUrl);
	await page.getByRole('link', { name: 'Album' }).click();
	await page.getByRole('cell', { name: '3', exact: true }).click();
	await expect(selectedPills(page, 'detail-panel-field-tracks')).toHaveCount(3);

	await page.getByTestId('detail-panel-field-tracks').getByRole('combobox').click();
	await page.getByRole('option', { name: '"40"', exact: true }).click();
	await expect(selectedPills(page, 'detail-panel-field-tracks')).toHaveCount(4);
});

test('Check adding additional item to OneToMany field and saving functions as expected', async ({
	page,
}) => {
	await page.goto(config.adminUiUrl);
	await page.getByRole('link', { name: 'Album' }).click();
	await page.getByRole('cell', { name: 'For Those About To Rock We' }).click();
	await expect(selectedPills(page, 'detail-panel-field-tracks')).toHaveCount(10);

	await page.getByTestId('detail-panel-field-tracks').getByRole('combobox').click();
	await page.getByRole('option', { name: '"40"', exact: true }).click();
	await expect(selectedPills(page, 'detail-panel-field-tracks')).toHaveCount(11);
	// Multi selects stay open for more choices, so close the list before saving.
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(
		page.getByText('Item 1 For Those About To Rock We Salute You has been successfully updated.')
	).toBeVisible();
});

test('Should allow selecting and removing an option using the keyboard', async ({ page }) => {
	await page.goto(config.adminUiUrl);
	await page.getByRole('link', { name: 'Employee' }).click();

	const input = page.getByTestId('employee-filter').getByRole('combobox');
	// Focusing opens the list; wait for the options to load before moving through them.
	await input.focus();
	await expect(page.getByRole('option').first()).toBeVisible();
	await input.press('ArrowDown');
	await input.press('ArrowDown');
	await input.press('Enter');
	await expect(selectedPills(page, 'employee-filter')).toHaveText(['IT Manager']);

	// Backspace in an empty search removes the last selected item.
	await input.press('Backspace');
	await expect(selectedPills(page, 'employee-filter')).toHaveCount(0);
});
