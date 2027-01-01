import { OgSoftFocus } from "@glyphtex/ui/og-soft-focus";
import css from "@glyphtex/ui/app.css?inline";
import { render } from "svelte/server";
import { googleFonts } from "takumi-js/helpers";
import { ImageResponse } from "takumi-js/response";
import leaf from "../../../../static/leaf.svg?raw";
import { OG_HEIGHT, OG_WIDTH } from "$lib/seo/og";
import type { RequestHandler } from "./$types";

// Prerendered at build time so the Worker never runs the renderer (DESIGN.md, Social cards).
export const prerender = true;

const logo = `data:image/svg+xml;utf8,${encodeURIComponent(leaf)}`;

const fonts = googleFonts({ families: [{ name: "Geist", weight: [400, 600] }] });

export const GET: RequestHandler = async () => {
	const { head, body } = render(OgSoftFocus, {
		props: { name: "overleaf.prdai.dev", tagline: "Write LaTeX on your machine.", logo }
	});
	return new ImageResponse(head + body, {
		width: OG_WIDTH,
		height: OG_HEIGHT,
		css,
		fonts: await fonts
	});
};
