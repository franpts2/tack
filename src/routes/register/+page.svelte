<script lang="ts">
	import { resolve } from '$app/paths';
	import { pop } from '$lib/motion/transitions';
	import type { ActionData } from './$types';

	let { form }: { form: ActionData } = $props();

	let error = $derived(
		form?.taken
			? 'That username is already taken.'
			: form?.invalidUsername
				? 'Use 3–32 lowercase letters, numbers, hyphens or underscores.'
				: form?.weakPassword
					? 'Your password must be at least 16 characters.'
					: form?.mismatch
						? 'Those passwords do not match.'
						: form?.rateLimited
							? 'Too many attempts. Try again in an hour.'
							: form?.tooLarge
								? 'That sign-up request was too large. Please try again.'
								: form?.unavailable
									? 'Registration is not available right now.'
									: form?.invalid
										? 'Check your details and try again.'
										: ''
	);

	const field =
		'focus-ring h-12 w-full rounded-md border border-line-strong bg-surface px-3.5 ' +
		'transition-colors duration-150 focus:border-ink-2 ' +
		'aria-[invalid=true]:border-danger';
</script>

<svelte:head>
	<title>Create account · Tack</title>
	<meta name="description" content="Create a private Tack workspace for your boards." />
</svelte:head>

<main
	class="grid min-h-dvh place-items-center bg-canvas bg-[linear-gradient(var(--c-grid-dot)_1px,transparent_1px),linear-gradient(90deg,var(--c-grid-dot)_1px,transparent_1px)] bg-[length:32px_32px]
		p-5
		py-8"
>
	<section
		class="relative w-[min(100%,420px)] rounded-xl border border-line bg-surface p-6
			shadow-overlay compact:p-8"
		aria-labelledby="register-title"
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
				A board of your own
			</p>
			<h1 id="register-title" class="m-0 max-w-[310px] text-3xl font-semibold text-ink">
				Make a space for your thinking.
			</h1>
			<p class="mt-3.5 mb-0 text-base text-ink-2">Create an account to keep your boards private.</p>
		</div>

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
				aria-invalid={form?.taken || form?.invalidUsername ? 'true' : undefined}
			/>

			<div class="flex items-baseline justify-between">
				<label class="text-xs font-bold" for="password">Password</label>
				<span class="text-2xs text-ink-3">16+ characters</span>
			</div>
			<input
				id="password"
				class={field}
				name="password"
				type="password"
				autocomplete="new-password"
				required
				aria-invalid={form?.weakPassword ? 'true' : undefined}
			/>

			<label class="text-xs font-bold" for="confirmPassword">Confirm password</label>
			<input
				id="confirmPassword"
				class={field}
				name="confirmPassword"
				type="password"
				autocomplete="new-password"
				required
				aria-invalid={form?.mismatch ? 'true' : undefined}
			/>

			{#if error}
				<p class="m-0 text-xs text-danger" transition:pop={{ from: 0.98 }}>{error}</p>
			{/if}

			<button
				class="mt-1.5 h-12 press cursor-pointer rounded-md bg-accent font-bold text-on-accent
					focus-ring transition-colors duration-150 hover:bg-accent-hover"
				type="submit"
			>
				Create account
			</button>
		</form>

		<p class="mt-6 mb-0 text-center text-2xs text-ink-3">
			Already have an account?
			<a class="rounded-xs font-bold text-ink-2 focus-ring hover:text-ink" href={resolve('/login')}
				>Sign in</a
			>
		</p>
	</section>
</main>
