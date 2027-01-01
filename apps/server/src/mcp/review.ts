import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Deps } from "../context.ts";
import { REVIEW_LIMITS, reviewService } from "../services/review.ts";
import { projectTool } from "./project-tool.ts";

const path = z.string().min(1).max(512);
const body = z.string().trim().min(1).max(REVIEW_LIMITS.body);
const offset = z.number().int().min(0).max(50_000_000);
const suggestionStatus = z.enum(["pending", "accepted", "rejected"]);

export function registerReviewTools(server: McpServer, deps: Deps, userId: string) {
	const service = reviewService(deps);

	projectTool(
		server,
		deps,
		userId,
		"list_comments",
		"List comments on a project, optionally filtered to one file path.",
		"project:read",
		{ path: path.optional() },
		async (access, args) => ({ comments: await service.listComments(access, args.path) })
	);

	projectTool(
		server,
		deps,
		userId,
		"create_comment",
		"Create a comment or reply to a comment thread in a project.",
		"project:comment",
		{
			path,
			body,
			parentId: z.string().max(64).optional(),
			quote: z.string().max(REVIEW_LIMITS.quote).optional(),
			from: offset.optional(),
			to: offset.optional()
		},
		async (access, args) => ({ comment: await service.createComment(access, userId, args) })
	);

	projectTool(
		server,
		deps,
		userId,
		"edit_comment",
		"Edit the body of a comment you authored.",
		"project:comment",
		{ commentId: z.string().min(1), body },
		async (access, { commentId, body }) => ({
			comment: await service.editComment(access, userId, commentId, body)
		})
	);

	projectTool(
		server,
		deps,
		userId,
		"resolve_comment",
		"Mark a comment thread as resolved or unresolved.",
		"project:comment",
		{ commentId: z.string().min(1), resolved: z.boolean() },
		async (access, { commentId, resolved }) => ({
			comment: await service.setResolved(access, userId, commentId, resolved)
		})
	);

	projectTool(
		server,
		deps,
		userId,
		"delete_comment",
		"Delete a comment you authored. Deleting a thread's first comment removes its replies.",
		"project:comment",
		{ commentId: z.string().min(1) },
		async (access, { commentId }) => {
			await service.deleteComment(access, userId, commentId);
			return { deleted: true };
		}
	);

	projectTool(
		server,
		deps,
		userId,
		"list_suggestions",
		"List suggestions on a project, optionally filtered by path and status.",
		"project:read",
		{ path: path.optional(), status: suggestionStatus.optional() },
		async (access, args) => ({ suggestions: await service.listSuggestions(access, args) })
	);

	projectTool(
		server,
		deps,
		userId,
		"create_suggestion",
		"Create a replacement suggestion for a quoted range of a project file.",
		"project:comment",
		{
			path,
			quote: z.string().max(REVIEW_LIMITS.quote),
			replacement: z.string().max(REVIEW_LIMITS.quote),
			from: offset,
			to: offset
		},
		async (access, args) => ({ suggestion: await service.createSuggestion(access, userId, args) })
	);

	projectTool(
		server,
		deps,
		userId,
		"decide_suggestion",
		"Accept or reject a pending suggestion. Requires write access to the project.",
		"project:write",
		{ suggestionId: z.string().min(1), status: z.enum(["accepted", "rejected"]) },
		async (access, { suggestionId, status }) => ({
			suggestion: await service.decide(access, userId, suggestionId, status)
		})
	);

	projectTool(
		server,
		deps,
		userId,
		"withdraw_suggestion",
		"Withdraw a pending suggestion you authored.",
		"project:comment",
		{ suggestionId: z.string().min(1) },
		async (access, { suggestionId }) => {
			await service.withdraw(access, userId, suggestionId);
			return { withdrawn: true };
		}
	);
}
