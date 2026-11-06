import { dev } from '$app/environment';
import { developmentAccount, developmentUserId, developmentUserIdPrefix } from './configuration';
import { createPasswordRecord, derivePassword, equalConstantTime } from './crypto';
import type { PasswordRecord } from './crypto';

export interface DevelopmentAccountRecord {
	id: string;
	username: string;
	passwordSalt: string;
	passwordHash: string;
	passwordIterations: number;
	sessionVersion: number;
	recoveryCodeHash?: string;
}

const accounts = new Map<string, DevelopmentAccountRecord>();
let seed: Promise<void> | undefined;

function ensureSeeded(): Promise<void> {
	seed ??= createPasswordRecord(developmentAccount.password).then((record) => {
		accounts.set(developmentUserId, {
			id: developmentUserId,
			username: developmentAccount.username,
			passwordSalt: record.salt,
			passwordHash: record.hash,
			passwordIterations: record.iterations,
			sessionVersion: 1
		});
	});
	return seed;
}

export async function findDevelopmentAccountById(
	id: string
): Promise<DevelopmentAccountRecord | undefined> {
	if (!dev) return undefined;
	await ensureSeeded();
	return accounts.get(id);
}

export async function findDevelopmentAccountByName(
	username: string
): Promise<DevelopmentAccountRecord | undefined> {
	if (!dev) return undefined;
	await ensureSeeded();
	for (const account of accounts.values()) {
		if (account.username === username) return account;
	}
	return undefined;
}

export async function verifyDevelopmentPassword(
	account: DevelopmentAccountRecord,
	password: string
): Promise<boolean> {
	const hash = await derivePassword(password, account.passwordSalt, account.passwordIterations);
	return equalConstantTime(hash, account.passwordHash);
}

export async function createDevelopmentAccount(
	username: string,
	password: string,
	recoveryCodeHash?: string
): Promise<DevelopmentAccountRecord | undefined> {
	if (!dev) return undefined;
	await ensureSeeded();
	if (await findDevelopmentAccountByName(username)) return undefined;

	const record = await createPasswordRecord(password);
	// Another request may have claimed the same name while the password was
	// being derived. Re-check after the await before publishing the account.
	if (await findDevelopmentAccountByName(username)) return undefined;

	const account: DevelopmentAccountRecord = {
		id: `${developmentUserIdPrefix}${crypto.randomUUID()}`,
		username,
		passwordSalt: record.salt,
		passwordHash: record.hash,
		passwordIterations: record.iterations,
		sessionVersion: 1,
		recoveryCodeHash
	};
	accounts.set(account.id, account);
	return account;
}

export async function updateDevelopmentPassword(
	id: string,
	password: PasswordRecord,
	recoveryCodeHash: string
): Promise<number | undefined> {
	if (!dev) return undefined;
	await ensureSeeded();
	const account = accounts.get(id);
	if (!account) return undefined;

	account.passwordSalt = password.salt;
	account.passwordHash = password.hash;
	account.passwordIterations = password.iterations;
	account.recoveryCodeHash = recoveryCodeHash;
	account.sessionVersion += 1;
	return account.sessionVersion;
}
