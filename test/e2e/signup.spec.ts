import { expect, test } from '@playwright/test';

test('creates an account and signs back in after logging out', async ({ page }) => {
	const username = `e2e-${Date.now().toString(36)}`;
	const password = 'E2E-Correct-Horse-Battery-Staple';

	await page.goto('/register');
	await expect(
		page.getByRole('heading', { name: 'Make a space for your thinking.' })
	).toBeVisible();
	await page.waitForLoadState('networkidle');

	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByLabel('Confirm password').fill(password);

	await page.getByLabel('Show password').first().click();
	await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
	await page.getByLabel('Hide password').first().click();
	await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password');

	await page.getByRole('button', { name: 'Create account' }).click();

	await expect(page).toHaveURL('/');
	await expect(page.getByRole('textbox', { name: 'Board title' })).toBeVisible();

	await page.reload();
	await expect(page.getByRole('textbox', { name: 'Board title' })).toBeVisible();

	await page.getByRole('button', { name: 'Log out' }).click();
	await expect(page).toHaveURL(/\/login$/);
	await page.waitForLoadState('networkidle');

	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Open workspace' }).click();

	await expect(page).toHaveURL('/');
	await expect(page.getByRole('textbox', { name: 'Board title' })).toBeVisible();
});
