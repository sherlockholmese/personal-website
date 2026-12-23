import { highlightMarkdown } from '#lib/server/highlight.ts';
import { loadAboutPost } from '#lib/blog.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const about = loadAboutPost();

	return {
		post: { ...about, code: await highlightMarkdown(about.markdown) },
		requestedPath: about.path
	};
};
