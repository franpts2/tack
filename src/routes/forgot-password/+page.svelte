<script lang="ts">
	import { resolve } from '$app/paths';
	import PasswordInput from '$lib/components/PasswordInput.svelte';
	import { pop } from '$lib/motion/transitions';
	import type { ActionData } from './$types';

	let { form }: { form: ActionData } = $props();
	let copied = $state(false);

	async function copyRecoveryCode(code: string) {
		try {
			await navigator.clipboard.writeText(code);
			copied = true;
		} catch {
			copied = false;
		}
	}

	let error = $derived(
		form?.invalid
			? 'That username or recovery code is not correct.'
			: form?.rateLimited
				? 'Too many attempts. Try again in a few minutes.'
				: form?.tooLarge
					? 'That reset request was too large. Please try again.'
					: form?.unavailable
						? 'Password recovery is not available right now.'
						: ''
	);

	const field =
		'focus-ring h-12 w-full rounded-md border border-line-strong bg-surface px-3.5 ' +
		'transition-colors duration-150 focus:border-ink-2 ' +
		'aria-[invalid=true]:border-danger';
</script>

<svelte:head>
	<title>Reset password · Tack</title>
	<meta name="description" content="Reset your Tack password with a recovery code." />
</svelte:head>

<main
	class="grid min-h-dvh place-items-center bg-canvas bg-[linear-gradient(var(--c-grid-dot)_1px,transparent_1px),linear-gradient(90deg,var(--c-grid-dot)_1px,transparent_1px)] bg-[length:32px_32px]
		p-5
		py-8"
>
	<section
		class="relative w-[min(100%,420px)] rounded-xl border border-line bg-surface p-6
			shadow-overlay compact:p-8"
		aria-labelledby="forgot-title"
		transition:pop={{ from: 0.97 }}
	>
		<!-- A strip of tape, because the thing you are signing into is a corkboard. -->
		<span
			class="pointer-events-none absolute -top-3 right-13 h-6 w-23 rotate-[1.5deg]
				bg-butter/70 mix-blend-multiply dark:mix-blend-screen"
			aria-hidden="true"
		></span>

		<div class="inline-flex items-center gap-2.5 text-lg font-bold" aria-label="Tack">
			<span
				class="grid size-7 -rotate-6 place-items-center rounded-[8px_8px_10px_8px]
					border border-brand-ink bg-brand-note shadow-[2px_2px_0_var(--c-brand-ink)]"
			>
				<span
					class="size-[5px] rounded-full bg-brand-ink shadow-[5px_5px_0_-1px_var(--c-brand-ink)]"
				></span>
			</span>
			<span>Tack</span>
		</div>

		<div class="mt-12 mb-7 compact:mt-14">
			<p class="m-0 mb-2.5 text-2xs font-bold tracking-[0.15em] text-ink-3 uppercase">Recovery</p>
			<h1 id="forgot-title" class="m-0 max-w-[310px] text-3xl font-semibold text-ink">
				Reset your password.
			</h1>
			<p class="mt-3.5 mb-0 text-base text-ink-2">
				Use the recovery code you saved when you created your account.
			</p>
		</div>

		{#if form?.reset && form.recoveryCode}
			{@const recoveryCode = form.recoveryCode}
			<div class="mt-2" transition:pop={{ from: 0.98 }}>
				<p class="m-0 mb-2 text-2xs font-bold tracking-[0.15em] text-ok uppercase">
					Password updated
				</p>
				<h2 class="m-0 text-xl font-semibold text-ink">Save your new recovery code.</h2>
				<p class="mt-3 mb-4 text-base text-ink-2">
					The old code can no longer be used. Keep this one somewhere safe.
				</p>
				<code
					data-testid="recovery-code"
					class="block rounded-md border border-line bg-surface-2 p-3 font-mono text-sm
						tracking-[0.08em] text-ink select-all">{recoveryCode}</code
				>
				<button
					class="mt-3 h-10 w-full press cursor-pointer rounded-md border border-line bg-surface
						text-xs font-bold text-ink focus-ring transition-colors duration-150
						hover:bg-surface-2"
					type="button"
					onclick={() => copyRecoveryCode(recoveryCode)}
				>
					{copied ? 'Copied to clipboard' : 'Copy recovery code'}
				</button>
				<a
					class="mt-2.5 grid h-12 press place-items-center rounded-md bg-accent font-bold
						text-on-accent no-underline focus-ring transition-colors duration-150 hover:bg-accent-hover"
					href={resolve('/login')}
				>
					Sign in with your new password
				</a>
			</div>
		{:else}
			<form class="grid gap-2.5" method="POST">
				<label class="text-xs font-bold" for="username">Username</label>
				<input
					id="username"
					class={field}
					name="username"
					type="text"
					autocomplete="username"
					value={form?.username ?? ''}
					required
					aria-invalid={form?.invalid || form?.fieldErrors?.username ? 'true' : undefined}
				/>

				{#if form?.fieldErrors?.username}
					<p class="m-0 text-xs text-danger" transition:pop={{ from: 0.98 }}>
						{form.fieldErrors.username}
					</p>
				{/if}

				<label class="text-xs font-bold" for="recoveryCode">Recovery code</label>
				<input
					id="recoveryCode"
					class="{field} font-mono tracking-[0.04em]"
					name="recoveryCode"
					type="text"
					autocomplete="off"
					spellcheck="false"
					placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
					required
					aria-invalid={form?.invalid || form?.fieldErrors?.recoveryCode ? 'true' : undefined}
				/>

				{#if form?.fieldErrors?.recoveryCode}
					<p class="m-0 text-xs text-danger" transition:pop={{ from: 0.98 }}>
						{form.fieldErrors.recoveryCode}
					</p>
				{/if}

				<PasswordInput
					id="password"
					name="password"
					label="New password"
					autocomplete="new-password"
					hint="8+ characters"
					error={form?.fieldErrors?.password}
				/>

				<PasswordInput
					id="confirmPassword"
					name="confirmPassword"
					label="Confirm new password"
					autocomplete="new-password"
					error={form?.fieldErrors?.confirmPassword}
				/>

				{#if error}
					<p class="m-0 text-xs text-danger" transition:pop={{ from: 0.98 }}>{error}</p>
				{/if}

				<button
					class="mt-1.5 h-12 press cursor-pointer rounded-md bg-accent font-bold text-on-accent
						focus-ring transition-colors duration-150 hover:bg-accent-hover"
					type="submit"
				>
					Reset password
				</button>
			</form>

			<p class="mt-6 mb-0 text-center text-2xs text-ink-3">
				Remembered it?
				<a
					class="rounded-xs font-bold text-ink-2 focus-ring hover:text-ink"
					href={resolve('/login')}>Back to sign in</a
				>
			</p>
		{/if}
	</section>
</main>
