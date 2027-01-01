import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Deps } from "../context.ts";
import { errors } from "../lib/errors.ts";
import { isTextPath, normalizePath } from "../lib/paths.ts";
import { fileRepository } from "../repositories/files.ts";
import { compileReportService } from "../services/compile-report.ts";
import { fileMeta, fileService } from "../services/files.ts";
import { projectService } from "../services/projects.ts";
import { projectTool, result } from "./project-tool.ts";
import { registerProjectTools } from "./projects.ts";
import { registerReviewTools } from "./review.ts";

const path = z.string().min(1).max(512);
const version = z.number().int().positive();
const content = z.string();
const encode = (text: string) => new TextEncoder().encode(text);

export function registerTools(server: McpServer, deps: Deps, userId: string) {
	const projects = projectService(deps);
	const files = fileRepository(deps.db);
	const service = fileService(deps);
	const compileReports = compileReportService(deps);
	const context = [server, deps, userId] as const;
	registerProjectTools(...context);
	registerReviewTools(...context);
	projectTool(
		...context,
		"get_compile_report",
		"Return the last browser compile of a project: status, diagnostics, missing packages and a truncated log, with the time it was recorded.",
		"project:read",
		{},
		async (access) => ({ report: await compileReports.read(access) })
	);
	server.registerTool(
		"list_projects",
		{
			description: "List accessible cloud projects.",
			inputSchema: {},
			annotations: { readOnlyHint: true }
		},
		() => result(deps, async () => ({ projects: await projects.list(userId) }))
	);
	server.registerTool(
		"create_project",
		{
			description: "Create a cloud project.",
			inputSchema: { name: z.string().trim().min(1).max(200), orgId: z.string().min(1).optional() }
		},
		({ name, orgId }) =>
			result(deps, async () => ({ project: await projects.create(userId, name, orgId) }))
	);

	projectTool(
		...context,
		"list_files",
		"List all project-relative paths, types and versions.",
		"project:read",
		{},
		async (access) => ({ files: await service.list(access) })
	);
	projectTool(
		...context,
		"read_file",
		"Read a text file with its version. Binary files return metadata only.",
		"project:read",
		{ path },
		async ({ project }, args) => {
			const file = await files.get(project.id, normalizePath(args.path));
			if (!file) throw errors.notFound("File");
			return { file: fileMeta(file), content: file.content };
		}
	);
	projectTool(
		...context,
		"create_file",
		"Create a new text file at a relative path, including nested folders. Never overwrites.",
		"project:write",
		{ path, content },
		async (access, args) => {
			if (!isTextPath(args.path)) throw errors.badRequest("Use a supported text file extension.");
			return {
				file: await service.write(access, userId, args.path, encode(args.content), undefined, {
					create: true
				})
			};
		}
	);
	projectTool(
		...context,
		"update_file",
		"Replace an existing text file. Supply the version from read_file and reread on conflict.",
		"project:write",
		{ path, content, version },
		async (access, args) => {
			const file = await files.get(access.project.id, normalizePath(args.path));
			if (!file) throw errors.notFound("File");
			if (file.kind !== "text" || !isTextPath(args.path))
				throw errors.badRequest("Only text files can be edited.");
			return {
				file: await service.write(access, userId, args.path, encode(args.content), undefined, {
					version: args.version
				})
			};
		}
	);
	projectTool(
		...context,
		"rename_file",
		"Move or rename a file using its current version.",
		"project:write",
		{ from: path, to: path, version },
		async (access, args) => ({
			file: await service.rename(access, args.from, args.to, args.version)
		})
	);
	projectTool(
		...context,
		"delete_file",
		"Delete a project file using its current version.",
		"project:write",
		{ path, version },
		async (access, args) => {
			await service.remove(access, args.path, args.version);
			return { deleted: true };
		}
	);
}
