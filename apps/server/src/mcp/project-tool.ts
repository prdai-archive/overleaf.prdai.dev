import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Deps } from "../context.ts";
import { AppError } from "../lib/errors.ts";
import { authorizeProject, type ProjectAccess } from "../rbac/authorize.ts";
import type { ProjectPermission } from "../rbac/permissions.ts";
import { projectRepository } from "../repositories/projects.ts";

export async function result(deps: Deps, run: () => Promise<unknown>) {
	try {
		return { content: [{ type: "text" as const, text: JSON.stringify(await run()) }] };
	} catch (error) {
		if (!(error instanceof AppError)) deps.logger.error("MCP tool failed", { error });
		const text = error instanceof AppError ? error.message : "The operation failed.";
		return { isError: true, content: [{ type: "text" as const, text }] };
	}
}

export function projectTool<T extends z.ZodRawShape>(
	server: McpServer,
	deps: Deps,
	userId: string,
	name: string,
	description: string,
	permission: ProjectPermission,
	shape: T,
	run: (access: ProjectAccess, args: z.output<z.ZodObject<T>>) => Promise<unknown>
) {
	const inputSchema: z.ZodRawShape = { ...shape, projectId: z.string().min(1) };
	server.registerTool(
		name,
		{
			description,
			inputSchema,
			annotations: {
				readOnlyHint: permission === "project:read",
				openWorldHint: false
			}
		},
		(input) =>
			result(deps, async () => {
				const { projectId } = z.object({ projectId: z.string() }).parse(input);
				const access = await authorizeProject(
					projectRepository(deps.db),
					userId,
					projectId,
					permission
				);
				return run(access, z.object(shape).parse(input));
			})
	);
}
