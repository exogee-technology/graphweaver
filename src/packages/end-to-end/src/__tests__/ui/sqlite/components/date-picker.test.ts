import { expect, test, type Page } from '@playwright/test';
import { config } from '../../../../config';

const invoiceAdminUrl = `${config.adminUiUrl}/Invoice`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Navigates the open calendar from the current month back to the given month in the 2000s. */
const goToMonth = async (page: Page, year: number, monthIndex: number) => {
	await page.getByRole('button', { name: 'Change month' }).click();
	await page.getByRole('button', { name: 'Change year' }).click();
	// From the current decade (2020s), back to the 2000s.
	await page.getByRole('button', { name: 'Previous decade' }).click();
	await page.getByRole('button', { name: 'Previous decade' }).click();
	await page.getByRole('button', { name: String(year), exact: true }).click();
	await page.getByRole('button', { name: MONTHS[monthIndex], exact: true }).click();
};

const day = (page: Page, label: string) => page.getByRole('button', { name: label, exact: true });

const typeTime = async (page: Page, prefix: 'From' | 'To', [hours, minutes, seconds]: string[]) => {
	for (const [unit, value] of [
		['hours', hours],
		['minutes', minutes],
		['seconds', seconds],
	]) {
		const input = page.getByLabel(`${prefix} ${unit}`);
		await input.click();
		await input.pressSequentially(value);
	}
};

// The picker's input is a button; once a value is set the field also has a clear button after it.
const invoiceDateFilter = (page: Page) =>
	page.getByTestId('invoiceDate-filter').getByRole('button').first();

[
	{
		timezoneId: 'America/New_York',
		from: { year: 2009, month: 9, label: '1 October 2009' },
		to: { label: '1 November 2009', nextMonth: true },
		expectedCount: 7,
	},
	{
		timezoneId: 'Australia/Sydney',
		from: { year: 2009, month: 0, label: '10 January 2009' },
		to: { label: '11 January 2009', nextMonth: false },
		expectedCount: 1,
	},
].forEach(({ timezoneId, from, to, expectedCount }) => {
	// The describe block stops test.use from affecting the rest of the tests in the file
	test.describe(`Date picker tests: ${timezoneId}`, () => {
		test.use({ timezoneId });
		test(`Filters by a date range picked in the calendar (${timezoneId})`, async ({ page }) => {
			await page.goto(invoiceAdminUrl);

			await invoiceDateFilter(page).click();
			await goToMonth(page, from.year, from.month);
			await day(page, from.label).click();
			if (to.nextMonth) await page.getByRole('button', { name: 'Next month' }).click();
			await day(page, to.label).click();
			await page.keyboard.press('Escape');

			// Account for the header row. The table only has a footer row while it's loading.
			await expect(page.getByRole('table').getByRole('row')).toHaveCount(expectedCount + 1);

			// Reopening shows the chosen range.
			await invoiceDateFilter(page).click();
			await expect(day(page, to.label)).toHaveAttribute('data-selected', 'true');
		});
	});
});

test.describe('Date picker with time', () => {
	// The date range in this test covers the switch between AEST and AEDT,
	// which was causing a bug in development
	test.use({ timezoneId: 'Australia/Sydney', locale: 'en-AU' });
	test('Times chosen in the picker are applied and kept', async ({ page }) => {
		await page.goto(invoiceAdminUrl);

		await invoiceDateFilter(page).click();
		await page.getByRole('button', { name: 'Change month' }).click();
		await page.getByRole('button', { name: 'Change year' }).click();
		await page.getByRole('button', { name: '2025', exact: true }).click();
		await page.getByRole('button', { name: 'Apr', exact: true }).click();
		await day(page, '4 April 2025').click();
		await day(page, '6 April 2025').click();

		await typeTime(page, 'From', ['10', '30', '00']);
		await typeTime(page, 'To', ['22', '20', '00']);
		await page.keyboard.press('Escape');

		await expect(invoiceDateFilter(page)).toHaveText('04/04/2025 10:30:00 – 06/04/2025 22:20:00');

		// Reopening shows the same times.
		await invoiceDateFilter(page).click();
		await expect(page.getByLabel('From hours')).toHaveValue('10');
		await expect(page.getByLabel('From minutes')).toHaveValue('30');
		await expect(page.getByLabel('To hours')).toHaveValue('22');
		await expect(page.getByLabel('To minutes')).toHaveValue('20');
	});
});

test('Clearing the date filter shows every row again', async ({ page }) => {
	await page.goto(invoiceAdminUrl);
	// A full first page: 50 rows plus the header.
	const allRows = 51;
	await expect(page.getByRole('table').getByRole('row')).toHaveCount(allRows);

	await invoiceDateFilter(page).click();
	await goToMonth(page, 2009, 0);
	await day(page, '10 January 2009').click();
	await day(page, '11 January 2009').click();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('table').getByRole('row')).not.toHaveCount(allRows);

	await page.getByRole('button', { name: 'Clear Filters' }).click();
	await expect(invoiceDateFilter(page)).toHaveText('invoiceDate');
	await expect(page.getByRole('table').getByRole('row')).toHaveCount(allRows);
});
