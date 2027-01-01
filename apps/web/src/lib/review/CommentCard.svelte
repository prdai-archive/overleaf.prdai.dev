<script lang="ts">
	import { Button } from "@glyphtex/ui/button";
	import { reviewBridge } from "@glyphtex/ui/review";
	import { toast } from "@glyphtex/ui/sonner";
	import { Textarea } from "@glyphtex/ui/textarea";
	import { IconCheck, IconRestore, IconTrash } from "@tabler/icons-svelte";

	import { type ReviewComment, cloud } from "$lib/cloud/api";
	import { cloudSession } from "$lib/cloud/session.svelte";
	import type { DocumentMeta } from "$lib/documents/store";
	import { locate } from "./anchor";
	import { when } from "./format";
	import { reviewStore } from "./store.svelte";

	let {
		comment,
		replies,
		document,
		selected
	}: {
		comment: ReviewComment;
		replies: ReviewComment[];
		document: DocumentMeta;
		selected: boolean;
	} = $props();

	const remoteId = $derived(document.remoteId ?? "");
	const canComment = $derived(document.role !== "viewer");
	const canWrite = $derived(document.role === "owner" || document.role === "editor");
	const me = $derived(cloudSession.user?.id);
	const canResolve = $derived(canComment && (comment.authorId === me || canWrite));
	const canDelete = $derived(comment.authorId === me || document.role === "owner");

	let busy = $state(false);
	let reply = $state("");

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
		if (comment.anchorFrom === null || comment.anchorTo === null) return;
		const text = reviewBridge.editor?.docText?.() ?? "";
		const spot = locate(text, {
			from: comment.anchorFrom,
			to: comment.anchorTo,
			quote: comment.quote
		});
		if (spot) reviewBridge.editor?.selectRange(spot.from, spot.to);
		else toast.info("The text this comment was about has changed or been removed.");
	}

	function activate() {
		reviewStore.select("comment", comment.id, comment.path);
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

	function sendReply(event: SubmitEvent) {
		event.preventDefault();
		const body = reply.trim();
		if (!body) return;
		void run(async () => {
			await cloud.review.addComment(remoteId, {
				path: comment.path,
				body,
				parentId: comment.id
			});
			reply = "";
		}, "Could not post the reply.");
	}

	function remove() {
		void run(
			() => cloud.review.removeComment(remoteId, comment.id),
			"Could not delete the thread.",
			() => reviewStore.clearSelection(comment.id)
		);
	}
</script>

<div
	id={`review-comment-${comment.id}`}
	role="button"
	tabindex="0"
	onclick={onCardClick}
	onkeydown={onKeydown}
	class="border-border bg-background flex cursor-pointer flex-col gap-2 rounded-xl border p-3 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring {selected
		? 'ring-primary ring-2'
		: ''} {comment.resolvedAt ? 'opacity-60' : ''}"
>
	<div class="text-muted-foreground flex items-center justify-between gap-2 text-xs">
		<span class="text-foreground truncate font-medium">{comment.authorName}</span>
		<span class="shrink-0">{when(comment.createdAt)}{comment.resolvedAt ? " · resolved" : ""}</span>
	</div>
	{#if comment.quote}
		<button
			type="button"
			class="border-border text-muted-foreground hover:text-foreground line-clamp-2 border-l-2 pl-2 text-left font-mono text-xs"
			onclick={(event) => {
				event.stopPropagation();
				activate();
			}}
		>
			{comment.quote}
		</button>
	{/if}
	<p class="text-foreground text-sm text-pretty whitespace-pre-wrap">{comment.body}</p>

	{#each replies as r (r.id)}
		<div class="border-border border-t border-dashed pt-2">
			<p class="text-foreground text-sm text-pretty whitespace-pre-wrap">{r.body}</p>
			<p class="text-muted-foreground text-xs">{r.authorName} · {when(r.createdAt)}</p>
		</div>
	{/each}

	{#if canComment && !comment.resolvedAt}
		<form class="flex items-end gap-1.5" onsubmit={sendReply}>
			<Textarea
				rows={1}
				size="sm"
				class="min-h-0 flex-1 resize-none"
				placeholder="Write a reply"
				aria-label={`Reply to ${comment.authorName}`}
				bind:value={reply}
			/>
			<Button type="submit" variant="dark" size="sm" disabled={busy || !reply.trim()}>
				Reply
			</Button>
		</form>
	{/if}

	<div class="flex flex-wrap items-center gap-1" data-card-controls>
		{#if canResolve}
			<Button
				variant="ghost"
				size="sm"
				disabled={busy}
				onclick={() =>
					void run(
						() => cloud.review.resolve(remoteId, comment.id, !comment.resolvedAt),
						"Could not update the thread."
					)}
			>
				{#if comment.resolvedAt}<IconRestore /> Reopen{:else}<IconCheck /> Resolve{/if}
			</Button>
		{/if}
		{#if canDelete}
			<Button
				variant="ghost"
				size="sm"
				disabled={busy}
				aria-label="Delete thread"
				title="Delete thread"
				onclick={remove}
			>
				<IconTrash />
			</Button>
		{/if}
	</div>
</div>
