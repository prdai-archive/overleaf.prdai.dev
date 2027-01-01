import assert from "node:assert/strict";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { jwtVerify } from "jose";
import type { AuthSession } from "../src/auth/auth.ts";
import type { Deps } from "../src/context.ts";
import { issueToken, mcpSession } from "../src/mcp/token.ts";
import { registerTools } from "../src/mcp/tools.ts";

test("MCP tokens cannot outlive either login or site access", async () => {
	const secret = crypto.randomUUID();
	const now = Date.now();
	for (const [login, gate] of [
		[60, 120],
		[120, 60]
	] as const) {
		const session = {
			id: "session",
			userId: "user",
			expiresAt: new Date(now + login * 1000)
		} as AuthSession;
		const { token } = await issueToken(secret, session, now + gate * 1000);
		const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
			audience: "overleaf-document-mcp"
		});
		assert.equal(payload.exp, Math.floor(now / 1000) + 60);
		const request = new Request("https://example.test/api/mcp", {
			headers: { authorization: "Bearer " + token + "x" }
		});
		assert.equal(await mcpSession({ config: { authSecret: secret } } as Deps, request), null);
	}
});

test("MCP advertises document and review tools and requires a version for writes", async () => {
	const server = new McpServer({ name: "test", version: "1" });
	registerTools(server, { db: {}, adapters: {} } as Deps, "test");
	const client = new Client({ name: "test", version: "1" });
	const [left, right] = InMemoryTransport.createLinkedPair();
	await server.connect(left);
	try {
		await client.connect(right);
		const { tools } = await client.listTools();
		for (const name of [
			"list_projects",
			"list_files",
			"read_file",
			"create_file",
			"list_comments",
			"create_comment",
			"create_suggestion",
			"get_compile_report",
			"create_version"
		]) {
			assert.ok(
				tools.some((tool) => tool.name === name),
				name
			);
		}
		for (const name of ["update_file", "rename_file", "delete_file"]) {
			const schema = tools.find((tool) => tool.name === name)?.inputSchema;
			assert.ok(schema?.required?.includes("version"), name);
			assert.ok(schema?.required?.includes("projectId"), name);
		}
	} finally {
		await client.close();
		await server.close();
	}
});
