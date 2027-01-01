<script lang="ts">
	import { Button } from "@glyphtex/ui/button";
	import { Skeleton } from "@glyphtex/ui/skeleton";
	import { IconFileText } from "@tabler/icons-svelte";

	import { suggestionChange, when } from "./format";
	import { reviewStore } from "./store.svelte";

	type OverviewItem = {
		kind: "comment" | "suggestion";
		id: string;
		path: string;
		author: string;
		at: string;
		quote: string | null;
		body: string;
		replacement: string;
		anchor: number | null;
	};

	let { onopenfile }: { onopenfile?: (path: string) => void } = $props();

	const loading = $derived(reviewStore.overviewLoading);
	const failed = $derived(reviewStore.overviewFailed);

	const groups = $derived.by(() => {
		const byPath = new Map<string, OverviewItem[]>();
		const add = (item: OverviewItem) => {
			const list = byPath.get(item.path);
			if (list) list.push(item);
			else byPath.set(item.path, [item]);
		};
		for (const c of reviewStore.overviewComments) {
			if (c.parentId || c.resolvedAt) continue;
			add({
				kind: "comment",
				id: c.id,
				path: c.path,
				author: c.authorName,
				at: c.createdAt,
				quote: c.quote,
				body: c.body,
				replacement: "",
				anchor: c.anchorFrom
			});
		}
		for (const s of reviewStore.overviewSuggestions) {
			if (s.status !== "pending") continue;
			add({
				kind: "suggestion",
				id: s.id,
				path: s.path,
				author: s.authorName,
				at: s.createdAt,
				quote: s.quote,
				body: "",
				replacement: s.replacement,
				anchor: s.anchorFrom
			});
		}
		return [...byPath.entries()]
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([path, items]) => ({
				path,
				items: items.sort((a, b) => (a.anchor ?? Infinity) - (b.anchor ?? Infinity))
			}));
	});

	function isSelected(item: OverviewItem) {
		const sel = reviewStore.selected;
		return Boolean(sel && sel.kind === item.kind && sel.id === item.id && sel.path === item.path);
	}

	function openItem(item: OverviewItem) {
		reviewStore.select(item.kind, item.id, item.path);
		reviewStore.setView("current");
		onopenfile?.(item.path);
	}
</script>

<div class="flex flex-col gap-4">
	{#if loading}
		<div class="flex flex-col gap-2" role="status" aria-busy="true">
			<Skeleton class="h-16 w-full rounded-lg" />
			<Skeleton class="h-16 w-full rounded-lg" />
			<span class="sr-only">Loading project review</span>
		</div>
	{:else if failed}
		<p class="text-destructive-strong text-sm" role="alert">Could not load the project review.</p>
		<Button variant="outline" size="sm" class="self-start" onclick={() => reviewStore.setView("overview")}>
			Try again
		</Button>
	{:else if groups.length === 0}
		<p class="text-muted-foreground text-sm">
			No open comments or pending suggestions in this project.
		</p>
	{:else}
		{#each groups as group (group.path)}
			<section class="flex flex-col gap-2">
				<h3 class="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
					<IconFileText size={13} class="shrink-0" />
					<span class="truncate font-mono">{group.path}</span>
					<span class="ml-auto shrink-0 tabular-nums">{group.items.length}</span>
				</h3>
				{#each group.items as item (`${item.kind}-${item.id}`)}
					{@const change = item.kind === "suggestion"
						? suggestionChange({ quote: item.quote ?? "", replacement: item.replacement })
						: null}
					<button
						type="button"
						class="border-border bg-background hover:bg-muted flex w-full flex-col gap-1.5 rounded-xl border p-3 text-left transition-colors {isSelected(
							item
						)
							? 'ring-primary ring-2'
							: ''}"
						onclick={() => openItem(item)}
					>
						<span class="text-muted-foreground flex items-center justify-between gap-2 text-xs">
							<span class="text-foreground truncate font-medium">{item.author}</span>
							<span class="shrink-0">{when(item.at)}</span>
						</span>
						{#if item.kind === "comment"}
							{#if item.quote}
								<span
									class="border-border text-muted-foreground line-clamp-2 border-l-2 pl-2 font-mono text-xs"
								>
									{item.quote}
								</span>
							{/if}
							<span class="text-foreground line-clamp-3 text-sm text-pretty whitespace-pre-wrap">
								{item.body}
							</span>
						{:else if change}
							{#if change.kind === "added"}
								<span class="text-muted-foreground text-xs">Added:</span>
								<span class="bg-primary/10 text-foreground line-clamp-2 rounded-md px-2 py-1 font-mono text-xs">
									{change.replacement}
								</span>
							{:else if change.kind === "deleted"}
								<span class="text-muted-foreground text-xs">Deleted:</span>
								<span
									class="bg-destructive/10 text-foreground line-clamp-2 rounded-md px-2 py-1 font-mono text-xs line-through"
								>
									{change.quote}
								</span>
							{:else}
								<span class="text-muted-foreground text-xs">Changed:</span>
								<span class="flex flex-wrap items-center gap-1">
									<span
										class="bg-destructive/10 text-foreground line-clamp-2 rounded-md px-2 py-1 font-mono text-xs line-through"
									>
										{change.quote}
									</span>
									<span class="text-muted-foreground text-xs">to</span>
									<span class="bg-primary/10 text-foreground line-clamp-2 rounded-md px-2 py-1 font-mono text-xs">
										{change.replacement}
									</span>
								</span>
							{/if}
						{/if}
					</button>
				{/each}
			</section>
		{/each}
	{/if}
</div>
