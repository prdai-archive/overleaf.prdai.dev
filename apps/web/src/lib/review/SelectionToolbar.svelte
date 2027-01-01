<script lang="ts">
	import { Button } from "@glyphtex/ui/button";
	import { reviewBridge } from "@glyphtex/ui/review";
	import { IconMessage, IconPencil } from "@tabler/icons-svelte";

	import { cloudSession } from "$lib/cloud/session.svelte";
	import type { DocumentMeta } from "$lib/documents/store";
	import { reviewStore } from "./store.svelte";

	let { document }: { document: DocumentMeta } = $props();

	const canComment = $derived(
		Boolean(document.remoteId) && cloudSession.signedIn && document.role !== "viewer"
	);
	const selection = $derived(reviewBridge.selection);
	const visible = $derived(
		Boolean(canComment && selection && reviewBridge.path && !reviewStore.draft)
	);

	const position = $derived.by(() => {
		const rect = selection?.rect;
		if (!rect) return null;
		const width = typeof window === "undefined" ? 1024 : window.innerWidth;
		const height = typeof window === "undefined" ? 768 : window.innerHeight;
		if (rect.bottom < 0 || rect.top > height) return null;
		return {
			left: `${Math.max(8, Math.min(width - 180, rect.left))}px`,
			top: `${Math.max(8, Math.min(height - 44, rect.bottom + 6))}px`
		};
	});

	function start(kind: "comment" | "suggestion") {
		const sel = reviewBridge.selection;
		if (!sel) return;
		reviewStore.startDraft(kind, sel);
	}
</script>

{#if visible && position}
	<div
		class="border-border bg-popover text-popover-foreground shadow-(--overlay-shadow) fixed z-40 flex items-center gap-0.5 rounded-lg border p-1"
		style:left={position.left}
		style:top={position.top}
		role="toolbar"
		tabindex="-1"
		aria-label="Review selection"
		onmousedown={(event) => event.preventDefault()}
	>
		<Button variant="ghost" size="sm" class="h-7 px-2" onclick={() => start("comment")}>
			<IconMessage size={14} /> Comment
		</Button>
		<Button variant="ghost" size="sm" class="h-7 px-2" onclick={() => start("suggestion")}>
			<IconPencil size={14} /> Suggest
		</Button>
	</div>
{/if}
