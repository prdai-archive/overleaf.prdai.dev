<script lang="ts">
	import { Button } from "@glyphtex/ui/button";
	import { reviewBridge } from "@glyphtex/ui/review";
	import { toast } from "@glyphtex/ui/sonner";
	import { IconCheck, IconTrash, IconX } from "@tabler/icons-svelte";

	import { type ReviewSuggestion, cloud } from "$lib/cloud/api";
	import { cloudSession } from "$lib/cloud/session.svelte";
	import type { DocumentMeta } from "$lib/documents/store";
	import { locate } from "./anchor";
	import { suggestionChange, when } from "./format";
	import { reviewStore } from "./store.svelte";

	let {
		suggestion,
		document,
		selected
	}: {
		suggestion: ReviewSuggestion;
		document: DocumentMeta;
		selected: boolean;
	} = $props();

	const remoteId = $derived(document.remoteId ?? "");
	const canDecide = $derived(document.role === "owner" || document.role === "editor");
	const me = $derived(cloudSession.user?.id);
	const change = $derived(suggestionChange(suggestion));

	let busy = $state(false);

	async function run(task: () => Promise<unknown>, failure: string, after?: () => void) {
		busy = true;
		try {
			await task();
			after?.();
			reviewStore.reload();
		} catch (error) {
			toast.error(error instanceof Error ? error.message : failure);
		} finally {
			busy = false;
		}
	}

	function jump() {
		const text = reviewBridge.editor?.docText?.() ?? "";
		const spot = locate(text, {
			from: suggestion.anchorFrom,
			to: suggestion.anchorTo,
			quote: suggestion.quote
		});
		if (spot) reviewBridge.editor?.selectRange(spot.from, spot.to);
		else toast.info("The text this suggestion was about has changed or been removed.");
	}

	function activate() {
		reviewStore.select("suggestion", suggestion.id, suggestion.path);
		jump();
	}

	function onCardClick(event: MouseEvent) {
		const target = event.target as HTMLElement | null;
		if (target?.closest("[data-card-controls], button, textarea, input, form, a, label")) return;
		activate();
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.target !== event.currentTarget) return;
		if (event.key !== "Enter" && event.key !== " ") return;
		event.preventDefault();
		activate();
	}

	/** Applies the change in the editor first (so saves and live rooms see it), then records the decision. */
	function accept() {
		const editor = reviewBridge.editor;
		const spot = locate(editor?.docText?.() ?? "", {
			from: suggestion.anchorFrom,
			to: suggestion.anchorTo,
			quote: suggestion.quote
		});
		if (!editor || !spot) {
			toast.error(
				"The text this suggestion was about has changed, so it can't be applied. Reject it or ask for a new one."
			);
			return;
		}
		editor.replaceRange(spot.from, spot.to, suggestion.replacement);
		void run(
			() => cloud.review.decide(remoteId, suggestion.id, "accepted"),
			"Applied, but could not record the decision.",
			() => reviewStore.clearSelection(suggestion.id)
		);
	}

	function reject() {
		void run(
			() => cloud.review.decide(remoteId, suggestion.id, "rejected"),
			"Could not reject it.",
			() => reviewStore.clearSelection(suggestion.id)
		);
	}

	function withdraw() {
		void run(
			() => cloud.review.withdraw(remoteId, suggestion.id),
			"Could not withdraw it.",
			() => reviewStore.clearSelection(suggestion.id)
		);
	}
</script>

<div
	id={`review-suggestion-${suggestion.id}`}
	role="button"
	tabindex="0"
	onclick={onCardClick}
	onkeydown={onKeydown}
	class="border-border bg-background flex cursor-pointer flex-col gap-2 rounded-xl border p-3 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring {selected
		? 'ring-primary ring-2'
		: ''}"
>
	<div class="text-muted-foreground flex items-center justify-between gap-2 text-xs">
		<span class="text-foreground truncate font-medium">{suggestion.authorName}</span>
		<span class="shrink-0">{when(suggestion.createdAt)}</span>
	</div>

	{#if change.kind === "added"}
		<p class="text-muted-foreground text-xs">Added:</p>
		<p class="bg-primary/10 text-foreground rounded-md px-2 py-1 font-mono text-xs whitespace-pre-wrap">
			{change.replacement}
		</p>
	{:else if change.kind === "deleted"}
		<p class="text-muted-foreground text-xs">Deleted:</p>
		<p
			class="bg-destructive/10 text-foreground rounded-md px-2 py-1 font-mono text-xs line-through whitespace-pre-wrap"
		>
			{change.quote}
		</p>
	{:else}
		<p class="text-muted-foreground text-xs">Changed:</p>
		<div class="flex flex-wrap items-center gap-1">
			<span
				class="bg-destructive/10 text-foreground rounded-md px-2 py-1 font-mono text-xs line-through whitespace-pre-wrap"
			>
				{change.quote}
			</span>
			<span class="text-muted-foreground text-xs">to</span>
			<span class="bg-primary/10 text-foreground rounded-md px-2 py-1 font-mono text-xs whitespace-pre-wrap">
				{change.replacement}
			</span>
		</div>
	{/if}

	<div class="flex flex-wrap items-center gap-1" data-card-controls>
		{#if canDecide}
			<Button variant="dark" size="sm" disabled={busy} onclick={accept}>
				<IconCheck /> Accept
			</Button>
			<Button variant="outline" size="sm" disabled={busy} onclick={reject}>
				<IconX /> Reject
			</Button>
		{/if}
		{#if suggestion.authorId === me}
			<Button variant="ghost" size="sm" disabled={busy} onclick={withdraw}>
				<IconTrash /> Withdraw
			</Button>
		{/if}
	</div>
</div>
