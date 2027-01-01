import type { ReviewSuggestion } from "$lib/cloud/api";

export const when = (iso: string) =>
	new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

export type SuggestionChange = {
	kind: "added" | "changed" | "deleted";
	quote: string;
	replacement: string;
};

export function suggestionChange(
	suggestion: Pick<ReviewSuggestion, "quote" | "replacement">
): SuggestionChange {
	const quote = suggestion.quote ?? "";
	const replacement = suggestion.replacement ?? "";
	if (!quote) return { kind: "added", quote, replacement };
	if (!replacement) return { kind: "deleted", quote, replacement };
	return { kind: "changed", quote, replacement };
}
