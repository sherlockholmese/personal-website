# Repository Guidelines

## Stack and Commands

This is a Bun-managed SvelteKit 3 application using Svelte 5 runes, TypeScript, Tailwind CSS 4, and `@sveltejs/adapter-node`. SvelteKit configuration lives in `vite.config.ts`; shared imports use the `#lib` subpath alias declared in `package.json`. Node-based tooling requires Node 22.17 or later.

- `bun install --frozen-lockfile`: install the locked dependency set.
- `bun run dev`: start the Vite development server.
- `bun run dev -- --open`: start development and open the site.
- `bun run check`: sync SvelteKit types and run `svelte-check`.
- `bun run check:watch`: run Svelte checks continuously.
- `bun run lint`: run Prettier checks, then ESLint.
- `bun run format`: apply Prettier formatting.
- `bun run build`: create the Node production build in `build/`.
- `bun run preview`: serve the production build locally.
- `docker compose up --build`: build and run the production container on port 3000.

There is no test framework or single-test command. Use `bun run check && bun run lint` as the required validation gate. Run `bun run build` after changing routes, server handlers/loaders, adapters, Vite configuration, or production behavior.

## Application Architecture

`src/lib/TerminalWebsite.svelte` is the main application shell and state coordinator. It owns terminal command execution, history, active post and browser views, URL synchronization through `goto`, focus and mobile keyboard behavior, and blog preview fetching. Components under `src/lib/terminal/components` are product compositions of `src/lib/ui`, driven by this shell.

SvelteKit routes are thin entry points into the same terminal UI. The root, `/about`, `/blog/[...slug]`, and `/photography/[...slug]` loaders assemble route state and all render `TerminalWebsite`. Direct URLs therefore initialize terminal state rather than separate page implementations. Each route's `+page.svelte` passes in the large view it needs (`PostReader` or `PhotographyGallery`) and the shell imports `BlogBrowser` dynamically, so do not import these statically from the shell. `src/hooks.server.ts` marks successful HTML pages cacheable by shared caches, so page loaders must not return visitor-specific data. Keep route parsing in the server loaders and shared lookup logic in `src/lib/blog.ts` or `src/lib/photography.ts`.

`src/lib/blog.ts` eagerly imports every `src/content/blog/**/*.mdx` file as raw text, parses frontmatter with `gray-matter`, normalizes paths, and supplies either metadata lists or full posts to loaders. Blog files require `title`, `date`, `description`, and `tags` frontmatter. Adding a correctly placed MDX file automatically adds it to routing, search, and the virtual filesystem.

`src/lib/terminal/filesystem.ts` projects posts and photography into a virtual filesystem rooted at `/home/sherlock`. Terminal commands such as `cd`, `ls`, `tree`, and `cat` operate on this model, not the host filesystem. Command documentation lives in `src/lib/terminal/help.ts`; autocomplete, `/bin`, and `man` derive from that file. Commands that drive the shell are dispatched in `TerminalWebsite.svelte`, and commands that only print output live in `src/lib/terminal/unix.ts`. Update these surfaces together when adding or changing commands.

Markdown is converted by `src/lib/terminal/markdown.ts` from `marked` tokens into typed blocks rendered by `MarkdownBlocks.svelte`. Fenced code is highlighted with Shiki only on the server by `src/lib/server/highlight.ts` and sent as the post's `code` list (and `/api/blog-preview`'s): style and length runs for both themes, which `highlighted-code.ts` applies to the code. Do not statically import `highlight.ts` or Shiki in client code. LaTeX math (`$inline$`, `$$display$$`, and `$$` blocks on their own lines) is tokenized by a shared `marked` extension in `markdown.ts`, rendered with KaTeX only on the server by `src/lib/server/math.ts`, and sent as the post's `math` map (and `/api/blog-preview`'s); the client places that HTML and loads KaTeX's stylesheet only when a post contains math, so do not import `katex` in client code. The custom `::dist[label]{file="path"}` syntax produces a download block served by `/dist/[...file]`; the server endpoint streams from a private Cloudflare R2 bucket using the server-only helper in `src/lib/server/r2.ts`, defaults to the `dists/` object prefix, and supports HEAD and byte-range requests. Existing Turnstile download access checks remain required.

Photography is discovered dynamically from the private R2 bucket by `src/lib/server/photography.ts`, which lists image objects under `R2_PHOTOGRAPHY_PREFIX` (default `photography/`) and caches the catalog for one minute. `PHOTOGRAPHY_HEADER_KEY` selects one fixed header image, shown once above the unified gallery. `PHOTOGRAPHY_CDN_URL` optionally overrides the image URL base; otherwise images use `/media/photography/<object-key>`. Uploading photos requires no code or metadata list changes. The catalog is served stale-while-revalidate, carries each object's ETag as a `v=` URL version (cached immutably), and measures photo dimensions in the background. The root layout sends only object keys, for the virtual filesystem; `src/routes/photography/+layout.server.ts` sends the full catalog, and the gallery derives resized URLs from it. The gallery requests resized WebP copies with `?w=<width>` (widths in `PHOTOGRAPH_VARIANT_WIDTHS`), produced by `Bun.Image` in `src/lib/server/photo-variants.ts` and held in a bounded memory cache that is filled in the background at startup and after new uploads; under Node, such as the Vite dev server, the original is served instead. Camera and capture date are read from embedded EXIF/XMP on demand through `/api/photography-metadata`, backed by `src/lib/server/image-metadata.ts`. Original JPEGs are served with EXIF and XMP location data blanked, which is why they ignore byte ranges. Preserve bucket folders in photo routes and virtual files; folder links open the complete gallery. Do not expose private R2 credentials in client code.

`src/lib/ui` is the component library the whole site is built from, imported from `#lib/ui/index.ts`. It holds the terminal design language (the window frame, panels, prompts, buttons, form controls, tables, callouts, dialogs, and lightbox) as Svelte 5 components that read the semantic tokens in `src/lib/ui/styles/tokens.css`. Build pages from `TerminalPage` and these components, and keep layout specific to one surface in that surface's scoped `<style>`. `src/lib/ui/README.md` documents every component, and the development-only `/ui` route renders a live gallery. When you add a component, export it from `index.ts`, document it, and add it to the gallery.

`src/routes/layout.css` only imports Tailwind, `src/lib/ui/styles/tokens.css` (design tokens, base interaction rules, and keyframes), and `src/lib/ui/styles/prose.css` (markdown typography). Raw color values belong only in `tokens.css`; other styling lives in scoped component styles, with 760px as the primary mobile breakpoint. `+layout.svelte` loads this stylesheet, and `src/app.html` loads Geist Mono from Google Fonts and preloads its upright Latin file.

The production image is built with Bun and runs the adapter-node output using `bun build/index.js`. Docker Compose reads R2 credentials from `.env`; there is no local distribution mount. Docker excludes local `dists/` and `static/photography/` from its build context.

## Change Conventions

Follow existing Svelte 5 runes patterns such as `$state`, `$derived`, `$effect`, and `$props`. Keep components PascalCase, TypeScript identifiers camelCase, and CSS classes lowercase kebab-case. Prefer shared terminal logic in `src/lib/terminal` over expanding already large UI components, and do not add dependencies without approval.

Preserve the terminal aesthetic and reuse existing components and CSS tokens. For UI work, inspect both desktop and mobile behavior, including relevant terminal commands, direct route loading, browser panels, post rendering, code blocks, images, error states, and focus or keyboard behavior.

Do not delete or overwrite files under `src/content/blog` or `static` unless the task explicitly requires it. Recent commits use concise conventional prefixes such as `feat:` and `fix:`.
