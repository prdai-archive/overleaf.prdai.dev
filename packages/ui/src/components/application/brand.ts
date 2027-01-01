export type Brand = { name: string; mark?: string };

export function brandFor(platform: "web" | "desktop"): Brand {
	if (platform === "web") return { name: "overleaf.prdai.dev", mark: "/leaf.svg" };
	return { name: "GlyphTeX" };
}
