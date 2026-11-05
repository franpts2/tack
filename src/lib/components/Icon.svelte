<script lang="ts">
	export type IconName =
		| 'add'
		| 'board'
		| 'check'
		| 'close'
		| 'cursor'
		| 'edit'
		| 'eye'
		| 'eye-off'
		| 'fit'
		| 'freeform'
		| 'menu'
		| 'monitor'
		| 'moon'
		| 'note'
		| 'panel-left'
		| 'stack'
		| 'sun'
		| 'trash'
		| 'zoom-in'
		| 'zoom-out';

	interface Props {
		name: IconName;
		size?: number;
		strokeWidth?: number;
	}

	let { name, size = 18, strokeWidth = 1.8 }: Props = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width={strokeWidth}
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	class="shrink-0"
>
	{#if name === 'add'}
		<path d="M12 5v14M5 12h14" />
	{:else if name === 'board'}
		<rect x="3.5" y="3.5" width="17" height="17" rx="3" />
		<path d="M8 8h3v3H8zM14 8h2v6h-2zM8 14h3v2H8z" />
	{:else if name === 'check'}
		<path d="m5 12.5 4.5 4.5L19 7" />
	{:else if name === 'close'}
		<path d="m6 6 12 12M18 6 6 18" />
	{:else if name === 'cursor'}
		<path d="m5 3 14 8-7 2-3 7Z" />
	{:else if name === 'edit'}
		<path d="m4 20 4.2-1 10.6-10.6a2.1 2.1 0 0 0-3-3L5.2 16Z" />
		<path d="m14.5 6.7 2.8 2.8" />
	{:else if name === 'eye'}
		<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
		<circle cx="12" cy="12" r="3" />
	{:else if name === 'eye-off'}
		<path d="m4 4 16 16" />
		<path d="M10.6 6.1A9.9 9.9 0 0 1 12 6c6 0 9.5 6 9.5 6a16.5 16.5 0 0 1-3.2 4.1" />
		<path d="M6.4 7.5C3.9 9.3 2.5 12 2.5 12s3.5 6 9.5 6a10.6 10.6 0 0 0 4.2-.9" />
		<path d="M10 10a2.8 2.8 0 0 0 4 4" />
	{:else if name === 'fit'}
		<path d="M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5" />
	{:else if name === 'freeform'}
		<rect x="4" y="5" width="7" height="6" rx="1.5" />
		<rect x="13" y="12" width="7" height="7" rx="1.5" />
	{:else if name === 'menu'}
		<path d="M4 7h16M4 12h16M4 17h16" />
	{:else if name === 'monitor'}
		<rect x="3" y="4" width="18" height="12" rx="2" />
		<path d="M9 20h6M12 16v4" />
	{:else if name === 'moon'}
		<path d="M20 13.4A8.2 8.2 0 0 1 10.6 4a8.4 8.4 0 1 0 9.4 9.4Z" />
	{:else if name === 'note'}
		<path
			d="M5 3.5h14a1.5 1.5 0 0 1 1.5 1.5v10L15 20.5H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5Z"
		/>
		<path d="M15 20.5V16a1 1 0 0 1 1-1h4.5" />
	{:else if name === 'panel-left'}
		<rect x="3.5" y="4" width="17" height="16" rx="2.5" />
		<path d="M9 4v16" />
	{:else if name === 'stack'}
		<rect x="5" y="4" width="14" height="5" rx="1.5" />
		<rect x="5" y="11" width="14" height="4" rx="1.5" />
		<rect x="5" y="17" width="14" height="3" rx="1.5" />
	{:else if name === 'sun'}
		<circle cx="12" cy="12" r="4" />
		<path
			d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
		/>
	{:else if name === 'trash'}
		<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" />
	{:else if name === 'zoom-in'}
		<circle cx="10.5" cy="10.5" r="6.5" />
		<path d="m16 16 4 4M10.5 7.5v6M7.5 10.5h6" />
	{:else if name === 'zoom-out'}
		<circle cx="10.5" cy="10.5" r="6.5" />
		<path d="m16 16 4 4M7.5 10.5h6" />
	{/if}
</svg>
