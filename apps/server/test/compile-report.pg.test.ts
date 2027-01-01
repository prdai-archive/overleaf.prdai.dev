import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { Cache } from "../src/adapters/types.ts";
import type { Deps } from "../src/context.ts";
import {
	COMPILE_REPORT_LOG_MAX,
	COMPILE_REPORT_TTL_SECONDS,
	compileReportService
} from "../src/services/compile-report.ts";
import { startPg } from "./pg.ts";

type Pg = Awaited<ReturnType<typeof startPg>>;
let pg: Pg;
let cache: FakeCache;
let svc: ReturnType<typeof compileReportService>;

class FakeCache implements Cache {
	entries = new Map<string, { value: string; ttl?: number }>();
	async get(key: string) {
		return this.entries.get(key)?.value ?? null;
	}
	async set(key: string, value: string, ttl?: number) {
		this.entries.set(key, { value, ttl });
	}
	async delete(key: string) {
		this.entries.delete(key);
	}
	async ping() {}
}

before(async () => {
	pg = await startPg();
	cache = new FakeCache();
	svc = compileReportService({ adapters: { cache } } as unknown as Deps);
});
after(() => pg.close());

const input = {
	status: "error" as const,
	diagnostics: [
		{
			severity: "error" as const,
			message: "Undefined control sequence.",
			file: "main.tex",
			line: 12
		}
	],
	missingPackages: ["tikz"],
	log: "! Undefined control sequence.\nl.12 \\foo"
};

describe("compile report", () => {
	test("only writers may report; viewers and commenters are refused", async () => {
		const owner = await pg.user("Ada");
		const p = await pg.project(owner.id);
		for (const role of ["viewer", "commenter"] as const) {
			await assert.rejects(svc.report(p.access(role), input), /permission/i);
		}
		assert.equal((await svc.report(p.access("editor"), input)).status, "error");
		assert.equal((await svc.report(p.access("owner"), input)).status, "error");
	});

	test("any reader may read; a project with no report reads null", async () => {
		const owner = await pg.user("Ada");
		const p = await pg.project(owner.id);
		assert.equal(await svc.read(p.access("viewer")), null);
		await svc.report(p.access("editor"), input);
		for (const role of ["viewer", "commenter", "editor", "owner"] as const) {
			const report = await svc.read(p.access(role));
			assert.ok(report, role);
			assert.equal(report.diagnostics[0]?.message, "Undefined control sequence.");
			assert.deepEqual(report.missingPackages, ["tikz"]);
		}
	});

	test("a report carries a timestamp, replaces the previous one, and caches with a TTL", async () => {
		const owner = await pg.user("Ada");
		const p = await pg.project(owner.id);
		const first = await svc.report(p.access("owner"), input);
		assert.equal(Number.isNaN(Date.parse(first.reportedAt)), false);
		assert.equal(
			cache.entries.get(`glyphtex:compile-report:${p.id}`)?.ttl,
			COMPILE_REPORT_TTL_SECONDS
		);
		await svc.report(p.access("owner"), {
			...input,
			status: "success",
			diagnostics: [],
			missingPackages: [],
			log: "Output written on main.pdf"
		});
		const latest = await svc.read(p.access("viewer"));
		assert.equal(latest?.status, "success");
		assert.equal(latest?.diagnostics.length, 0);
	});

	test("the log is truncated to the cap, keeping the tail", async () => {
		const owner = await pg.user("Ada");
		const p = await pg.project(owner.id);
		const saved = await svc.report(p.access("owner"), {
			...input,
			log: `${"x".repeat(COMPILE_REPORT_LOG_MAX + 500)}END`
		});
		assert.equal(saved.log.length, COMPILE_REPORT_LOG_MAX);
		assert.ok(saved.log.endsWith("END"));
	});

	test("reports are scoped to their project", async () => {
		const owner = await pg.user("Ada");
		const a = await pg.project(owner.id);
		const b = await pg.project(owner.id);
		await svc.report(a.access("owner"), input);
		assert.equal(await svc.read(b.access("owner")), null);
	});
});
