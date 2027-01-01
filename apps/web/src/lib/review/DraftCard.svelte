<script lang="ts">
	import { Button } from "@glyphtex/ui/button";
	import { reviewBridge } from "@glyphtex/ui/review";
	import { toast } from "@glyphtex/ui/sonner";
	import { Textarea } from "@glyphtex/ui/textarea";
	import { IconLoader2 } from "@tabler/icons-svelte";

	import { cloud } from "$lib/cloud/api";
	import type { DocumentMeta } from "$lib/documents/store";
	import { locate } from "./anchor";
	import { reviewStore, type ReviewDraft } from "./store.svelte";

	let { draft, document }: { draft: ReviewDraft; document: DocumentMeta } = $props();

	const remoteId = $derived(document.remoteId ?? "");
	const isSuggestion = $derived(draft.kind === "suggestion");

	let busy = $state(false);
	let field = $state<HTMLTextAreaElement | null>(null);

	$effect(() => {
		if (!field) return;
		field.focus();
		const end = field.value.length;
		field.setSelectionRange(end, end);
	});

	function spotOf() {
		const text = reviewBridge.editor?.docText?.() ?? "";
		const spot = locate(text, { from: draft.from, to: draft.to, quote: draft.quote });
		return { from: spot?.from ?? draft.from, to: spot?.to ?? draft.to };
	}

	async function submit() {
		if (busy) return;
		if (draft.kind === "comment" && !draft.body.trim()) return;
		if (draft.kind === "suggestion" && draft.replacement === draft.quote) return;
		busy = true;
		try {
			const spot = spotOf();
			if (draft.kind === "comment") {
				await cloud.review.addComment(remoteId, {
					path: draft.path,
					body: draft.body.trim(),
					quote: draft.quote.slice(0, 2000),
					from: spot.from,
					to: spot.to
				});
			} else {
				await cloud.review.suggest(remoteId, {
					path: draft.path,
					quote: draft.quote,
					replacement: draft.replacement,
					from: spot.from,
					to: spot.to
				});
			}
			reviewStore.dismissDraft();
			reviewStore.reload();
		} catch (error) {
			toast.error(
				error instanceof Error
					? error.message
					: draft.kind === "comment"
						? "Could not post the comment."
						: "Could not send the suggestion."
			);
		} finally {
			busy = false;
		}
	}
</script>

<article class="border-primary bg-background flex flex-col gap-2 rounded-xl border p-3 ring-2 ring-primary">
	{#if draft.quote}
		<div class="border-border text-muted-foreground line-clamp-3 border-l-2 pl-2 font-mono text-xs">
			{draft.quote}
		</div>
	{/if}
	{#if isSuggestion}
		<Textarea
			bind:ref={field}
			rows={3}
			class="font-mono text-xs"
			placeholder="Replacement text (leave empty to delete)"
			aria-label="Suggested replacement"
			bind:value={draft.replacement}
		/>
		<p class="text-muted-foreground text-xs">Leave empty to suggest deleting the selected text.</p>
	{:else}
		<Textarea
			bind:ref={field}
			rows={3}
			placeholder="Add a comment"
			aria-label="New comment"
			bind:value={draft.body}
		/>
	{/if}
	<div class="flex items-center gap-1.5">
		<Button
			variant="dark"
			size="sm"
			disabled={busy ||
				(isSuggestion ? draft.replacement === draft.quote : !draft.body.trim())}
			onclick={submit}
		>
			{#if busy}<IconLoader2 class="animate-spin" />{/if}
			{isSuggestion ? "Suggest" : "Comment"}
		</Button>
		<Button variant="ghost" size="sm" disabled={busy} onclick={() => reviewStore.dismissDraft()}>
			Cancel
		</Button>
	</div>
</article>
