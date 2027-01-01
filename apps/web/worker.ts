import app from "./.svelte-kit/cloudflare/_worker.js";
import { accessCookie, hasAccess } from "../server/src/entry/site-access.ts";

interface Env {
	API: { fetch(request: Request): Promise<Response> };
	SITE_PASSWORD: string;
	SITE_KEY: string;
	SITE_LIMIT: { limit(input: { key: string }): Promise<{ success: boolean }> };
}

function prompt(message = "", status = 401) {
	return new Response(
		`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Private workspace</title>
<style>
*{box-sizing:border-box}body{margin:0;display:grid;place-items:center;min-height:100dvh;background:#19191f;color:#fafafa;font:16px system-ui}
form{width:min(360px,88vw)}h1{font-size:26px;letter-spacing:-.8px}p{color:#bdbdc8;font-size:14px}
input,button{display:block;width:100%;padding:13px;border:1px solid #54545e;border-radius:8px;background:#25252c;color:inherit;font:inherit;margin:10px 0 16px}
button{background:#55e1e6;color:#102729;font-weight:600;border:0;cursor:pointer}strong{color:#ffacac}
</style>
<form method="post"><h1>Private workspace</h1><p>Enter the site password for 7 days of access.</p>
<label>Site password<input type="password" name="site_password" autocomplete="current-password" required autofocus></label>
<strong role="alert">${message}</strong><button>Continue</button></form></html>`,
		{
			status,
			headers: {
				"content-type": "text/html; charset=utf-8",
				"cache-control": "no-store",
				"content-security-policy":
					"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
				"referrer-policy": "same-origin"
			}
		}
	);
}

export default {
	async fetch(request: Request, env: Env, ctx: unknown) {
		if (!env.SITE_KEY || !env.SITE_PASSWORD) return new Response(null, { status: 503 });
		const url = new URL(request.url);
		if (url.pathname === "/api/mcp") return env.API.fetch(request);
		if (await hasAccess(request, env.SITE_KEY)) {
			if (url.pathname.startsWith("/api/")) return env.API.fetch(request);
			return app.fetch(request, env, ctx);
		}
		if (url.pathname.startsWith("/api/") && request.headers.get("sec-fetch-mode") !== "navigate") {
			return Response.json(
				{
					title: "Reload the page to enter the site password.",
					message: "Reload the page to enter the site password."
				},
				{ status: 401, headers: { "cache-control": "no-store" } }
			);
		}
		if (request.method === "GET") return prompt();
		if (
			request.method !== "POST" ||
			request.headers.get("origin") !== url.origin ||
			!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded") ||
			Number(request.headers.get("content-length") ?? Infinity) > 1024
		) {
			return new Response(null, { status: 403 });
		}
		const key = request.headers.get("cf-connecting-ip") ?? "unknown";
		if (!(await env.SITE_LIMIT.limit({ key })).success)
			return prompt("Try again in a minute.", 429);
		const form = await request.formData();
		if (form.get("site_password") !== env.SITE_PASSWORD) return prompt("Incorrect password.", 403);
		return new Response(null, {
			status: 303,
			headers: {
				location: url.href,
				"set-cookie": await accessCookie(env.SITE_KEY),
				"cache-control": "no-store"
			}
		});
	}
};
