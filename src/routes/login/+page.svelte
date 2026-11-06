<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import PasswordInput from '$lib/components/PasswordInput.svelte';
	import { pop } from '$lib/motion/transitions';
	import type { ActionData } from './$types';

	let { form }: { form: ActionData } = $props();

	onMount(() => {
		const channel = new BroadcastChannel('tack-account');
		channel.postMessage({ userId: null });
		return () => channel.close();
	});

	let error = $derived(
		form?.incorrect
			? 'That username or password is not correct.'
			: form?.rateLimited
				? 'Too many attempts. Try again in a few minutes.'
				: form?.tooLarge
					? 'That sign-in request was too large. Please try again.'
					: form?.unavailable
						? 'Authentication has not been configured yet.'
						: ''
	);

	const field =
		'focus-ring h-12 w-full rounded-md border border-line-strong bg-surface px-3.5 ' +
		'transition-colors duration-150 focus:border-ink-2 ' +
		'aria-[invalid=true]:border-danger';
</script>

<svelte:head>
	<title>Sign in · Tack</title>
	<meta name="description" content="Sign in to your private Tack workspace." />
</svelte:head>

<main
	class="grid min-h-dvh place-items-center bg-canvas bg-[linear-gradient(var(--c-grid-dot)_1px,transparent_1px),linear-gradient(90deg,var(--c-grid-dot)_1px,transparent_1px)] bg-[length:32px_32px]
		p-5
		py-8"
>
	<section
		class="relative w-[min(100%,420px)] rounded-xl border border-line bg-surface p-6
			shadow-overlay compact:p-8"
		aria-labelledby="login-title"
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
				Private workspace
			</p>
			<h1 id="login-title" class="m-0 max-w-[310px] text-3xl font-semibold text-ink">
				Your boards are waiting.
			</h1>
			<p class="mt-3.5 mb-0 text-base text-ink-2">Sign in to continue to your workspace.</p>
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
				aria-invalid={form?.incorrect || form?.fieldErrors?.username ? 'true' : undefined}
			/>

			{#if form?.fieldErrors?.username}
				<p class="m-0 text-xs text-danger" transition:pop={{ from: 0.98 }}>
					{form.fieldErrors.username}
				</p>
			{/if}

			<PasswordInput
				id="password"
				name="password"
				label="Password"
				autocomplete="current-password"
				error={form?.fieldErrors?.password}
			/>

			{#if error}
				<p class="m-0 text-xs text-danger" transition:pop={{ from: 0.98 }}>{error}</p>
			{/if}

			<button
				class="mt-1.5 h-12 press cursor-pointer rounded-md bg-accent font-bold text-on-accent
					focus-ring transition-colors duration-150 hover:bg-accent-hover"
				type="submit"
			>
				Open workspace
			</button>
		</form>

		<p class="mt-6 mb-0 text-center text-2xs text-ink-3">
			Every account has its own private workspace.
		</p>
		<p class="mt-2 mb-0 text-center text-2xs text-ink-3">
			New here?
			<a
				class="rounded-xs font-bold text-ink-2 focus-ring hover:text-ink"
				href={resolve('/register')}>Create an account</a
			>
		</p>
		<p class="mt-2 mb-0 text-center text-2xs text-ink-3">
			Forgot your password?
			<a
				class="rounded-xs font-bold text-ink-2 focus-ring hover:text-ink"
				href={resolve('/forgot-password')}>Use a recovery code</a
			>
		</p>
	</section>
</main>
