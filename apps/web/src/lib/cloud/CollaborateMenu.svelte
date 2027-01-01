<script lang="ts">
	import { goto } from "$app/navigation";
	import { resolve } from "$app/paths";
	import { page } from "$app/state";
	import { Button } from "@glyphtex/ui/button";
	import {
		DropdownMenu,
		DropdownMenuContent,
		DropdownMenuItem,
		DropdownMenuSeparator,
		DropdownMenuTrigger
	} from "@glyphtex/ui/dropdown-menu";
	import { live } from "@glyphtex/ui/live";
	import { reviewBridge } from "@glyphtex/ui/review";
	import { toast } from "@glyphtex/ui/sonner";
	import {
		IconChevronDown,
		IconCloudUpload,
		IconGitBranch,
		IconHistory,
		IconMessage,
		IconUsers
	} from "@tabler/icons-svelte";
	import { onMount } from "svelte";

	import type { DocumentMeta } from "$lib/documents/store";
	import ReviewExtraDialog from "$lib/review/ReviewExtraDialog.svelte";
	import { reviewStore } from "$lib/review/store.svelte";
	import { cloudEnabled } from "./config";
	import { LiveControl } from "./live-control.svelte";
	import SaveToCloudDialog from "./SaveToCloudDialog.svelte";
	import { cloudSession } from "./session.svelte";

	// One entry for everything collaborative, so the title bar keeps a single Share button beside it.
	let { document }: { document: DocumentMeta } = $props();

	// svelte-ignore state_referenced_locally
	const liveControl = new LiveControl(() => document);
	let saveOpen = $state(false);
	let extraOpen = $state(false);
	let extraTab = $state("versions");

	onMount(() => {
		liveControl.loadInfo();
		return liveControl.listen();
	});

	// Inline review highlights work whether or not the sidebar is open: load the open
	// file's comments/suggestions, hand their anchors to the editor, and answer clicks.
	$effect(() => {
		reviewStore.sync(document.remoteId ?? "", reviewBridge.path);
		reviewBridge.anchors = reviewStore.anchors;
		reviewBridge.draft = reviewStore.draft
			? { from: reviewStore.draft.from, to: reviewStore.draft.to }
			: null;
		reviewBridge.open = (kind, id) => {
			reviewStore.open = true;
			reviewStore.setView("current");
			reviewStore.select(kind, id, reviewBridge.path);
		};
		return () => {
			reviewBridge.open = undefined;
			reviewBridge.anchors = [];
			reviewBridge.draft = null;
		};
	});

	// Live editing stays on for every cloud document the server can host it for.
	$effect(() => {
		liveControl.ensure();
	});

	$effect(() => {
		const notice = liveControl.observe(live.status);
		if (notice) toast.info(notice);
	});

	// Leaving the document must not leave the next one live.
	$effect(() => () => {
		live.config = null;
	});

	async function saveToCloud() {
		await cloudSession.ensure();
		if (!cloudSession.signedIn) {
			void goto(`${resolve("/workspace/sign-in")}?next=${encodeURIComponent(page.url.pathname)}`);
			return;
		}
		saveOpen = true;
	}

	function openExtra(tab: "versions" | "git") {
		extraTab = tab;
		extraOpen = true;
	}
</script>

{#if cloudEnabled}
	{#if document.remoteId && cloudSession.signedIn}
		<DropdownMenu>
			<DropdownMenuTrigger>
				{#snippet child({ props })}
					<Button {...props} variant="ghost" size="sm" aria-label="Collaborate">
						<IconUsers />
						<span class="hidden lg:inline">Collaborate</span>
						{#if liveControl.connected}
							<span class="bg-success size-1.5 rounded-full" aria-hidden="true"></span>
							<span class="sr-only">Live editing is on</span>
						{/if}
						<IconChevronDown class="size-3 opacity-50" />
					</Button>
				{/snippet}
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" class="w-64">
				<DropdownMenuItem onSelect={() => reviewStore.toggleOpen()}>
					<IconMessage />
					<span class="flex min-w-0 flex-col">
						<span>Review</span>
						<span class="text-muted-foreground text-xs">
							{reviewStore.open ? "Hide comments and suggestions" : "Comments and suggestions"}
						</span>
					</span>
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => openExtra("versions")}>
					<IconHistory />
					<span class="flex min-w-0 flex-col">
						<span>Versions</span>
						<span class="text-muted-foreground text-xs">Snapshots and restore</span>
					</span>
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => openExtra("git")}>
					<IconGitBranch />
					<span class="flex min-w-0 flex-col">
						<span>Git</span>
						<span class="text-muted-foreground text-xs">Pull, push, and pull requests</span>
					</span>
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<div
					class="text-muted-foreground flex items-start gap-2 px-2 py-1.5 text-xs"
					role="status"
					title={liveControl.disabledReason ?? liveControl.limitText}
				>
					<span
						class="mt-1 size-1.5 shrink-0 rounded-full {liveControl.connected
							? 'bg-success'
							: 'bg-muted-foreground/50'}"
						aria-hidden="true"
					></span>
					<span>{liveControl.status}</span>
				</div>
			</DropdownMenuContent>
		</DropdownMenu>
		<ReviewExtraDialog bind:open={extraOpen} bind:tab={extraTab} {document} />
	{:else if !document.remoteId}
		<DropdownMenu>
			<DropdownMenuTrigger>
				{#snippet child({ props })}
					<Button {...props} variant="ghost" size="sm" aria-label="Collaborate">
						<IconUsers />
						<span class="hidden lg:inline">Collaborate</span>
						<IconChevronDown class="size-3 opacity-50" />
					</Button>
				{/snippet}
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" class="w-64">
				<div class="text-muted-foreground flex flex-col gap-1 px-2 py-1.5 text-xs" role="note">
					<span class="text-foreground text-sm font-medium">Comments need a cloud copy</span>
					<span>Save this project to the cloud to comment, suggest changes, and edit together.</span>
				</div>
				<DropdownMenuSeparator />
				<DropdownMenuItem onSelect={() => void saveToCloud()}>
					<IconCloudUpload />
					<span class="flex min-w-0 flex-col">
						<span>Save to cloud</span>
						<span class="text-muted-foreground text-xs">Create a cloud copy to collaborate</span>
					</span>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
		<SaveToCloudDialog bind:open={saveOpen} {document} />
	{/if}
{/if}
