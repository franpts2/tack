import { execFileSync } from 'node:child_process';
import { pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parse } from 'jsonc-parser';
import { authPolicy } from '../src/lib/server/auth-policy.js';

const configPath = fileURLToPath(new URL('../wrangler.jsonc', import.meta.url));
const wranglerPath = fileURLToPath(
	new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url)
);
const configErrors = [];
const wranglerConfig = parse(readFileSync(configPath, 'utf8'), configErrors, {
	allowTrailingComma: true
});
if (configErrors.length > 0 || !wranglerConfig) {
	throw new Error('wrangler.jsonc contains invalid JSONC');
}
const databaseBinding = 'DB';
const databaseConfig = wranglerConfig.d1_databases?.find(
	(database) => database.binding === databaseBinding
);
const accountId = wranglerConfig.account_id;
if (!accountId || !databaseConfig?.database_name || !databaseConfig.database_id) {
	throw new Error('wrangler.jsonc must configure the DB binding and Cloudflare account');
}
const databaseName = databaseConfig.database_name;
const databaseId = databaseConfig.database_id;

function usage() {
	console.error(`Usage:
  npm run user:create -- <username> <--local|--remote>
  npm run user:password -- <username> <--local|--remote>
  npm run user:revoke -- <username> <--local|--remote>`);
}

function sqlString(value) {
	return `'${value.replaceAll("'", "''")}'`;
}

function runWrangler(arguments_) {
	const environment = { ...process.env };
	for (const name of Object.keys(environment)) {
		if (name.toLowerCase() === 'tack_user_password') delete environment[name];
	}
	try {
		return execFileSync(process.execPath, [wranglerPath, ...arguments_], {
			encoding: 'utf8',
			env: { ...environment, NO_COLOR: '1' },
			stdio: ['ignore', 'pipe', 'pipe']
		});
	} catch (error) {
		if (error.stdout) process.stderr.write(error.stdout);
		if (error.stderr) process.stderr.write(error.stderr);
		throw new Error('Wrangler could not update the D1 account', { cause: error });
	}
}

function query(sql, target) {
	return JSON.parse(
		runWrangler([
			'd1',
			'execute',
			databaseBinding,
			target,
			'--config',
			configPath,
			'--command',
			sql,
			'--json'
		])
	);
}

function execute(sql, target) {
	const temporaryDirectory = mkdtempSync(join(tmpdir(), 'tack-d1-'));
	const sqlPath = join(temporaryDirectory, 'statement.sql');
	try {
		writeFileSync(sqlPath, sql, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
		return JSON.parse(
			runWrangler([
				'd1',
				'execute',
				databaseBinding,
				target,
				'--config',
				configPath,
				'--file',
				sqlPath,
				'--json'
			])
		);
	} finally {
		try {
			rmSync(temporaryDirectory, { recursive: true, force: true });
		} catch (error) {
			console.warn(`Could not remove temporary SQL directory ${temporaryDirectory}`, error);
		}
	}
}

function findUser(username, target) {
	const result = query(
		`SELECT id, password_hash, session_version FROM users WHERE username = ${sqlString(username)};`,
		target
	);
	return result[0]?.results?.[0];
}

function readHidden(prompt) {
	return new Promise((resolve, reject) => {
		const { stdin, stdout } = process;
		const wasRaw = stdin.isRaw;
		let value = '';
		let settled = false;

		const finish = (error) => {
			if (settled) return;
			settled = true;
			stdin.off('data', onData);
			stdin.off('error', onError);
			stdin.off('end', onEnd);
			process.off('SIGINT', onSignal);
			process.off('SIGTERM', onSignal);
			process.off('SIGHUP', onSignal);
			stdin.setRawMode(Boolean(wasRaw));
			stdin.pause();
			stdout.write('\n');
			if (error) reject(error);
			else resolve(value);
		};
		const onData = (chunk) => {
			for (const character of chunk) {
				if (character === '\u0003') return finish(new Error('Cancelled'));
				if (character === '\r' || character === '\n') return finish();
				if (character === '\u007f' || character === '\b') {
					value = Array.from(value).slice(0, -1).join('');
				} else if (character >= ' ') {
					value += character;
				}
			}
		};
		const onError = (error) => finish(error);
		const onEnd = () => finish(new Error('Input ended before a password was entered'));
		const onSignal = () => finish(new Error('Cancelled'));

		stdout.write(prompt);
		stdin.setEncoding('utf8');
		stdin.setRawMode(true);
		stdin.resume();
		stdin.on('data', onData);
		stdin.once('error', onError);
		stdin.once('end', onEnd);
		process.once('SIGINT', onSignal);
		process.once('SIGTERM', onSignal);
		process.once('SIGHUP', onSignal);
	});
}

async function getPassword() {
	if (!process.stdin.isTTY || !process.stdout.isTTY) {
		throw new Error('A terminal is required to enter a password');
	}

	const password = await readHidden('Password: ');
	const confirmation = await readHidden('Confirm password: ');
	if (password !== confirmation) throw new Error('Passwords do not match');
	return password;
}

async function confirmRemote(command, username, target) {
	if (target !== '--remote') return;
	if (!process.stdin.isTTY || !process.stdout.isTTY) {
		throw new Error('A terminal is required to confirm a remote account change');
	}

	console.log(`Remote target:
  Account:  ${accountId}
  Database: ${databaseName} (${databaseId})
  Action:   ${command} ${username}`);
	const prompt = createInterface({ input: process.stdin, output: process.stdout });
	try {
		const confirmation = await prompt.question(`Type ${username} to continue: `);
		if (confirmation !== username) throw new Error('Remote account change cancelled');
	} finally {
		prompt.close();
	}
}

function validatePassword(password) {
	if (password.length < authPolicy.password.minLength) {
		throw new Error(`Password must contain at least ${authPolicy.password.minLength} characters`);
	}
	if (password.length > authPolicy.password.maxLength) {
		throw new Error(`Password cannot exceed ${authPolicy.password.maxLength} characters`);
	}
}

function hashPassword(password) {
	const salt = randomBytes(authPolicy.password.pbkdf2.saltLengthBytes);
	return {
		salt: salt.toString('base64url'),
		hash: pbkdf2Sync(
			password,
			salt,
			authPolicy.password.pbkdf2.iterations,
			authPolicy.password.pbkdf2.derivedKeyLengthBytes,
			'sha256'
		).toString('base64url')
	};
}

async function createUser(username, target) {
	if (findUser(username, target)) throw new Error(`User ${username} already exists`);
	const password = await getPassword();
	validatePassword(password);
	const { salt, hash } = hashPassword(password);
	const id = randomUUID();
	execute(
		`INSERT INTO users (
			id, username, password_salt, password_hash, password_iterations, session_version, created_at
		) VALUES (
			${sqlString(id)}, ${sqlString(username)}, ${sqlString(salt)}, ${sqlString(hash)},
			${authPolicy.password.pbkdf2.iterations}, 1, ${Date.now()}
		);`,
		target
	);
	if (findUser(username, target)?.id !== id) throw new Error('Could not verify the created user');
	console.log(`Created ${username} in ${target.slice(2)} ${databaseName}.`);
}

async function resetPassword(username, target) {
	const user = findUser(username, target);
	if (!user) throw new Error(`User ${username} does not exist`);
	const password = await getPassword();
	validatePassword(password);
	const { salt, hash } = hashPassword(password);
	execute(
		`UPDATE users SET
			password_salt = ${sqlString(salt)},
			password_hash = ${sqlString(hash)},
			password_iterations = ${authPolicy.password.pbkdf2.iterations},
			recovery_code_hash = NULL,
			session_version = session_version + 1
		WHERE id = ${sqlString(user.id)} AND session_version = ${user.session_version};
		DELETE FROM sessions
		WHERE user_id = ${sqlString(user.id)} AND session_version = ${user.session_version};`,
		target
	);
	const updatedUser = findUser(username, target);
	if (
		updatedUser?.id !== user.id ||
		updatedUser.password_hash !== hash ||
		updatedUser.session_version !== user.session_version + 1
	) {
		throw new Error('Could not verify the password change');
	}
	console.log(`Updated ${username}'s password and revoked their sessions.`);
}

function revokeSessions(username, target) {
	const user = findUser(username, target);
	if (!user) throw new Error(`User ${username} does not exist`);
	execute(
		`UPDATE users SET session_version = session_version + 1
		WHERE id = ${sqlString(user.id)} AND session_version = ${user.session_version};
		DELETE FROM sessions
		WHERE user_id = ${sqlString(user.id)} AND session_version = ${user.session_version};`,
		target
	);
	const updatedUser = findUser(username, target);
	if (updatedUser?.id !== user.id || updatedUser.session_version !== user.session_version + 1) {
		throw new Error('Could not verify session revocation');
	}
	console.log(`Revoked all sessions for ${username}.`);
}

const [command, usernameInput, target, ...extraArguments] = process.argv.slice(2);
const username = usernameInput?.trim().toLowerCase();

try {
	if (
		!['create', 'password', 'revoke'].includes(command) ||
		!username ||
		!authPolicy.username.pattern.test(username) ||
		!['--local', '--remote'].includes(target) ||
		extraArguments.length > 0
	) {
		usage();
		throw new Error('Invalid account command');
	}

	await confirmRemote(command, username, target);
	if (command === 'create') await createUser(username, target);
	if (command === 'password') await resetPassword(username, target);
	if (command === 'revoke') revokeSessions(username, target);
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
