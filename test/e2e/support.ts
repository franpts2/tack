import { expect, type Page } from '@playwright/test';

export async function signIn(page: Page): Promise<void> {
	await page.goto('/');
	await expect(page).toHaveURL(/\/login$/);
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Username').fill('janedoe');
	await page.getByLabel('Password', { exact: true }).fill('Tack-Janedoe-Dev-2026!');
	await page.getByRole('button', { name: 'Open workspace' }).click();
	await expect(page).toHaveURL('/');
	await page.waitForLoadState('networkidle');
	await expect(page.getByRole('textbox', { name: 'Board title' })).toBeVisible();
}

export async function expectWorkspaceSave(page: Page, action: () => Promise<void>): Promise<void> {
	const saveResponse = page.waitForResponse(
		(response) =>
			new URL(response.url()).pathname === '/api/workspace' && response.request().method() === 'PUT'
	);
	await action();
	expect((await saveResponse).ok()).toBe(true);
	await expect(page.getByRole('status')).toHaveText('Saved');
}
