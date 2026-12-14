import { expect, test, type Page } from '@playwright/test';

// The same demo page is rendered under each provider a consumer might use.
const providers = [
	{ name: 'GraphweaverUIProvider', path: '/' },
	{ name: 'plain MantineProvider', path: '/?provider=mantine' },
];

const collectConsoleProblems = (page: Page) => {
	const problems: string[] = [];
	page.on('console', (message) => {
		if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text());
	});
	page.on('pageerror', (error) => problems.push(error.message));
	return problems;
};

for (const provider of providers) {
	test.describe(provider.name, () => {
		let problems: string[];

		test.beforeEach(async ({ page }) => {
			problems = collectConsoleProblems(page);
			await page.goto(provider.path);
			await page.getByRole('heading', { level: 1 }).waitFor();
		});

		test.afterEach(() => {
			expect(problems).toEqual([]);
		});

		test('applies the Graphweaver theme', async ({ page }) => {
			await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(16, 10, 28)');
			const primary = await page.evaluate(() =>
				getComputedStyle(document.documentElement).getPropertyValue('--gw-primary-color')
			);
			expect(primary).toBe('#7038c2');
		});

		test('renders Button with href as a link', async ({ page }) => {
			await expect(page.getByRole('link', { name: 'Button with href' })).toHaveAttribute(
				'href',
				'#linked'
			);
		});

		test('pages, searches and selects in the async ComboBox', async ({ page }) => {
			const owner = page.getByTestId('owner-combobox').getByRole('combobox');
			await owner.click();
			await expect(page.getByRole('option')).toHaveCount(20);

			await page.getByRole('option', { name: 'Person 20', exact: true }).scrollIntoViewIfNeeded();
			await expect(page.getByRole('option')).toHaveCount(40);

			await owner.fill('Person 15');
			await expect(page.getByRole('option')).toHaveCount(11);
			await page.getByRole('option', { name: 'Person 150', exact: true }).click();
			await expect(owner).toHaveValue('Person 150');
		});

		test('selects several options in the multi ComboBox', async ({ page }) => {
			await page.getByTestId('tags-combobox').click();
			await page.getByRole('option', { name: 'Person 2', exact: true }).click();
			await page.getByRole('option', { name: 'Person 3', exact: true }).click();
			await page.keyboard.press('Escape');
			await expect(page.locator('.mantine-Pill-label')).toHaveText(['Person 2', 'Person 3']);
		});

		test('opens the date range calendar', async ({ page }) => {
			await page.getByText('Pick dates', { exact: true }).click();
			await expect(page.locator('.mantine-DatePickerInput-day').first()).toBeVisible();
		});

		test('opens and closes the modal', async ({ page }) => {
			await page.getByRole('button', { name: 'Open modal' }).click();
			await expect(page.getByRole('dialog', { name: 'Delete entity' })).toBeVisible();
			await page.getByRole('button', { name: 'Cancel' }).click();
			await expect(page.getByRole('dialog', { name: 'Delete entity' })).toBeHidden();
		});

		test('shows notifications', async ({ page }) => {
			await page.getByRole('button', { name: 'Notify error' }).click();
			await expect(page.getByText('Something went wrong')).toBeVisible();
		});
	});
}
