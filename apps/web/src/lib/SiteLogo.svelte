<script lang="ts">
	let { size = 24, class: className = "" }: { size?: number; class?: string } = $props();
</script>

<span class="inline-flex items-center gap-2 font-semibold tracking-tight {className}">
	<img src="/leaf.svg" width={size} height={size} alt="" />
	overleaf.prdai.dev
</span>
