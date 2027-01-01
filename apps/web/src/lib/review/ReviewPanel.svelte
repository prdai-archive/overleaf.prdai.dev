<script lang="ts">
	import { Button } from "@glyphtex/ui/button";
	import { reviewBridge } from "@glyphtex/ui/review";
	import { Skeleton } from "@glyphtex/ui/skeleton";
	import { IconList, IconMessage, IconX } from "@tabler/icons-svelte";
	import { onDestroy } from "svelte";

	import type { ReviewComment, ReviewSuggestion } from "$lib/cloud/api";
	import { cloudSession } from "$lib/cloud/session.svelte";
	import type { DocumentMeta } from "$lib/documents/store";
	import { locate } from "./anchor";
	import CommentCard from "./CommentCard.svelte";
	import DraftCard from "./DraftCard.svelte";
	import OverviewList from "./OverviewList.svelte";
	import { reviewStore } from "./store.svelte";
	import SuggestionCard from "./SuggestionCard.svelte";

	let { document, onopenfile }: { document: DocumentMeta; onopenfile?: (path: string) => void } =
		$props();

	const available = $derived(Boolean(document.remoteId) && cloudSession.signedIn);
	const open = $derived(reviewStore.open);
	const loading = $derived(reviewStore.loading);
	const failed = $derived(reviewStore.failed);

	const openCount = $derived(
		reviewStore.comments.filter((c) => !c.parentId && !c.resolvedAt).length +
			reviewStore.suggestions.filter((s) => s.status === "pending").length
	);

	type Entry =
		| { kind: "draft"; key: string; at: number; seq: number }
		| {
				kind: "comment";
				key: string;
				at: number;
				seq: number;
				comment: ReviewComment;
				replies: ReviewComment[];
		  }
		| {
				kind: "suggestion";
				key: string;
				at: number;
				seq: number;
				suggestion: ReviewSuggestion;
		  };

	const ordered = $derived.by(() => {
		const text = reviewBridge.editor?.docText?.() ?? "";
		const position = (from: number | null, to: number | null, quote: string | null) => {
			if (from === null || to === null) return Number.POSITIVE_INFINITY;
			if (!text) return from;
			const spot = locate(text, { from, to, quote });
			return spot?.from ?? Number.POSITIVE_INFINITY;
		};
		const entries: Entry[] = [];
		let seq = 0;
		const draft = reviewStore.draft;
		if (draft) entries.push({ kind: "draft", key: "draft", at: draft.from, seq: seq++ });
		const roots = reviewStore.comments.filter((c) => !c.parentId);
		for (const comment of roots) {
			entries.push({
				kind: "comment",
				key: `comment-${comment.id}`,
				at: position(comment.anchorFrom, comment.anchorTo, comment.quote),
				seq: seq++,
				comment,
				replies: reviewStore.comments.filter((r) => r.parentId === comment.id)
			});
		}
		for (const suggestion of reviewStore.suggestions) {
			if (suggestion.status !== "pending") continue;
			entries.push({
				kind: "suggestion",
				key: `suggestion-${suggestion.id}`,
				at: position(suggestion.anchorFrom, suggestion.anchorTo, suggestion.quote),
				seq: seq++,
				suggestion
			});
		}
		return entries.sort((a, b) => a.at - b.at || a.seq - b.seq);
	});

	let listEl = $state<HTMLDivElement>();

	function isSelected(kind: "comment" | "suggestion", id: string) {
		const sel = reviewStore.selected;
		return Boolean(sel && sel.kind === kind && sel.id === id);
	}

	$effect(() => {
		const sel = reviewStore.selected;
		if (!sel) return;
		void ordered;
		const el = globalThis.document.getElementById(`review-${sel.kind}-${sel.id}`);
		if (!el || !listEl) return;
		// Scroll only the list: scrollIntoView also shifts every clipped ancestor.
		const card = el.getBoundingClientRect();
		const list = listEl.getBoundingClientRect();
		if (card.top < list.top) listEl.scrollTop -= list.top - card.top;
		else if (card.bottom > list.bottom) listEl.scrollTop += card.bottom - list.bottom;
	});

	onDestroy(() => reviewStore.reset());

	const WIDTH_PX = 336;
	const GAP_PX = 6;
</script>

{#if available}
	<div
		class="shrink-0 overflow-hidden transition-[width] duration-(--duration-slow) ease-(--ease-out) motion-reduce:transition-none {open
			? ''
			: 'pointer-events-none'}"
		style:width={open ? `${WIDTH_PX + GAP_PX}px` : '0px'}
		aria-hidden={!open}
	>
		<aside
			class="bg-sidebar ml-1.5 flex h-full min-h-0 flex-col overflow-hidden rounded-xl"
			style:width={`${WIDTH_PX}px`}
			aria-label="Review"
		>
			<header class="flex h-10 shrink-0 items-center gap-2 px-2 pl-3">
				<h2 class="text-foreground truncate text-xs font-medium">Review</h2>
				{#if openCount}
					<span class="text-muted-foreground text-xs tabular-nums">{openCount} open</span>
				{/if}
				<div class="flex-1"></div>
				<Button
					variant="ghost"
					size="icon-sm"
					title="Close review"
					aria-label="Close review"
					onclick={() => (reviewStore.open = false)}
				>
					<IconX />
				</Button>
			</header>

			<div bind:this={listEl} class="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
				{#if reviewStore.view === "overview"}
					<OverviewList {onopenfile} />
				{:else if !reviewBridge.path}
					<p class="text-muted-foreground text-sm">Open a text file to see its review.</p>
				{:else if loading}
					<div class="flex flex-col gap-2" role="status" aria-busy="true">
						<Skeleton class="h-16 w-full rounded-lg" />
						<Skeleton class="h-16 w-full rounded-lg" />
						<span class="sr-only">Loading review</span>
					</div>
				{:else if failed}
					<p class="text-destructive-strong text-sm" role="alert">Could not load the review.</p>
					<Button variant="outline" size="sm" class="self-start" onclick={() => reviewStore.reload()}>
						Try again
					</Button>
				{:else}
					{#if ordered.length === 0}
						<p class="text-muted-foreground text-sm">
							No comments or suggestions on {reviewBridge.path} yet. Select text in the editor to add
							one.
						</p>
					{/if}
					<div class="flex flex-col gap-2">
						{#each ordered as entry (entry.key)}
							{#if entry.kind === "draft"}
								{#if reviewStore.draft}
									<DraftCard draft={reviewStore.draft} {document} />
								{/if}
							{:else if entry.kind === "comment"}
								<CommentCard
									comment={entry.comment}
									replies={entry.replies}
									{document}
									selected={isSelected("comment", entry.comment.id)}
								/>
							{:else}
								<SuggestionCard
									suggestion={entry.suggestion}
									{document}
									selected={isSelected("suggestion", entry.suggestion.id)}
								/>
							{/if}
						{/each}
					</div>
				{/if}
			</div>

			<div class="border-border flex shrink-0 gap-1 border-t p-1.5" role="group" aria-label="Review views">
				<button
					type="button"
					class="flex h-7 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-xs transition-colors {reviewStore.view ===
					'current'
						? 'bg-muted text-foreground font-medium'
						: 'text-muted-foreground hover:bg-muted hover:text-foreground'}"
					aria-pressed={reviewStore.view === "current"}
					onclick={() => reviewStore.setView("current")}
				>
					<IconMessage size={13} /> Current file
				</button>
				<button
					type="button"
					class="flex h-7 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-xs transition-colors {reviewStore.view ===
					'overview'
						? 'bg-muted text-foreground font-medium'
						: 'text-muted-foreground hover:bg-muted hover:text-foreground'}"
					aria-pressed={reviewStore.view === "overview"}
					onclick={() => reviewStore.setView("overview")}
				>
					<IconList size={13} /> Overview
				</button>
			</div>
		</aside>
	</div>
{/if}
