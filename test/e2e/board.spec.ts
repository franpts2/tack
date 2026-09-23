import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectWorkspaceSave, signIn } from './support';

test('creates, edits, moves, persists, and deletes board content', async ({ page }) => {
	const suffix = randomUUID().slice(0, 8);
	const boardTitle = `E2E board ${suffix}`;
	const sectionTitle = `Section ${suffix}`;
	const noteText = `Browser-tested note ${suffix}`;

	await signIn(page);
	await page.getByRole('button', { name: 'Create board' }).click();

	const boardTitleInput = page.getByRole('textbox', { name: 'Board title' });
	await expect(boardTitleInput).toHaveValue(/^Untitled board/);
	await expect(page.getByRole('heading', { name: 'A blank bit of space' })).toBeVisible();

	await expectWorkspaceSave(page, async () => {
		await boardTitleInput.fill(boardTitle);
		await boardTitleInput.press('Enter');
	});
	await expect(page.locator('.board-copy strong', { hasText: boardTitle })).toBeVisible();

	await expectWorkspaceSave(page, async () => {
		await page.getByRole('button', { name: 'Add a section', exact: true }).click();
		const sectionTitleInput = page.getByRole('textbox', { name: 'Section title' });
		await expect(sectionTitleInput).toBeVisible();
		await sectionTitleInput.fill(sectionTitle);
		await sectionTitleInput.press('Enter');
	});

	await expectWorkspaceSave(page, async () => {
		await page.getByRole('button', { name: 'Add a note', exact: true }).click();
		const noteInput = page.getByRole('textbox', { name: 'Note text' });
		await expect(noteInput).toBeVisible();
		await noteInput.fill(noteText);
	});

	const section = page.locator('section.board-section');
	const styleBeforeMove = await section.getAttribute('style');
	await expectWorkspaceSave(page, async () => {
		const handle = page.getByRole('button', { name: `Move ${sectionTitle} section` });
		const bounds = await handle.boundingBox();
		expect(bounds).not.toBeNull();
		await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
		await page.mouse.down();
		await page.mouse.move(bounds!.x + 80, bounds!.y + 55, { steps: 4 });
		await page.mouse.up();
	});
	await expect(section).not.toHaveAttribute('style', styleBeforeMove!);

	const styleBeforeResize = await section.getAttribute('style');
	await expectWorkspaceSave(page, async () => {
		const handle = page.getByRole('button', { name: `Resize ${sectionTitle} section` });
		const bounds = await handle.boundingBox();
		expect(bounds).not.toBeNull();
		await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
		await page.mouse.down();
		await page.mouse.move(bounds!.x + 90, bounds!.y + 70, { steps: 4 });
		await page.mouse.up();
	});
	await expect(section).not.toHaveAttribute('style', styleBeforeResize!);
	const persistedSectionStyle = await section.getAttribute('style');

	await page.reload();
	await expect(boardTitleInput).toHaveValue(boardTitle);
	await expect(page.getByRole('textbox', { name: 'Section title' })).toHaveValue(sectionTitle);
	await expect(page.getByRole('textbox', { name: 'Note text' })).toHaveValue(noteText);
	await expect(section).toHaveAttribute('style', persistedSectionStyle!);

	await expectWorkspaceSave(page, async () => {
		await page.getByRole('button', { name: `Delete ${boardTitle}` }).click();
		const dialog = page.getByRole('dialog', { name: 'Delete this board?' });
		await expect(dialog).toBeVisible();
		await dialog.getByRole('button', { name: 'Delete board' }).click();
	});
	await expect(page.locator('.board-copy strong', { hasText: boardTitle })).toHaveCount(0);
	await page.reload();
	await expect(page.locator('.board-copy strong', { hasText: boardTitle })).toHaveCount(0);
});
