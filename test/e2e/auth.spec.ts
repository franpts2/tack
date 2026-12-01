import { expect, test } from '@playwright/test';
import { signIn } from './support';

test('protects the workspace and accepts the development account', async ({ page }) => {
	await page.goto('/');
	await expect(page).toHaveURL(/\/login$/);
	await page.waitForLoadState('networkidle');
	await expect(page.getByRole('heading', { name: 'Your boards are waiting.' })).toBeVisible();

	await page.getByLabel('Username').fill('janedoe');
	await page.getByLabel('Password', { exact: true }).fill('incorrect-password');
	await page.getByRole('button', { name: 'Open workspace' }).click();
	await expect(page.getByText('That username or password is not correct.')).toBeVisible();

	await signIn(page);
	await expect(page.getByRole('main', { name: / canvas$/ })).toBeVisible();
});
