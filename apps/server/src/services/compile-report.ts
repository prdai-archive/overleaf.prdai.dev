import type { Deps } from "../context.ts";
import type { CompileReport, CompileReportInput } from "../contract.ts";
import { errors } from "../lib/errors.ts";
import type { ProjectAccess } from "../rbac/authorize.ts";
import { can } from "../rbac/permissions.ts";

export const COMPILE_REPORT_TTL_SECONDS = 60 * 60;
export const COMPILE_REPORT_LOG_MAX = 20 * 1024;

const cacheKey = (projectId: string) => `glyphtex:compile-report:${projectId}`;

/**
 * The last browser compile of a cloud project, held in the cache so an MCP agent can read it.
 * No schema: one entry per project, replaced by each compile, and it expires on its own.
 */
export function compileReportService({ adapters }: Deps) {
	const cache = adapters.cache;

	return {
		/** Only writers record a compile; each one replaces the previous entry. */
		async report(access: ProjectAccess, input: CompileReportInput): Promise<CompileReport> {
			if (!can(access.role, "project:write")) throw errors.forbidden();
			const report: CompileReport = {
				status: input.status,
				diagnostics: input.diagnostics,
				missingPackages: input.missingPackages,
				log: input.log.slice(-COMPILE_REPORT_LOG_MAX),
				reportedAt: new Date().toISOString()
			};
			await cache.set(
				cacheKey(access.project.id),
				JSON.stringify(report),
				COMPILE_REPORT_TTL_SECONDS
			);
			return report;
		},

		/** Any reader can fetch the latest report; null when none has been recorded yet. */
		async read(access: ProjectAccess): Promise<CompileReport | null> {
			if (!can(access.role, "project:read")) throw errors.forbidden();
			const raw = await cache.get(cacheKey(access.project.id));
			if (!raw) return null;
			try {
				const parsed = JSON.parse(raw) as CompileReport;
				if (
					typeof parsed !== "object" ||
					parsed === null ||
					typeof parsed.reportedAt !== "string"
				) {
					return null;
				}
				return parsed;
			} catch {
				return null;
			}
		}
	};
}

export type CompileReportService = ReturnType<typeof compileReportService>;
