<script lang="ts">
	import { goto } from "$app/navigation";
	import { resolve } from "$app/paths";
	import { page } from "$app/state";
	import { Button } from "@glyphtex/ui/button";
	import { toast } from "@glyphtex/ui/sonner";
	import { Tooltip, TooltipContent, TooltipTrigger } from "@glyphtex/ui/tooltip";
	import {
		IconAlertTriangle,
		IconCloudCheck,
		IconCloudUpload,
		IconLoader2,
		IconRefresh,
		IconUserPlus
	} from "@tabler/icons-svelte";
	import { onMount } from "svelte";

	import type { DocumentMeta } from "$lib/documents/store";
	import { sync } from "$lib/sync/sync.svelte";
	import { cloudEnabled } from "./config";
	import SaveToCloudDialog from "./SaveToCloudDialog.svelte";
	import { cloudSession } from "./session.svelte";
	import ShareDialog from "./ShareDialog.svelte";

	interface Props {
		document: DocumentMeta;
		/** Open the share dialog on mount (arriving from a "share" link). */
		initiallyOpen?: boolean;
	}

	let { document, initiallyOpen = false }: Props = $props();

	let shareOpen = $state(false);
	let linkOpen = $state(false);
	/** Whether to open sharing once the copy is linked; "Save to cloud" alone doesn't. */
	let thenShare = $state(false);

	const linked = $derived(Boolean(document.remoteId));
	const syncState = $derived(sync.state.get(document.id));
	const conflicts = $derived(document.conflicts?.length ?? 0);

	onMount(() => {
		void cloudSession.ensure();
		if (initiallyOpen && linked) shareOpen = true;
	});

	async function requireSignIn() {
		// A click can beat the first session read; wait for it instead of assuming signed out.
		await cloudSession.ensure();
		if (cloudSession.signedIn) return true;
		void goto(`${resolve("/workspace/sign-in")}?next=${encodeURIComponent(page.url.pathname)}`);
		return false;
	}

	async function share() {
		if (!(await requireSignIn())) return;
		if (linked) shareOpen = true;
		else {
			thenShare = true;
			linkOpen = true;
		}
	}

	const keptHere = (n: number) =>
		`${n} ${n === 1 ? "file stays" : "files stay"} in this browser: the server doesn't store images or other binary files.`;

	async function syncNow() {
		try {
			const r = await sync.run(document.id);
			if (r.conflicts.length) {
				toast.warning(
					`${r.conflicts.length} ${r.conflicts.length === 1 ? "file was" : "files were"} edited in two places. The server version sits beside yours as "(server copy)".`
				);
			} else toast.success(r.pushed || r.pulled ? "Synced." : "Already up to date.");
			if (r.unsynced.length) toast.info(keptHere(r.unsynced.length));
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Sync failed.");
		}
	}

	const label = $derived(
		syncState === "syncing"
			? "Syncing…"
			: syncState === "error"
				? (sync.errors.get(document.id) ?? "Sync failed")
				: conflicts || syncState === "conflict"
					? "Some files need a decision"
					: sync.automatic
						? "Synced automatically"
						: "Sync now"
	);
</script>

{#if cloudEnabled}
	<!-- Automatic sync is quiet: the button only shows for manual sync or when something needs a look. -->
	{#if linked && (!sync.automatic || syncState === "syncing" || syncState === "error" || conflicts)}
		<Tooltip delayDuration={300}>
			<TooltipTrigger>
				{#snippet child({ props })}
					<Button
						{...props}
						variant="ghost"
						size="icon-sm"
						aria-label={label}
						disabled={syncState === "syncing"}
						onclick={syncNow}
					>
						{#if syncState === "syncing"}<IconLoader2 class="animate-spin" />
						{:else if syncState === "error" || conflicts}<IconAlertTriangle class="text-warning-strong" />
						{:else if sync.automatic}<IconCloudCheck />
						{:else}<IconRefresh />{/if}
					</Button>
				{/snippet}
			</TooltipTrigger>
			<TooltipContent side="bottom">{label}</TooltipContent>
		</Tooltip>
	{:else if cloudSession.signedIn}
		<Button
			variant="ghost"
			size="sm"
			onclick={() => {
				thenShare = false;
				linkOpen = true;
			}}
		>
			<IconCloudUpload /> <span class="hidden lg:inline">Save to cloud</span>
		</Button>
	{/if}
	<Button variant="ghost" size="sm" onclick={share} aria-haspopup="dialog">
		<IconUserPlus /> <span class="hidden lg:inline">Share</span>
	</Button>

	{#if linked}
		<ShareDialog bind:open={shareOpen} {document} />
	{/if}

	<SaveToCloudDialog
		bind:open={linkOpen}
		{document}
		onlinked={() => {
			if (!thenShare) return;
			thenShare = false;
			shareOpen = true;
		}}
	/>
{/if}
