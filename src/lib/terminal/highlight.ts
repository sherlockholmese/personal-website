import type { HighlighterCore, ThemedToken } from '@shikijs/core';
import type { HighlightedCode } from './highlighted-code';
import { bundledLanguages, type BundledLanguage } from 'shiki/langs';

// Shiki and its grammars are large. Posts are highlighted on the server (`server/highlight.ts`),
// so client code must only import this module dynamically.

const extraLanguageAliases: Record<string, BundledLanguage> = {
	nasm: 'asm'
};

let highlighterPromise: Promise<HighlighterCore> | undefined;

/**
 * Highlights code for both themes at once: colors are `light-dark()` pairs, which follow the
 * `color-scheme` that `tokens.css` sets. Returns undefined when highlighting fails.
 */
export async function highlightCode(
	code: string,
	language: string
): Promise<HighlightedCode | undefined> {
	try {
		highlighterPromise ??= createCodeHighlighter();
		const highlighter = await highlighterPromise;
		const lang = normalizeHighlightLanguage(language);
		if (lang !== 'text') await highlighter.loadLanguage(bundledLanguages[lang]);
		const { tokens, fg } = highlighter.codeToTokens(code, {
			lang,
			themes: { light: 'vitesse-light', dark: 'vitesse-dark' },
			defaultColor: 'light-dark()'
		});
		return toRuns(tokens, `color:${fg?.split(';')[0]}`);
	} catch {
		return undefined;
	}
}

function toRuns(lines: ThemedToken[][], plainStyle: string): HighlightedCode {
	const styles = [plainStyle];
	const runs: number[] = [];
	const add = (style: number, length: number) => {
		if (runs.length && runs[runs.length - 2] === style) runs[runs.length - 1] += length;
		else runs.push(style, length);
	};
	lines.forEach((line, index) => {
		// Whitespace shows no color, so it joins the run before it, as does each line break.
		if (index) add(runs.at(-2) ?? 0, 1);
		for (const { content, htmlStyle } of line) {
			// `light-dark()` already holds both colors; Shiki's own variables would repeat them.
			const style = Object.entries(htmlStyle ?? {})
				.filter(([name]) => !name.startsWith('--'))
				.map(([name, value]) => `${name}:${value}`)
				.join(';');
			if (!content.trim()) add(runs.at(-2) ?? 0, content.length);
			else if (!style) add(0, content.length);
			else {
				if (!styles.includes(style)) styles.push(style);
				add(styles.indexOf(style), content.length);
			}
		}
	});
	return { styles, runs };
}

async function createCodeHighlighter() {
	const [{ createHighlighterCore }, { createJavaScriptRegexEngine }, { default: dark }, light] =
		await Promise.all([
			import('@shikijs/core'),
			import('@shikijs/engine-javascript'),
			import('@shikijs/themes/vitesse-dark'),
			import('@shikijs/themes/vitesse-light')
		]);

	return createHighlighterCore({
		engine: createJavaScriptRegexEngine(),
		langs: [],
		themes: [dark, light.default]
	});
}

function normalizeHighlightLanguage(language: string): BundledLanguage | 'text' {
	const normalized = language.toLowerCase();
	const resolved = extraLanguageAliases[normalized] ?? normalized;
	return resolved in bundledLanguages ? (resolved as BundledLanguage) : 'text';
}
