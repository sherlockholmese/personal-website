import { loadPhotographyCatalog } from '#lib/server/photography.ts';
import type { LayoutServerLoad } from './$types';

// In a layout rather than the page, so opening a photograph does not send the catalog again.
export const load: LayoutServerLoad = async ({ setHeaders }) => {
	const catalog = await loadPhotographyCatalog();
	if (catalog.photographyUnavailable) setHeaders({ 'cache-control': 'no-store' });
	return catalog;
};
