import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../context.ts";
import { requireProject } from "../middleware/index.ts";
import { COMPILE_REPORT_LOG_MAX, compileReportService } from "../services/compile-report.ts";
import { validate } from "./validation.ts";

const diagnostic = z.object({
	severity: z.enum(["error", "warning", "info"]),
	message: z.string().max(4000),
	file: z.string().max(512).nullable(),
	line: z.number().int().min(0).nullable()
});

const body = z.object({
	status: z.enum(["success", "error"]),
	diagnostics: z.array(diagnostic).max(1000),
	missingPackages: z.array(z.string().min(1).max(200)).max(200),
	log: z.string().max(COMPILE_REPORT_LOG_MAX)
});

/** Reports the browser's last compile for a project; only writers record, MCP reads. */
export const compileReportController = new Hono<AppEnv>().post(
	"/:projectId/compile-report",
	requireProject("project:write"),
	validate("json", body),
	async (c) =>
		c.json({
			report: await compileReportService(c.var.deps).report(c.var.access, c.req.valid("json"))
		})
);
