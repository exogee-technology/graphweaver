import { test, expect } from '@playwright/test';
import { config } from '../../../config';

test('should allow a successful api key creation', async ({ page }) => {
	await page.goto(config.adminUiUrl);

	// login
	await page.getByPlaceholder('Username').click();
	await page.getByPlaceholder('Username').fill('darth');
	await page.getByPlaceholder('Password').click();
	await page.getByPlaceholder('Password').fill('deathstar123');
	await page.getByRole('button', { name: 'Login' }).click();

	// Close the welcome page
	await page.getByRole('link', { name: 'Get started!' }).click();

	// navigate to the grid page
	await page.getByRole('link', { name: 'mikro-orm-my-sql' }).click();
	await page.getByRole('link', { name: 'ApiKey' }).click();
	await page.getByRole('link', { name: 'Create New ApiKey' }).click();

	// wait for animation to complete
	await page.waitForTimeout(1000);

	// fill up the page
	await page.getByRole('button', { name: 'Generate Secret and API Key' }).click();

	// Wait for the API key to be generated and visible
	await page.waitForSelector('input#key');

	// Since the input is disabled, we need to get the value attribute instead of using inputValue()
	const apiKey = await page.getAttribute('input#key', 'value');

	// Verify the API key was captured
	expect(apiKey).toBeTruthy();
	if (!apiKey) throw new Error('API key not able to be read from the input.');

	await page.getByTestId('detail-panel-field-roles').getByRole('combobox').click();
	await page.getByRole('option', { name: 'LIGHT_SIDE', exact: true }).click();
	// Multi selects stay open for more choices, so close the list before saving.
	await page.keyboard.press('Escape');

	await page.getByRole('button', { name: 'Save' }).click();

	// post-condition: new record found on the grid page
	await expect(page.getByRole('cell', { name: apiKey, exact: true })).toBeVisible();
});
