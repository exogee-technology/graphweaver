import { test, expect } from '@playwright/test';
import { config } from '../../../config';

test('Detail Panel - should allow editing of an entity with an enum dropdown', async ({ page }) => {
	await page.goto(config.adminUiUrl);

	await page.getByTestId('Invoice-entity-link').click();
	await page.getByRole('cell', { name: '1', exact: true }).click();

	const paymentStatus = page.getByTestId('detail-panel-field-paymentStatus').getByRole('combobox');

	// This invoice starts in 'PAID' status, so let's change that.
	await expect(paymentStatus).toHaveValue('PAID');

	await paymentStatus.click();
	await page.getByRole('option', { name: 'UNPAID', exact: true }).click();

	// We should have 'UNPAID' selected now.
	await expect(paymentStatus).toHaveValue('UNPAID');
});
