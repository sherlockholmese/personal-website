import { marked, type TokenizerAndRendererExtension, type Tokens } from 'marked';
import { highlightedCodeHtml, type HighlightedCode } from './highlighted-code';
import { escapeHtml, slugify } from './text';
import type { MdBlock } from './types';

/**
 * LaTeX math: `$inline$`, `$$display$$` within a paragraph, and `$$` blocks on their own lines.
 * The server renders each expression with KaTeX (see `server/math.ts`) and sends the HTML with the
 * post, so KaTeX never ships to the browser; rendering here only looks that HTML up.
 */
type MathToken = { type: 'math' | 'mathBlock'; raw: string; text: string; display: boolean };

const MATH_BLOCK = /^\$\$[ \t]*\n?([\s\S]+?)\n?[ \t]*\$\$[ \t]*(?:\n+|$)/;
const MATH_DISPLAY_INLINE = /^\$\$((?:\\.|[^\\$])+?)\$\$/;
// Hugs its content and is not followed by a digit, so "$5 and $10" stay text.
const MATH_INLINE = /^\$(?![\s$])((?:\\.|[^\\$\n])+?)(?<!\s)\$(?!\d)/;

const mathBlockExtension: TokenizerAndRendererExtension = {
	name: 'mathBlock',
	level: 'block',
	start: (src) => src.match(/^\$\$/m)?.index,
	tokenizer(src): MathToken | undefined {
		const match = MATH_BLOCK.exec(src);
		if (match) return { type: 'mathBlock', raw: match[0], text: match[1].trim(), display: true };
	},
	renderer: (token) => mathHtml(token.text, true)
};

const mathInlineExtension: TokenizerAndRendererExtension = {
	name: 'math',
	level: 'inline',
	start: (src) => (src.indexOf('$') >= 0 ? src.indexOf('$') : undefined),
	tokenizer(src): MathToken | undefined {
		const display = MATH_DISPLAY_INLINE.exec(src);
		const match = display ?? MATH_INLINE.exec(src);
		if (!match) return;
		return { type: 'math', raw: match[0], text: match[1].trim(), display: !!display };
	},
	renderer: (token) => mathHtml(token.text, token.display)
};

marked.use({
	breaks: true,
	extensions: [mathBlockExtension, mathInlineExtension]
});

/** Rendered math for the markdown being parsed, keyed by `mathKey`. Set only during `parseMarkdown`. */
let renderedMath: Record<string, string> = {};

export function mathKey(tex: string, display: boolean) {
	return `${display ? 'display' : 'inline'}:${tex}`;
}

/** Every math expression in the markdown, for the server to render. */
export function collectMath(tokens: MarkdownTokens) {
	const expressions = new Map<string, { tex: string; display: boolean }>();
	marked.walkTokens(tokens, (token) => {
		if (token.type !== 'math' && token.type !== 'mathBlock') return;
		const { text, display } = token as unknown as MathToken;
		expressions.set(mathKey(text, display), { tex: text, display });
	});
	return expressions;
}

// Unrendered math shows its source rather than disappearing. Display math may sit inside a `<p>`, so
// its wrapper is a span styled as a block.
function mathHtml(tex: string, display: boolean) {
	const html = renderedMath[mathKey(tex, display)];
	if (html) return display ? `<span class="ui-math-display">${html}</span>` : html;
	const source = escapeHtml(display ? `$$${tex}$$` : `$${tex}$`);
	return `<code class="ui-math-source">${source}</code>`;
}

export type MarkdownTokens = ReturnType<typeof marked.lexer>;

export function tokenizeMarkdown(markdown: string): MarkdownTokens {
	return marked.lexer(markdown);
}

export function parseMarkdown(
	tokens: MarkdownTokens,
	highlightedCode: (HighlightedCode | null)[] = [],
	math: Record<string, string> = {}
): MdBlock[] {
	const previousMath = renderedMath;
	renderedMath = math;
	try {
		return markdownBlocks(tokens, highlightedCode);
	} finally {
		renderedMath = previousMath;
	}
}

function markdownBlocks(
	tokens: MarkdownTokens,
	highlightedCode: (HighlightedCode | null)[]
): MdBlock[] {
	const usedHeadingIds = new Map<string, number>();
	let codeIndex = 0;

	return tokens.flatMap((token): MdBlock[] => {
		if (token.type === 'heading') {
			return [
				{
					type: 'heading',
					level: token.depth,
					text: token.text,
					html: inlineHtml(token.text),
					id: headingId(token.text, usedHeadingIds)
				}
			];
		}
		if (token.type === 'paragraph') {
			const dist = distBlock(token.text);
			if (dist) {
				return [dist];
			}
			return [{ type: 'paragraph', html: inlineHtml(token.text) }];
		}
		if (token.type === 'list') {
			const list = token as Tokens.List;
			const items = list.items.map((item: Tokens.ListItem) => item.text);
			return [
				{
					type: 'list',
					items: items.map((item) => inlineHtml(item.replace(/^\s*\d+\.\s+/, ''))),
					ordered: list.ordered
				}
			];
		}
		if (token.type === 'code') {
			const code = codeBlockInfo(token as Tokens.Code);
			return [
				{
					type: 'code',
					language: code.language,
					code: code.text,
					html: highlightedCodeHtml(code.text, highlightedCode[codeIndex++] ?? undefined),
					lineCount: code.lineCount
				}
			];
		}
		if (token.type === 'blockquote') {
			return [{ type: 'quote', html: inlineHtml(token.text) }];
		}
		if (token.type === 'hr') {
			return [{ type: 'hr' }];
		}
		if (token.type === 'mathBlock') {
			const { text } = token as unknown as MathToken;
			return [{ type: 'math', html: mathHtml(text, true) }];
		}
		return [];
	});
}

/** The markdown's fenced code, in the order `parseMarkdown` places its highlighted HTML. */
export function codeBlocks(tokens: MarkdownTokens) {
	return tokens
		.filter((token): token is Tokens.Code => token.type === 'code')
		.map((token) => codeBlockInfo(token));
}

/** Whether any block holds KaTeX output, which needs KaTeX's stylesheet. */
export function hasRenderedMath(blocks: MdBlock[]) {
	const rendered = (html: string) => html.includes('class="katex');
	return blocks.some((block) =>
		block.type === 'list'
			? block.items.some(rendered)
			: 'html' in block && block.type !== 'code' && rendered(block.html)
	);
}

function codeBlockInfo(block: Tokens.Code) {
	const language = block.lang || 'text';
	const text = normalizeCodeBlock(block.text);
	return {
		language,
		text,
		lineCount: text.split('\n').length
	};
}

function inlineHtml(value: string) {
	return decorateImages(marked.parseInline(value) as string);
}

function headingId(text: string, used: Map<string, number>) {
	const base = slugify(text) || 'section';
	const count = used.get(base) ?? 0;
	used.set(base, count + 1);
	return count ? `${base}-${count + 1}` : base;
}

function normalizeCodeBlock(value: string) {
	return value
		.replace(/\r\n?/g, '\n')
		.split('\n')
		.map((line) => line.replace(/[ \t]+$/g, ''))
		.join('\n')
		.replace(/^\n+|\n+$/g, '')
		.replace(/\n{3,}/g, '\n\n');
}

function distBlock(value: string): MdBlock | undefined {
	const match = value.trim().match(/^::dist\[([^\]\n]+)\]\{file=(?:"([^"\n]+)"|'([^'\n]+)')\}$/);
	if (!match) return;

	const label = match[1].trim();
	const file = (match[2] ?? match[3]).trim();
	const segments = file.split('/');

	if (
		!label ||
		file.startsWith('/') ||
		file.includes('\\') ||
		segments.some((segment) => !segment || segment === '.' || segment === '..')
	) {
		return;
	}

	return {
		type: 'dist',
		label,
		file,
		href: `/dist/${segments.map(encodeURIComponent).join('/')}`
	};
}

function decorateImages(html: string) {
	return html.replace(/<img\b([^>]*)>/g, (_match, attributes: string) => {
		const loading = /\sloading=/.test(attributes) ? '' : ' loading="lazy"';
		const decoding = /\sdecoding=/.test(attributes) ? '' : ' decoding="async"';
		return `<img${attributes}${loading}${decoding}>`;
	});
}
