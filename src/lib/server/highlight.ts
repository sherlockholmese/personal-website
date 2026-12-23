import { highlightCode } from '#lib/terminal/highlight.ts';
import type { HighlightedCode } from '#lib/terminal/highlighted-code.ts';
import { codeBlocks, tokenizeMarkdown } from '#lib/terminal/markdown.ts';

// Keyed by markdown, which comes only from the site's own posts and their previews.
const cache = new Map<string, Promise<(HighlightedCode | null)[]>>();

/**
 * Highlights a post's fenced code, in document order, for `parseMarkdown` to place. Rendering
 * happens here so the browser receives only colors, never Shiki or its grammars.
 */
export function highlightMarkdown(markdown: string): Promise<(HighlightedCode | null)[]> {
	let highlighted = cache.get(markdown);
	if (!highlighted) {
		highlighted = Promise.all(
			codeBlocks(tokenizeMarkdown(markdown)).map(
				async ({ text, language }) => (await highlightCode(text, language)) ?? null
			)
		);
		cache.set(markdown, highlighted);
	}
	return highlighted;
}
