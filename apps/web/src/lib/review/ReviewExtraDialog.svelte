<script lang="ts">
	import {
		Dialog,
		DialogContent,
		DialogDescription,
		DialogHeader,
		DialogTitle
	} from "@glyphtex/ui/dialog";
	import { Tabs, TabsContent, TabsList, TabsTrigger } from "@glyphtex/ui/tabs";

	import type { DocumentMeta } from "$lib/documents/store";
	import GitTab from "./GitTab.svelte";
	import VersionsTab from "./VersionsTab.svelte";

	let {
		document,
		open = $bindable(false),
		tab = $bindable("versions")
	}: { document: DocumentMeta; open?: boolean; tab?: string } = $props();
</script>

<Dialog bind:open size="lg">
	<DialogContent class="max-h-[85dvh] overflow-y-auto">
		<DialogHeader>
			<DialogTitle>Versions and Git</DialogTitle>
			<DialogDescription>
				Restore an earlier snapshot, or pull and push the linked repository.
			</DialogDescription>
		</DialogHeader>
		<Tabs bind:value={tab} variant="underline" class="flex flex-col gap-4">
			<TabsList class="w-full">
				<TabsTrigger value="versions" class="flex-1">Versions</TabsTrigger>
				<TabsTrigger value="git" class="flex-1">Git</TabsTrigger>
			</TabsList>
			<TabsContent value="versions"><VersionsTab {document} /></TabsContent>
			<TabsContent value="git"><GitTab {document} /></TabsContent>
		</Tabs>
	</DialogContent>
</Dialog>
