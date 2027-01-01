import type { ReviewAnchor } from "@glyphtex/ui/review";

import { type ReviewComment, type ReviewSuggestion, cloud } from "$lib/cloud/api";
import { log } from "$lib/log";

/**
 * The single owner of the open file's comments and suggestions. Both review tabs and the
 * editor's inline highlights read from here, so nothing keeps a private copy that can drift.
 */
class ReviewStore {
	comments = $state<ReviewComment[]>([]);
	suggestions = $state<ReviewSuggestion[]>([]);
	loading = $state(false);
	failed = $state(false);

	#remoteId = "";
	#path = "";
	#seq = 0;

	/** Load (or clear) for a remote id + file path; a no-op when both are unchanged. */
	sync(remoteId: string, path: string): void {
		if (remoteId === this.#remoteId && path === this.#path) return;
		this.#remoteId = remoteId;
		this.#path = path;
		this.comments = [];
		this.suggestions = [];
		void this.#load();
	}

	/** Re-fetch the current file after a mutation (post, resolve, decide, withdraw). */
	reload(): void {
		void this.#load();
	}

	async #load() {
		const remoteId = this.#remoteId;
		const path = this.#path;
		const seq = ++this.#seq;
		if (!remoteId || !path) {
			this.comments = [];
			this.suggestions = [];
			this.loading = false;
			this.failed = false;
			return;
		}
		this.loading = true;
		try {
			const [comments, suggestions] = await Promise.all([
				cloud.review.comments(remoteId, path),
				cloud.review.suggestions(remoteId, path)
			]);
			if (seq !== this.#seq) return;
			this.comments = comments;
			this.suggestions = suggestions;
			this.failed = false;
		} catch (error) {
			if (seq !== this.#seq) return;
			log.error("review failed to load", error);
			this.failed = true;
		} finally {
			if (seq === this.#seq) this.loading = false;
		}
	}

	/** Anchors the editor paints: every unresolved comment and pending suggestion. */
	get anchors(): ReviewAnchor[] {
		const out: ReviewAnchor[] = [];
		for (const c of this.comments) {
			if (c.resolvedAt || c.anchorFrom === null || c.anchorTo === null) continue;
			out.push({ id: c.id, kind: "comment", from: c.anchorFrom, to: c.anchorTo, quote: c.quote });
		}
		for (const s of this.suggestions) {
			if (s.status !== "pending") continue;
			out.push({
				id: s.id,
				kind: "suggestion",
				from: s.anchorFrom,
				to: s.anchorTo,
				quote: s.quote,
				replacement: s.replacement
			});
		}
		return out;
	}
}

export const reviewStore = new ReviewStore();
