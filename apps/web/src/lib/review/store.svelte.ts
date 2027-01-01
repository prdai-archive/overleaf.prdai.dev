import { PersistedState } from "@glyphtex/ui/persisted-state";
import type { ReviewAnchor } from "@glyphtex/ui/review";

import { type ReviewComment, type ReviewSuggestion, cloud } from "$lib/cloud/api";
import { log } from "$lib/log";

export type ReviewDraft = {
	kind: "comment" | "suggestion";
	path: string;
	from: number;
	to: number;
	quote: string;
	body: string;
	replacement: string;
};

export type ReviewSelected = {
	kind: "comment" | "suggestion";
	id: string;
	path: string;
};

export type ReviewView = "current" | "overview";

/**
 * The single owner of the open file's comments and suggestions, the project overview,
 * the docked panel state, and the active card/draft. Everything else reads from here.
 */
class ReviewStore {
	comments = $state<ReviewComment[]>([]);
	suggestions = $state<ReviewSuggestion[]>([]);
	loading = $state(false);
	failed = $state(false);

	overviewComments = $state<ReviewComment[]>([]);
	overviewSuggestions = $state<ReviewSuggestion[]>([]);
	overviewLoading = $state(false);
	overviewFailed = $state(false);
	overviewLoaded = $state(false);

	view = $state<ReviewView>("current");
	selected = $state<ReviewSelected | null>(null);
	draft = $state<ReviewDraft | null>(null);

	#open = new PersistedState<boolean>("glyphtex:review-open", false);
	#remoteId = "";
	#path = "";
	#seq = 0;
	#overviewSeq = 0;

	get open(): boolean {
		return this.#open.current;
	}
	set open(value: boolean) {
		this.#open.current = value;
	}

	toggleOpen(): void {
		this.open = !this.open;
	}

	/** Load (or clear) for a remote id + file path; a no-op when both are unchanged. */
	sync(remoteId: string, path: string): void {
		if (remoteId === this.#remoteId && path === this.#path) return;
		const remoteChanged = remoteId !== this.#remoteId;
		this.#remoteId = remoteId;
		this.#path = path;
		if (remoteChanged) {
			this.overviewComments = [];
			this.overviewSuggestions = [];
			this.overviewLoading = false;
			this.overviewFailed = false;
			this.overviewLoaded = false;
			this.#overviewSeq++;
			this.view = "current";
			this.selected = null;
			this.draft = null;
		} else {
			if (this.selected && this.selected.path !== path) this.selected = null;
			if (this.draft && this.draft.path !== path) this.draft = null;
		}
		this.comments = [];
		this.suggestions = [];
		void this.#load();
	}

	/** Re-fetch the current file (and the overview, when it has been opened) after a mutation. */
	reload(): void {
		void this.#load();
		if (this.overviewLoaded || this.view === "overview") void this.#loadOverview();
	}

	setView(view: ReviewView): void {
		this.view = view;
		if (view === "overview") void this.#loadOverview();
	}

	select(kind: ReviewSelected["kind"], id: string, path = this.#path): void {
		this.selected = { kind, id, path };
	}

	clearSelection(id?: string): void {
		if (id === undefined || this.selected?.id === id) this.selected = null;
	}

	startDraft(
		kind: ReviewDraft["kind"],
		selection: { from: number; to: number; text: string }
	): void {
		const path = this.#path;
		if (!path || selection.to <= selection.from) return;
		this.open = true;
		this.view = "current";
		this.selected = null;
		this.draft = {
			kind,
			path,
			from: selection.from,
			to: selection.to,
			quote: selection.text,
			body: "",
			replacement: kind === "suggestion" ? selection.text : ""
		};
	}

	dismissDraft(): void {
		this.draft = null;
	}

	/** Clear document-scoped state on leaving the document; keep the remembered panel state. */
	reset(): void {
		this.#remoteId = "";
		this.#path = "";
		this.#seq++;
		this.#overviewSeq++;
		this.comments = [];
		this.suggestions = [];
		this.loading = false;
		this.failed = false;
		this.overviewComments = [];
		this.overviewSuggestions = [];
		this.overviewLoading = false;
		this.overviewFailed = false;
		this.overviewLoaded = false;
		this.view = "current";
		this.selected = null;
		this.draft = null;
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

	async #loadOverview() {
		const remoteId = this.#remoteId;
		const seq = ++this.#overviewSeq;
		if (!remoteId) {
			this.overviewComments = [];
			this.overviewSuggestions = [];
			this.overviewLoading = false;
			this.overviewFailed = false;
			this.overviewLoaded = false;
			return;
		}
		this.overviewLoading = true;
		try {
			const [comments, suggestions] = await Promise.all([
				cloud.review.comments(remoteId),
				cloud.review.suggestions(remoteId)
			]);
			if (seq !== this.#overviewSeq) return;
			this.overviewComments = comments;
			this.overviewSuggestions = suggestions;
			this.overviewFailed = false;
			this.overviewLoaded = true;
		} catch (error) {
			if (seq !== this.#overviewSeq) return;
			log.error("review overview failed to load", error);
			this.overviewFailed = true;
		} finally {
			if (seq === this.#overviewSeq) this.overviewLoading = false;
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
