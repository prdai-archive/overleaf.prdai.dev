<script lang="ts">
	import { Button } from "@glyphtex/ui/button";
	import {
		Dialog,
		DialogContent,
		DialogDescription,
		DialogFooter,
		DialogHeader,
		DialogTitle
	} from "@glyphtex/ui/dialog";
	import { toast } from "@glyphtex/ui/sonner";
	import { IconCloudUpload, IconLoader2 } from "@tabler/icons-svelte";

	import type { DocumentMeta } from "$lib/documents/store";
	import { notifyTreeChanged } from "$lib/git";
	import { linkProject } from "$lib/sync/engine";
	import { sync } from "$lib/sync/sync.svelte";
	import { cloudSession } from "./session.svelte";

	interface Props {
		document: DocumentMeta;
		open?: boolean;
		onlinked?: () => void;
	}

	let { document, open = $bindable(false), onlinked }: Props = $props();

	let linking = $state(false);

	async function link() {
		linking = true;
		try {
			const remote = await linkProject(document.id, cloudSession.activeOrgId);
			open = false;
			toast.success("Saved to the cloud. Edits now sync from this browser.");
			if (remote.unsynced?.length) toast.info(keptHere(remote.unsynced.length));
			// Reload the editor so it picks up the link (role, server id).
			notifyTreeChanged(document.id);
			onlinked?.();
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not save this to the cloud.");
		} finally {
			linking = false;
		}
	}

	const keptHere = (n: number) =>
		`${n} ${n === 1 ? "file stays" : "files stay"} in this browser: the server doesn't store images or other binary files.`;
</script>

<Dialog bind:open>
	<DialogContent class="sm:max-w-md">
		<DialogHeader>
			<DialogTitle>Save “{document.name}” to the cloud?</DialogTitle>
			<DialogDescription>
				{cloudSession.activeOrg
					? `A copy goes to ${cloudSession.activeOrg.name}. `
					: "A copy goes to your account. "}
				It stays in this browser too and keeps working offline;
				{sync.automatic ? " edits sync automatically." : " you choose when to sync."}
			</DialogDescription>
		</DialogHeader>
		<DialogFooter>
			<Button variant="ghost" onclick={() => (open = false)}>Cancel</Button>
			<Button variant="dark" disabled={linking} onclick={link}>
				{#if linking}<IconLoader2 class="animate-spin" />{:else}<IconCloudUpload />{/if}
				Save to cloud
			</Button>
		</DialogFooter>
	</DialogContent>
</Dialog>
