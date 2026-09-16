<script lang="ts">
	import { onMount } from 'svelte';
	import type { ActionData } from './$types';

	let { form }: { form: ActionData } = $props();

	onMount(() => {
		const channel = new BroadcastChannel('tack-account');
		channel.postMessage({ userId: null });
		return () => channel.close();
	});
</script>

<svelte:head>
	<title>Sign in · Tack</title>
	<meta name="description" content="Sign in to your private Tack workspace." />
</svelte:head>

<main class="login-shell">
	<section class="login-card" aria-labelledby="login-title">
		<div class="brand" aria-label="Tack">
			<span class="brand-mark"><span></span></span>
			<span>Tack</span>
		</div>

		<div class="intro">
			<p class="eyebrow">Private workspace</p>
			<h1 id="login-title">Your boards are waiting.</h1>
			<p>Sign in to continue to your workspace.</p>
		</div>

		<form method="POST">
			<label for="username">Username</label>
			<input
				id="username"
				name="username"
				type="text"
				autocomplete="username"
				value={form?.username ?? ''}
				required
				aria-invalid={form?.incorrect ? 'true' : undefined}
			/>
			<label for="password">Password</label>
			<input
				id="password"
				name="password"
				type="password"
				autocomplete="current-password"
				required
				aria-invalid={form?.incorrect ? 'true' : undefined}
			/>
			{#if form?.incorrect}
				<p class="form-error">That username or password is not correct.</p>
			{:else if form?.rateLimited}
				<p class="form-error">Too many attempts. Try again in a few minutes.</p>
			{:else if form?.tooLarge}
				<p class="form-error">That sign-in request was too large. Please try again.</p>
			{:else if form?.unavailable}
				<p class="form-error">Authentication has not been configured yet.</p>
			{/if}
			<button type="submit">Open workspace</button>
		</form>

		<p class="privacy">Every account has its own private workspace.</p>
	</section>
</main>

<style>
	:global(html),
	:global(body) {
		overflow: auto;
		background: #f1efe8;
	}

	.login-shell {
		display: grid;
		min-height: 100dvh;
		place-items: center;
		padding: 32px 20px;
		background:
			linear-gradient(rgba(55, 58, 51, 0.04) 1px, transparent 1px),
			linear-gradient(90deg, rgba(55, 58, 51, 0.04) 1px, transparent 1px), #f1efe8;
		background-size: 32px 32px;
	}

	.login-card {
		position: relative;
		width: min(100%, 420px);
		padding: 32px;
		border: 1px solid #d8d4c9;
		border-radius: 18px;
		background: #fffefa;
		box-shadow: 0 18px 48px rgba(43, 45, 39, 0.1);
	}

	.login-card::before {
		position: absolute;
		top: -12px;
		right: 52px;
		width: 92px;
		height: 24px;
		transform: rotate(1.5deg);
		background: rgba(255, 224, 122, 0.56);
		content: '';
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		font-size: 18px;
		font-weight: 700;
		letter-spacing: -0.02em;
	}

	.brand-mark {
		display: grid;
		width: 28px;
		height: 28px;
		place-items: center;
		border-radius: 8px;
		background: #33362f;
	}

	.brand-mark span {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: #fffefa;
		box-shadow: 0 0 0 3px rgba(255, 254, 250, 0.24);
	}

	.intro {
		margin: 58px 0 30px;
	}

	.eyebrow {
		margin: 0 0 10px;
		color: #777b70;
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.15em;
		text-transform: uppercase;
	}

	h1 {
		max-width: 310px;
		margin: 0;
		font-size: clamp(30px, 8vw, 40px);
		font-weight: 650;
		letter-spacing: -0.045em;
		line-height: 1.05;
	}

	.intro > p:last-child {
		margin: 14px 0 0;
		color: #73766e;
		font-size: 14px;
	}

	form {
		display: grid;
		gap: 10px;
	}

	label {
		font-size: 12px;
		font-weight: 700;
	}

	input {
		width: 100%;
		height: 48px;
		padding: 0 14px;
		border: 1px solid #cbc9bf;
		border-radius: 10px;
		outline: none;
		background: #fff;
		transition:
			border-color 120ms ease,
			box-shadow 120ms ease;
	}

	input:focus {
		border-color: #676d60;
		box-shadow: 0 0 0 3px rgba(103, 109, 96, 0.14);
	}

	input[aria-invalid='true'] {
		border-color: #aa594e;
	}

	.form-error {
		margin: 0;
		color: #994b42;
		font-size: 12px;
	}

	button {
		height: 48px;
		margin-top: 6px;
		border: 0;
		border-radius: 10px;
		background: #33362f;
		color: #fff;
		font-weight: 700;
		cursor: pointer;
		transition:
			transform 120ms ease,
			background 120ms ease;
	}

	button:hover {
		background: #242620;
	}

	button:active {
		transform: translateY(1px);
	}

	.privacy {
		margin: 24px 0 0;
		color: #98998f;
		font-size: 11px;
		text-align: center;
	}

	@media (max-width: 480px) {
		.login-shell {
			padding: 14px;
		}

		.login-card {
			padding: 26px 22px;
		}

		.intro {
			margin-top: 46px;
		}
	}
</style>
