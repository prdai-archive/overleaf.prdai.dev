<script lang="ts">
	import { browser } from "$app/environment";
	import { resolve } from "$app/paths";
	import { Button } from "@glyphtex/ui/button";
	import { IconArrowLeft, IconCheck, IconCopy, IconKey, IconLoader2 } from "@tabler/icons-svelte";
	import { onMount } from "svelte";

	import CloudPage from "$lib/cloud/CloudPage.svelte";
	import { cloudEnabled } from "$lib/cloud/config";
	import { cloudSession } from "$lib/cloud/session.svelte";

	const TOKEN_ENDPOINT = "/api/mcp/token";
	const MCP_PATH = "/api/mcp";
	const SIGN_IN_HREF = "/workspace/sign-in?next=%2Fworkspace%2Fmcp";
	const COPY_RESET_MS = 2000;

	interface TokenResult {
		token: string;
		expiresAt: string;
	}

	type CopyTarget = "endpoint" | "token";

	let generating = $state(false);
	let tokenResult = $state<TokenResult | null>(null);
	let errorMessage = $state<string | null>(null);
	let copied = $state<CopyTarget | null>(null);
	let copyTimer: ReturnType<typeof setTimeout> | undefined;

	const endpointUrl = $derived(browser ? `${location.origin}${MCP_PATH}` : MCP_PATH);
	const checking = $derived(
		cloudEnabled && (cloudSession.status === "idle" || cloudSession.status === "loading")
	);

	onMount(() => {
		if (cloudEnabled) void cloudSession.ensure();
		return () => clearTimeout(copyTimer);
	});

	function parseErrorTitle(body: unknown): string | null {
		if (typeof body !== "object" || body === null) return null;
		const title = (body as { title?: unknown }).title;
		return typeof title === "string" && title.trim() ? title : null;
	}

	function parseTokenResult(body: unknown): TokenResult | null {
		if (typeof body !== "object" || body === null) return null;
		const { token, expiresAt } = body as { token?: unknown; expiresAt?: unknown };
		if (typeof token !== "string" || typeof expiresAt !== "string") return null;
		return { token, expiresAt };
	}

	function formatExpiry(iso: string): string {
		const date = new Date(iso);
		return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
	}

	async function generateToken() {
		if (generating) return;
		generating = true;
		errorMessage = null;
		try {
			const response = await fetch(TOKEN_ENDPOINT, {
				method: "POST",
				credentials: "include",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({})
			});
			const body: unknown = await response.json().catch(() => null);
			if (!response.ok) {
				errorMessage = parseErrorTitle(body) ?? "Could not generate an MCP token.";
				return;
			}
			const parsed = parseTokenResult(body);
			if (!parsed) {
				errorMessage = "Unexpected response from the server.";
				return;
			}
			tokenResult = parsed;
		} catch {
			errorMessage = "Could not reach the server. Try again.";
		} finally {
			generating = false;
		}
	}

	async function copyText(target: CopyTarget, value: string) {
		try {
			await navigator.clipboard.writeText(value);
			copied = target;
			clearTimeout(copyTimer);
			copyTimer = setTimeout(() => {
				copied = null;
			}, COPY_RESET_MS);
		} catch {
			errorMessage = "Could not copy to the clipboard.";
		}
	}
</script>

{#snippet back()}
	<Button variant="ghost" size="sm" class="-ml-2.5" href={resolve('/workspace')}>
		<IconArrowLeft /> Back to projects
	</Button>
{/snippet}

<CloudPage
	title="MCP access"
	description="Connect an MCP client to this workspace over Streamable HTTP."
	footer={back}
>
	{#if !cloudEnabled}
		<p class="text-muted-foreground text-sm">
			Accounts are not configured on this instance, so MCP tokens are unavailable.
		</p>
	{:else if checking}
		<div class="flex justify-center py-8" role="status" aria-label="Loading">
			<IconLoader2 class="animate-spin" />
		</div>
	{:else if !cloudSession.signedIn}
		<div class="flex flex-col gap-4">
			<p class="text-muted-foreground text-sm">
				Sign in to generate a bearer token for the workspace MCP endpoint.
			</p>
			<Button variant="dark" href={SIGN_IN_HREF} class="self-start">Sign in</Button>
		</div>
	{:else}
		<div class="flex flex-col gap-5">
			<div class="flex flex-col gap-1.5">
				<span class="text-foreground text-sm font-medium">Streamable HTTP endpoint</span>
				<div class="border-border bg-muted flex items-center gap-2 rounded-lg border px-3 py-2">
					<code class="text-foreground min-w-0 flex-1 truncate font-mono text-xs">
						{endpointUrl}
					</code>
					<Button
						variant="outline"
						size="sm"
						onclick={() => copyText("endpoint", endpointUrl)}
					>
						{#if copied === "endpoint"}
							<IconCheck /> Copied
						{:else}
							<IconCopy /> Copy
						{/if}
					</Button>
				</div>
			</div>

			<div class="bg-tint flex flex-col gap-1.5 rounded-xl p-4 text-sm">
				<p class="text-foreground">
					Authenticate requests with the <code class="font-mono text-xs">Authorization: Bearer &lt;token&gt;</code> header.
				</p>
				<p class="text-muted-foreground">
					This token lets a client read and change your cloud projects under your existing permissions. Only share it with a trusted client. Each token expires at
					the earlier of the weekly password expiry or the end of this session. Signing out revokes
					it immediately.
				</p>
			</div>

			{#if errorMessage}
				<p
					class="border-destructive/30 bg-destructive/10 text-destructive rounded-lg border px-3 py-2 text-sm"
					role="alert"
				>
					{errorMessage}
				</p>
			{/if}

			<div class="flex flex-col gap-3">
				<Button variant="dark" disabled={generating} onclick={generateToken} class="self-start">
					{#if generating}
						<IconLoader2 class="animate-spin" />
					{:else}
						<IconKey />
					{/if}
					{tokenResult ? "Generate new token" : "Generate token"}
				</Button>

				{#if tokenResult}
					<div class="flex flex-col gap-1.5">
						<span class="text-foreground text-sm font-medium">Bearer token</span>
						<div class="border-border bg-muted flex items-center gap-2 rounded-lg border px-3 py-2">
							<code class="text-foreground min-w-0 flex-1 break-all font-mono text-xs">
								{tokenResult.token}
							</code>
							<Button
								variant="outline"
								size="sm"
								onclick={() => tokenResult && copyText("token", tokenResult.token)}
							>
								{#if copied === "token"}
									<IconCheck /> Copied
								{:else}
									<IconCopy /> Copy
								{/if}
							</Button>
						</div>
						<p class="text-muted-foreground text-xs">
							Expires {formatExpiry(tokenResult.expiresAt)}
						</p>
					</div>
				{/if}
			</div>
		</div>
	{/if}
</CloudPage>
