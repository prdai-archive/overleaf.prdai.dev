import type { EditorApi } from "../../components/application/workbench/types";

/**
 * One highlight the editor paints for the open file. The controller re-finds each against its
 * own document with {@link locate}; the offsets here are where the range was first anchored.
 */
export type ReviewAnchor = {
	id: string;
	kind: "comment" | "suggestion";
	from: number;
	to: number;
	quote: string | null;
	/** Suggested replacement; only suggestions carry one. */
	replacement?: string;
};

export type ReviewSelection = {
	from: number;
	to: number;
	text: string;
	/** Client rect at the end of the selection, for placing the floating toolbar. */
	rect: { left: number; top: number; right: number; bottom: number };
};

/** The open editor and file, shared with the host app's review panel (comments, suggestions). */
class ReviewBridge {
	editor = $state<EditorApi | undefined>(undefined);
	/** Path of the file in the editor, or empty when none is open. */
	path = $state("");
	/** Anchors for the open file's unresolved comments and pending suggestions. */
	anchors = $state<ReviewAnchor[]>([]);
	/** Range to keep visually marked while a comment or suggestion draft is open. */
	draft = $state<{ from: number; to: number } | null>(null);
	/** Non-empty editor selection, with its viewport position; null when the caret is collapsed. */
	selection = $state<ReviewSelection | null>(null);
	/** Host hook: a highlight was clicked; open the panel on `kind` and reveal `id`. */
	open?: (kind: "comment" | "suggestion", id: string) => void;
}

export const reviewBridge = new ReviewBridge();
