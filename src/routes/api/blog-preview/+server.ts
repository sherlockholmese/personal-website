import { loadPost, postPreviewMarkdown } from '#lib/blog.ts';
import { highlightMarkdown } from '#lib/server/highlight.ts';
import { mathFor } from '#lib/server/math.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request, url }) => {
	const path = url.searchParams.get('path') ?? '';
	const post = path ? loadPost(path) : undefined;

	if (!post) {
		return Response.json({ message: 'post not found' }, { status: 404 });
	}

	// Terminal commands such as `wc` and `grep` need the whole post, not the preview.
	// They print source, so they get no rendered math or code.
	const full = url.searchParams.has('full');
	const markdown = full ? post.markdown : postPreviewMarkdown(post.markdown);
	const body = JSON.stringify(
		full
			? { markdown }
			: {
					markdown,
					math: mathFor(markdown, post.math),
					code: await highlightMarkdown(markdown)
				}
	);
	const etag = previewEtag(body);
	const headers = {
		'cache-control': 'public, max-age=0, must-revalidate',
		'content-type': 'application/json',
		etag
	};

	if (request.headers.get('if-none-match') === etag) {
		return new Response(null, { status: 304, headers });
	}

	return new Response(body, { headers });
};

function previewEtag(body: string) {
	let hash = 2166136261;
	for (let index = 0; index < body.length; index += 1) {
		hash ^= body.charCodeAt(index);
		hash = Math.imul(hash, 16777619);
	}
	return `"${(hash >>> 0).toString(16)}-${body.length}"`;
}
