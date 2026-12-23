import { escapeHtml } from './text';

/**
 * Highlighting for a block of code, sent beside the code itself rather than as markup, which would
 * repeat every line. `runs` alternates an index into `styles` and a length in characters. Style 0
 * is the block's plain text, which the other styles override.
 */
export type HighlightedCode = { styles: string[]; runs: number[] };

export function highlightedCodeHtml(code: string, highlighted?: HighlightedCode) {
	let html = '';
	let offset = 0;
	const { styles, runs } = highlighted ?? { styles: [], runs: [] };
	for (let index = 0; index < runs.length; index += 2) {
		const text = escapeHtml(code.slice(offset, (offset += runs[index + 1])));
		html += runs[index] ? `<span style="${styles[runs[index]]}">${text}</span>` : text;
	}
	const plain = styles[0] ? ` style="${styles[0]}"` : '';
	return `<pre${plain} tabindex="0"><code>${html}${escapeHtml(code.slice(offset))}</code></pre>`;
}
