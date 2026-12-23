import { normalizePostPath, resolveBlogPath } from '#lib/blog.ts';
import { highlightMarkdown } from '#lib/server/highlight.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const requestedPath = normalizePostPath(['blog', params.slug].filter(Boolean).join('/'));
	const resolution = resolveBlogPath(requestedPath);

	return {
		post:
			resolution.kind === 'post'
				? { ...resolution.post, code: await highlightMarkdown(resolution.post.markdown) }
				: undefined,
		requestedPath,
		notFound: resolution.kind === 'missing'
	};
};
