<script lang="ts">
	import TerminalWebsite from '#lib/TerminalWebsite.svelte';
	import PhotographyGallery from '#lib/terminal/components/PhotographyGallery.svelte';

	let { data } = $props();
</script>

<TerminalWebsite {data} {PhotographyGallery} />
