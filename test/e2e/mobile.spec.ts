import { devices, expect, test } from '@playwright/test';
import { signIn } from './support';

test.use({ ...devices['Pixel 5'] });

test('keeps board navigation and essential controls available on mobile', async ({ page }) => {
	await signIn(page);

	await expect(page.getByRole('button', { name: 'Open boards' })).toBeVisible();
	await expect(page.locator('.tool-palette')).toHaveCSS('flex-direction', 'row');
	await expect(page.getByRole('button', { name: 'Add a note', exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Add a section', exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Zoom out' })).toBeHidden();
	await expect(page.getByRole('button', { name: 'Zoom in' })).toBeHidden();
	await expect(page.getByRole('button', { name: 'Fit board in view', exact: true })).toBeVisible();

	await page.getByRole('button', { name: 'Open boards' }).click();
	const sidebar = page.getByRole('complementary', { name: 'Boards sidebar' });
	await expect(sidebar).toBeVisible();
	await sidebar.getByRole('button', { name: 'Close boards' }).click();
	await expect(sidebar).toBeHidden();
});
