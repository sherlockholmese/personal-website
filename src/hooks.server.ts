import { dev } from '$app/env';
import { loadPhotographyCatalog } from '#lib/server/photography.ts';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';

// Pages are the same for every visitor, so a shared cache such as Cloudflare may hold them.
// Browsers still revalidate. Kept short because old pages name assets a new deploy removes.
const PAGE_CACHE_CONTROL =
	'public, max-age=0, must-revalidate, s-maxage=600, stale-while-revalidate=3600';

// Lists and resizes photographs ahead of the first visitor, without delaying startup.
export const init: ServerInit = () => {
	void loadPhotographyCatalog();
};

export const handle: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	if (
		!dev &&
		response.status === 200 &&
		response.headers.get('content-type')?.startsWith('text/html') &&
		!response.headers.has('cache-control')
	) {
		response.headers.set('cache-control', PAGE_CACHE_CONTROL);
	}
	return response;
};
