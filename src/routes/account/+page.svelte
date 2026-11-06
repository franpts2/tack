<script lang="ts">
	import { resolve } from '$app/paths';
	import PasswordInput from '$lib/components/PasswordInput.svelte';
	import { pop } from '$lib/motion/transitions';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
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
		form?.tooLarge
			? 'That account request was too large. Please try again.'
			: form?.unavailable
				? 'Account changes are not available right now.'
				: form?.invalid
					? 'Check your details and try again.'
					: ''
	);
</script>

<svelte:head>
	<title>Account · Tack</title>
	<meta name="description" content="Change your Tack password and recovery code." />
</svelte:head>

<main
	class="grid min-h-dvh place-items-center bg-canvas bg-[linear-gradient(var(--c-grid-dot)_1px,transparent_1px),linear-gradient(90deg,var(--c-grid-dot)_1px,transparent_1px)] bg-[length:32px_32px]
		p-5
		py-8"
>
	<section
		class="relative w-[min(100%,420px)] rounded-xl border border-line bg-surface p-6
			shadow-overlay compact:p-8"
		aria-labelledby="account-title"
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
			<p class="m-0 mb-2.5 text-2xs font-bold tracking-[0.15em] text-ink-3 uppercase">
				Signed in as @{data.username}
			</p>
			<h1 id="account-title" class="m-0 max-w-[310px] text-3xl font-semibold text-ink">
				Your account.
			</h1>
			<p class="mt-3.5 mb-0 text-base text-ink-2">
				Change your password and get a fresh recovery code.
			</p>
		</div>

		{#if form?.changed && form.recoveryCode}
			{@const recoveryCode = form.recoveryCode}
			<div class="mt-2" transition:pop={{ from: 0.98 }}>
				<p class="m-0 mb-2 text-2xs font-bold tracking-[0.15em] text-ok uppercase">
					Password updated
				</p>
				<h2 class="m-0 text-xl font-semibold text-ink">Save your new recovery code.</h2>
				<p class="mt-3 mb-4 text-base text-ink-2">
					Other sessions have been signed out. Keep this code somewhere safe.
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
					href={resolve('/')}
				>
					Back to workspace
				</a>
			</div>
		{:else}
			<form class="grid gap-2.5" method="POST">
				<PasswordInput
					id="currentPassword"
					name="currentPassword"
					label="Current password"
					autocomplete="current-password"
					error={form?.fieldErrors?.currentPassword}
				/>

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
					Update password
				</button>
			</form>

			<p class="mt-6 mb-0 text-center text-2xs text-ink-3">
				<a class="rounded-xs font-bold text-ink-2 focus-ring hover:text-ink" href={resolve('/')}
					>Back to workspace</a
				>
			</p>
		{/if}
	</section>
</main>
