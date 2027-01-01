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

/** The open editor and file, shared with the host app's review panel (comments, suggestions). */
class ReviewBridge {
	editor = $state<EditorApi | undefined>(undefined);
	/** Path of the file in the editor, or empty when none is open. */
	path = $state("");
	/** Anchors for the open file's unresolved comments and pending suggestions. */
	anchors = $state<ReviewAnchor[]>([]);
	/** Host hook: a highlight was clicked; open the panel on `kind` and reveal `id`. */
	open?: (kind: "comment" | "suggestion", id: string) => void;
}

export const reviewBridge = new ReviewBridge();
