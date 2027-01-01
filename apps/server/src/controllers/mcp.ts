import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppEnv } from "../context.ts";
import { accessExpiry } from "../entry/site-access.ts";
import { errors } from "../lib/errors.ts";
import { issueToken } from "../mcp/token.ts";
import { registerTools } from "../mcp/tools.ts";
import { currentUser } from "../middleware/index.ts";

export const mcpController = new Hono<AppEnv>()
	.post("/token", async (c) => {
		const { deps, session } = c.var;
		if (c.req.header("origin") !== new URL(deps.config.appUrl).origin) throw errors.forbidden();
		if (!session || !currentUser(c).emailVerified)
			throw errors.forbidden("Verify your email first.");
		const env = c.env as { SITE_KEY?: string } | undefined;
		const expiry = await accessExpiry(c.req.raw, env?.SITE_KEY ?? "");
		if (!expiry) throw errors.forbidden("Enter the site password first.");
		c.header("cache-control", "no-store");
		return c.json(await issueToken(deps.config.authSecret, session, expiry));
	})
	.post("/", bodyLimit({ maxSize: 16 * 1024 * 1024 }), async (c) => {
		const { deps } = c.var;
		const origin = c.req.header("origin");
		if (origin && !deps.config.webOrigins.includes(origin)) throw errors.forbidden();
		const server = new McpServer({ name: "overleaf.prdai.dev", version: "1.0.0" });
		registerTools(server, deps, currentUser(c).id);
		const transport = new WebStandardStreamableHTTPServerTransport({
			sessionIdGenerator: undefined,
			enableJsonResponse: true
		});
		await server.connect(transport);
		try {
			return await transport.handleRequest(c.req.raw);
		} finally {
			await server.close();
		}
	});
