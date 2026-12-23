import { loadPhotographyCatalog } from '#lib/server/photography.ts';
import { loadTerminalLayoutData } from '#lib/blog.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async () => {
	const { photographs, headerPhotograph } = await loadPhotographyCatalog();

	return {
		...loadTerminalLayoutData(),
		// Only what the virtual filesystem needs; /photography loads the full catalog.
		photographKeys: [...photographs, ...(headerPhotograph ? [headerPhotograph] : [])].map(
			({ id }) => id
		),
		asciiSeed: Math.floor(Math.random() * 0x100000000)
	};
};
