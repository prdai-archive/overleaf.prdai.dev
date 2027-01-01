<script lang="ts">
	import {
		Sheet,
		SheetContent,
		SheetDescription,
		SheetHeader,
		SheetTitle
	} from "@glyphtex/ui/sheet";
	import { Tabs, TabsContent, TabsList, TabsTrigger } from "@glyphtex/ui/tabs";

	import { cloudSession } from "$lib/cloud/session.svelte";
	import type { DocumentMeta } from "$lib/documents/store";
	import { Eyebrow } from "$lib/site";
	import CommentsTab from "./CommentsTab.svelte";
	import GitTab from "./GitTab.svelte";
	import SuggestionsTab from "./SuggestionsTab.svelte";
	import VersionsTab from "./VersionsTab.svelte";

	// No trigger of its own: the Collaborate menu opens it. `tab` and `revealId` are
	// lifted so a click on an editor highlight can open the matching tab, item visible.
	let {
		document,
		open = $bindable(false),
		tab = $bindable("comments"),
		revealId = $bindable("")
	}: { document: DocumentMeta; open?: boolean; tab?: string; revealId?: string } = $props();
	const available = $derived(Boolean(document.remoteId) && cloudSession.signedIn);
</script>

{#if available}
	<Sheet bind:open>
		<SheetContent class="flex w-full flex-col gap-4 sm:max-w-md">
			<SheetHeader>
				<Eyebrow label="review" />
				<SheetTitle>Comments, versions and Git</SheetTitle>
				<SheetDescription>
					Work with collaborators without touching each other's text.
				</SheetDescription>
			</SheetHeader>
			<Tabs bind:value={tab} variant="underline" class="flex min-h-0 flex-1 flex-col gap-4">
				<TabsList class="w-full">
					<TabsTrigger value="comments" class="flex-1">Comments</TabsTrigger>
					<TabsTrigger value="suggestions" class="flex-1">Suggestions</TabsTrigger>
					<TabsTrigger value="versions" class="flex-1">Versions</TabsTrigger>
					<TabsTrigger value="git" class="flex-1">Git</TabsTrigger>
				</TabsList>
				<div class="min-h-0 flex-1 overflow-y-auto pr-1">
					<TabsContent value="comments"><CommentsTab {document} bind:revealId /></TabsContent>
					<TabsContent value="suggestions"><SuggestionsTab {document} bind:revealId /></TabsContent>
					<TabsContent value="versions"><VersionsTab {document} /></TabsContent>
					<TabsContent value="git"><GitTab {document} /></TabsContent>
				</div>
			</Tabs>
		</SheetContent>
	</Sheet>
{/if}
