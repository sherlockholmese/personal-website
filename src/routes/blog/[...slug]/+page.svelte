<script lang="ts">
	import TerminalWebsite from '#lib/TerminalWebsite.svelte';
	import PostReader from '#lib/terminal/components/PostReader.svelte';

	let { data } = $props();
</script>

<TerminalWebsite {data} {PostReader} />
