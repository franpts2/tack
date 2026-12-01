import { expect, type Page, test } from '@playwright/test';

const password = 'E2E-Correct-Horse-Battery-Staple';

async function createAccount(page: Page) {
	const username = `e2e-${crypto.randomUUID().slice(0, 8)}`;
	await page.goto('/register');
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByLabel('Confirm password').fill(password);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByTestId('recovery-code')).toBeVisible();
	const recoveryCode = (await page.getByTestId('recovery-code').innerText()).trim();
	return { username, recoveryCode };
}

async function signOut(page: Page) {
	await page.getByRole('button', { name: 'Log out' }).click();
	await expect(page).toHaveURL(/\/login$/);
	await page.waitForLoadState('networkidle');
}

test('creates an account, stores a recovery code, and signs back in', async ({ page }) => {
	await page.goto('/register');
	await expect(
		page.getByRole('heading', { name: 'Make a space for your thinking.' })
	).toBeVisible();
	await page.waitForLoadState('networkidle');

	const username = `e2e-${crypto.randomUUID().slice(0, 8)}`;
	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByLabel('Confirm password').fill(password);

	await page.getByLabel('Show password').first().click();
	await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
	await page.getByLabel('Hide password').first().click();
	await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password');

	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByTestId('recovery-code')).toBeVisible();
	await expect(page.getByTestId('recovery-code')).toHaveText(/[0-9A-F]{4}(-[0-9A-F]{4}){7}/);

	await page.getByRole('link', { name: 'Continue to workspace' }).click();
	await expect(page).toHaveURL('/');
	await expect(page.getByRole('textbox', { name: 'Board title' })).toBeVisible();

	await page.reload();
	await expect(page.getByRole('textbox', { name: 'Board title' })).toBeVisible();

	await signOut(page);
	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Open workspace' }).click();
	await expect(page).toHaveURL('/');
	await expect(page.getByRole('textbox', { name: 'Board title' })).toBeVisible();
});

test('resets a forgotten password with a recovery code', async ({ page }) => {
	const { username, recoveryCode } = await createAccount(page);
	const newPassword = 'E2E-New-Correct-Horse-Battery-Staple';

	await page.getByRole('link', { name: 'Continue to workspace' }).click();
	await expect(page).toHaveURL('/');
	await signOut(page);

	await page.goto('/forgot-password');
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Recovery code').fill(recoveryCode);
	await page.getByLabel('New password', { exact: true }).fill(newPassword);
	await page.getByLabel('Confirm new password').fill(newPassword);
	await page.getByRole('button', { name: 'Reset password' }).click();

	await expect(page.getByText('Save your new recovery code.')).toBeVisible();
	const nextRecoveryCode = (await page.getByTestId('recovery-code').innerText()).trim();
	expect(nextRecoveryCode).not.toBe(recoveryCode);

	await page.getByRole('link', { name: 'Sign in with your new password' }).click();
	await expect(page).toHaveURL(/\/login$/);
	await page.waitForLoadState('networkidle');

	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Open workspace' }).click();
	await expect(page.getByText('That username or password is not correct.')).toBeVisible();

	await page.getByLabel('Password', { exact: true }).fill(newPassword);
	await page.getByRole('button', { name: 'Open workspace' }).click();
	await expect(page).toHaveURL('/');
	await expect(page.getByRole('textbox', { name: 'Board title' })).toBeVisible();
});

test('changes a password from the account page', async ({ page }) => {
	const { username } = await createAccount(page);
	const newPassword = 'E2E-Account-Correct-Horse-Battery';

	await page.getByRole('link', { name: 'Continue to workspace' }).click();
	await expect(page).toHaveURL('/');
	await page.getByRole('link', { name: 'Account' }).click();
	await expect(page).toHaveURL('/account');
	await page.waitForLoadState('networkidle');

	await page.getByLabel('Current password').fill(password);
	await page.getByLabel('New password', { exact: true }).fill(newPassword);
	await page.getByLabel('Confirm new password').fill(newPassword);
	await page.getByRole('button', { name: 'Update password' }).click();
	await expect(page.getByText('Save your new recovery code.')).toBeVisible();

	await page.getByRole('link', { name: 'Back to workspace' }).click();
	await expect(page).toHaveURL('/');
	await signOut(page);

	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Open workspace' }).click();
	await expect(page.getByText('That username or password is not correct.')).toBeVisible();

	await page.getByLabel('Password', { exact: true }).fill(newPassword);
	await page.getByRole('button', { name: 'Open workspace' }).click();
	await expect(page).toHaveURL('/');
	await expect(page.getByRole('textbox', { name: 'Board title' })).toBeVisible();
});
