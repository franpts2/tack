import { sha256 } from './crypto';

const RECOVERY_CODE_BYTES = 16;
const RECOVERY_CODE_LENGTH = RECOVERY_CODE_BYTES * 2;

export function createRecoveryCode(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(RECOVERY_CODE_BYTES));
	const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'))
		.join('')
		.toUpperCase();
	return hex.match(/.{4}/g)!.join('-');
}

export function normalizeRecoveryCode(value: string): string | undefined {
	const code = value.replace(/[\s-]/g, '').toUpperCase();
	return new RegExp(`^[0-9A-F]{${RECOVERY_CODE_LENGTH}}$`).test(code) ? code : undefined;
}

export async function hashRecoveryCode(code: string): Promise<string> {
	const normalized = normalizeRecoveryCode(code);
	if (!normalized) throw new Error('Invalid recovery code');
	return sha256(normalized);
}
