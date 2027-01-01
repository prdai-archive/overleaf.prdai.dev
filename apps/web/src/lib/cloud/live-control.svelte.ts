import { live } from "@glyphtex/ui/live";

import type { DocumentMeta } from "$lib/documents/store";
import { type ServerInfo, cloud } from "./api";
import { SERVER_URL } from "./config";
import { cloudSession } from "./session.svelte";

// Cursor colours the editor can show next to a name; picked from the user id so it stays stable.
const COLORS = ["#0f6fde", "#d9481c", "#1a8f5c", "#a23bd1", "#c28a00", "#cc3c6e"];
const colorOf = (id: string) =>
	COLORS[[...id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % COLORS.length] as string;

const minutes = (seconds: number) => Math.round(seconds / 60);
const hours = (seconds: number) => Math.round((seconds / 3600) * 10) / 10;

/** Live editing for one document: enabled automatically for cloud files when the server offers it. */
export class LiveControl {
	readonly #document: () => DocumentMeta;
	// Unknown until the server answers; only a definite no disables live editing.
	info = $state<ServerInfo | undefined>(undefined);
	/** Idle/session release paused the room; the next keypress or window focus starts it again. */
	paused = $state<"idle" | "session" | null>(null);
	/** Refusals stop retrying for this view of the document. */
	blocked = $state<"full" | "unavailable" | null>(null);
	#activeRemoteId = "";

	constructor(document: () => DocumentMeta) {
		this.#document = document;
	}

	get on(): boolean {
		return live.config !== null;
	}
	get connected(): boolean {
		return live.status === "live";
	}
	get supported(): boolean | undefined {
		return this.info ? this.info.features.live : undefined;
	}
	get limits() {
		return this.info?.limits.live;
	}
	get available(): boolean {
		return Boolean(this.#document().remoteId) && cloudSession.signedIn;
	}
	get status(): string {
		if (this.supported === false) {
			return this.disabledReason ?? "Live editing isn't enabled on this server.";
		}
		if (this.blocked === "unavailable") return "Live editing is unavailable right now";
		if (this.blocked === "full") return "This file is full — live editing unavailable";
		if (this.paused) return "Live editing paused — resumes on your next edit or when you return";
		if (this.supported === undefined) return "Checking live editing…";
		if (live.status === "live") return "Live editing on";
		return "Connecting live…";
	}
	get limitText(): string | undefined {
		const limits = this.limits;
		return limits
			? `Up to ${limits.maxEditors} people per file. Disconnects after ${minutes(limits.idleSeconds)} minutes without typing, and sessions last up to ${hours(limits.maxSessionSeconds)} hours. Edits keep syncing normally either way.`
			: undefined;
	}
	get disabledReason(): string | undefined {
		return this.supported === false
			? "This server does not have live editing enabled. On Cloudflare it needs the ROOMS Durable Object binding."
			: undefined;
	}

	loadInfo(): void {
		void cloud
			.info()
			.then((i) => (this.info = i))
			.catch(() => {});
	}

	/** Start (or stop) the live session for the current document when eligibility changes. */
	ensure(): void {
		const remoteId = this.#document().remoteId;
		const user = cloudSession.user;
		const eligible = Boolean(
			remoteId && user && this.supported === true && !this.blocked && !this.paused
		);
		if (!eligible) {
			if (live.config) {
				live.config = null;
				this.#activeRemoteId = "";
			}
			return;
		}
		if (live.config && this.#activeRemoteId === remoteId) return;
		if (live.config) live.config = null;
		this.#start(remoteId as string, user as NonNullable<typeof user>);
	}

	#start(remoteId: string, user: NonNullable<typeof cloudSession.user>): void {
		const base = SERVER_URL.replace(/^http/, "ws");
		this.#activeRemoteId = remoteId;
		live.config = {
			url: (path) =>
				`${base}/api/projects/${encodeURIComponent(remoteId)}/files/live?path=${encodeURIComponent(path)}`,
			person: { name: user.name || user.email, color: colorOf(user.id) },
			idleSeconds: this.limits?.idleSeconds
		};
	}

	/** Rejoin a room released for idle time or the session cap, but only after user activity. */
	listen(): () => void {
		if (typeof window === "undefined") return () => {};
		const wake = () => this.rejoin();
		window.addEventListener("keydown", wake);
		window.addEventListener("focus", wake);
		return () => {
			window.removeEventListener("keydown", wake);
			window.removeEventListener("focus", wake);
		};
	}

	rejoin(): void {
		if (!this.paused) return;
		this.paused = null;
		this.ensure();
	}

	/**
	 * Fold the session's terminal status into the control: idle/session pauses quietly,
	 * full/unavailable stops retrying and returns the one-time toast message.
	 */
	observe(status: typeof live.status): string | undefined {
		if (status === "idle" || status === "session") {
			this.blocked = null;
			this.paused = status;
			if (live.config) {
				live.config = null;
				this.#activeRemoteId = "";
			}
			live.status = "off";
			return undefined;
		}
		if (status === "full" || status === "unavailable") {
			const first = this.blocked !== status;
			this.paused = null;
			this.blocked = status;
			if (live.config) {
				live.config = null;
				this.#activeRemoteId = "";
			}
			live.status = "off";
			return first ? this.noticeFor(status) : undefined;
		}
		if (status === "live") this.paused = null;
		return undefined;
	}

	noticeFor(status: "full" | "unavailable"): string {
		const limits = this.limits;
		if (status === "unavailable") {
			return "Live editing is not available right now: this server does not host it or has reached its daily platform limit. Edits still sync normally.";
		}
		return `This file already has the maximum of ${limits?.maxEditors ?? "the allowed number of"} people editing live. Try again when someone leaves; edits still sync normally.`;
	}
}
