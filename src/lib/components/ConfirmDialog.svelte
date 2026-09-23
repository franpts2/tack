<script lang="ts">
	import { trapFocus } from '$lib/motion/actions';
	import { dissolve, pop } from '$lib/motion/transitions';

	interface Props {
		open: boolean;
		title: string;
		body: string;
		confirmLabel: string;
		onConfirm: () => void;
		onCancel: () => void;
	}

	let { open, title, body, confirmLabel, onConfirm, onCancel }: Props = $props();
</script>

<!--
	A confirmation costs the user a step, so it is reserved for the genuinely
	irreversible: deleting a board takes its notes and sections with it and
	there is no undo. Anything recoverable should just happen.
-->
{#if open}
	<div class="fixed inset-0 z-(--z-dialog) grid place-items-center p-5">
		<button
			class="absolute inset-0 cursor-default bg-scrim backdrop-blur-[3px]"
			aria-label="Cancel"
			tabindex="-1"
			onclick={onCancel}
			transition:dissolve={{ duration: 160 }}
		></button>

		<div
			class="relative w-[min(100%,380px)] rounded-xl border border-line bg-surface p-5
				shadow-overlay"
			role="dialog"
			aria-modal="true"
			aria-labelledby="confirm-dialog-title"
			aria-describedby="confirm-dialog-body"
			use:trapFocus={{ onEscape: onCancel }}
			transition:pop={{ from: 0.92 }}
		>
			<h2 id="confirm-dialog-title" class="m-0 text-lg font-semibold text-ink">
				{title}
			</h2>
			<p id="confirm-dialog-body" class="mt-2 mb-5 text-xs text-ink-2">
				{body}
			</p>
			<div class="flex justify-end gap-2">
				<button
					class="press cursor-pointer rounded-sm border border-line bg-surface px-3.5
						py-2 text-2xs font-semibold text-ink focus-ring transition-colors duration-150
						hover:bg-surface-2"
					onclick={onCancel}
				>
					Keep it
				</button>
				<button
					class="press cursor-pointer rounded-sm bg-danger px-3.5 py-2 text-2xs font-bold
						text-white focus-ring transition-[filter] duration-150 hover:brightness-110
						dark:text-[#2a1310]"
					onclick={onConfirm}
				>
					{confirmLabel}
				</button>
			</div>
		</div>
	</div>
{/if}
