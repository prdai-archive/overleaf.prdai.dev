import assert from "node:assert/strict";
import test from "node:test";
import { accessCookie, hasAccess } from "../src/entry/site-access.ts";

const key = crypto.randomUUID();
const request = (cookie: string) =>
	new Request("https://api.overleaf.prdai.dev/api/projects", { headers: { cookie } });

test("site access requires a valid signature on both hosts", async () => {
	const cookie = await accessCookie(key);
	assert.match(cookie, /Max-Age=604800/);
	assert.match(cookie, /Domain=overleaf\.prdai\.dev/);
	assert.match(cookie, /HttpOnly/);
	assert.match(cookie, /Secure/);
	assert.equal(await hasAccess(request(""), key), false);
	assert.equal(await hasAccess(request(cookie), key), true);
	assert.equal(await hasAccess(request(cookie), crypto.randomUUID()), false);
	assert.equal(await hasAccess(request(cookie.replace(/=\d+/, "=9999999999999")), key), false);
});

test("site access expires after seven days even if the cookie is replayed", async (t) => {
	t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
	const cookie = await accessCookie(key);
	t.mock.timers.tick(604800000);
	assert.equal(await hasAccess(request(cookie), key), false);
});
