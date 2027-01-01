import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Deps } from "../context.ts";
import { errors } from "../lib/errors.ts";
import { projectService } from "../services/projects.ts";
import { VERSION_LIMITS, versionService } from "../services/versions.ts";
import { projectTool } from "./project-tool.ts";

const projectName = z.string().trim().min(1).max(200);
const versionName = z.string().trim().min(1).max(VERSION_LIMITS.nameChars);
const filePath = z.string().min(1).max(512);
const versionId = z.string().min(1);

export function registerProjectTools(server: McpServer, deps: Deps, userId: string) {
	const projects = projectService(deps);
	const versions = versionService(deps);

	projectTool(
		server,
		deps,
		userId,
		"get_project",
		"Get a project's metadata, your role, and your capabilities on it.",
		"project:read",
		{},
		async (access) => ({ project: projects.view(access) })
	);

	projectTool(
		server,
		deps,
		userId,
		"update_project",
		"Update a project's name or main TeX file.",
		"project:rename",
		{
			name: projectName.optional(),
			mainFile: filePath.optional()
		},
		async (access, { name, mainFile }) => {
			if (name === undefined && mainFile === undefined) {
				throw errors.badRequest("Nothing to update.");
			}
			return { project: await projects.update(access, { name, mainFile }) };
		}
	);

	projectTool(
		server,
		deps,
		userId,
		"list_versions",
		"List saved versions of a project, newest first.",
		"project:read",
		{},
		async (access) => ({ versions: await versions.list(access) })
	);

	projectTool(
		server,
		deps,
		userId,
		"create_version",
		"Save a named snapshot of a project's text files.",
		"project:write",
		{ name: versionName },
		async (access, { name }) => versions.create(access, userId, name)
	);

	projectTool(
		server,
		deps,
		userId,
		"list_version_files",
		"List the text files captured in a saved project version.",
		"project:read",
		{ versionId },
		async (access, { versionId }) => ({ files: await versions.files(access, versionId) })
	);

	projectTool(
		server,
		deps,
		userId,
		"read_version_file",
		"Read a text file's content from a saved project version.",
		"project:read",
		{ versionId, path: filePath },
		async (access, { versionId, path }) => ({
			content: await versions.readFile(access, versionId, path)
		})
	);

	projectTool(
		server,
		deps,
		userId,
		"rename_version",
		"Rename a named project version.",
		"project:write",
		{ versionId, name: versionName },
		async (access, { versionId, name }) => {
			await versions.rename(access, versionId, name);
			return { renamed: true };
		}
	);
}
