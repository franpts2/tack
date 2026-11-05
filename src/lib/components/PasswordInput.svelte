<script lang="ts">
	import { pop } from '$lib/motion/transitions';
	import Icon from './Icon.svelte';

	interface Props {
		id: string;
		name: string;
		label: string;
		autocomplete: 'current-password' | 'new-password';
		hint?: string;
		error?: string;
	}

	let { id, name, label, autocomplete, hint, error }: Props = $props();
	let revealed = $state(false);

	const field =
		'focus-ring h-12 w-full rounded-md border border-line-strong bg-surface px-3.5 pr-11 ' +
		'transition-colors duration-150 focus:border-ink-2 ' +
		'aria-[invalid=true]:border-danger';
</script>

<div class="flex items-baseline justify-between">
	<label class="text-xs font-bold" for={id}>{label}</label>
	{#if hint}
		<span class="text-2xs text-ink-3">{hint}</span>
	{/if}
</div>

<div class="relative">
	<input
		{id}
		{name}
		class={field}
		type={revealed ? 'text' : 'password'}
		{autocomplete}
		aria-invalid={error ? 'true' : undefined}
		aria-describedby={error ? `${id}-error` : undefined}
		required
	/>
	<button
		class="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 cursor-pointer place-items-center
			rounded-sm text-ink-3 focus-ring transition-colors duration-150 hover:bg-surface-2
			hover:text-ink"
		type="button"
		aria-label={revealed ? 'Hide password' : 'Show password'}
		aria-pressed={revealed}
		aria-controls={id}
		title={revealed ? 'Hide password' : 'Show password'}
		onclick={() => (revealed = !revealed)}
	>
		<Icon name={revealed ? 'eye-off' : 'eye'} size={17} />
	</button>
</div>

{#if error}
	<p id="{id}-error" class="m-0 text-xs text-danger" transition:pop={{ from: 0.98 }}>{error}</p>
{/if}
