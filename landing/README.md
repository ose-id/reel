# Reel landing page

The download page for Reel: Vue 3, Vite, Tailwind CSS 4. A Bun workspace in this monorepo; package versions follow the `catalog` in the root `package.json`.

```bash
bun install          # from the repo root
bun run landing:dev  # http://localhost:5174
bun run landing:build
```

## What is where

- Page text: `src/content/en.ts` and `id.ts` (same shape, checked by TypeScript). Language choice is shared with the app (`shared/locale.ts`); English is the default.
- Site address, repo and release links: `src/config.ts`.
- `src/components/`: `layout/` (header, footer), `sections/` (one per page section), `visuals/` (grass, butterflies, app tour, illustrations, size bars), `ui/` (buttons and other small reusable controls).
- The download button takes the exe from the latest GitHub release (`composables/useLatestRelease.ts`); if the API is unreachable it links to the release page.
- The grass is drawn with WebGL2 (`utils/meadow/geometry.ts` shapes it, `utils/meadow/renderer.ts` animates the wind, built only when a meadow nears the screen). Hill shapes and colors are in `HILLS`.
- The size calculator (`utils/sizeEstimates.ts`) uses the app's own formulas.
- Appear-on-scroll: the `v-reveal` directive (`directives/reveal.ts`).
- The logo comes from `src/assets/`, the hero tour from real app screenshots in `docs/tour/<lang>-<step>.png`.

## SEO and link previews

- `bun run landing:build` prerenders two pages, `/` (English) and `/id/` (Indonesian), so crawlers and link previews read real HTML. The browser then hydrates them.
- `src/head.ts` writes title, description, canonical, `hreflang`, Open Graph, Twitter and JSON-LD tags from the page text, plus `sitemap.xml` and `robots.txt`. `scripts/prerender.ts` puts them in `dist/`.
- Preview images are `public/og/<lang>.jpg` (1200×630, under 600 KB for WhatsApp). Run `bun run og` in `landing/` after changing the headline, the hero look or the screenshots. It needs Edge (or `BROWSER_PATH`) and takes its layout from `src/og/OgCard.vue`.

## Style

Deliberately different from the desktop app: blue sky, grass, night-blue cards. Fonts: [Quintessential](https://fonts.google.com/specimen/Quintessential) for the hero and section titles, [Geomini](https://fonts.google.com/specimen/Geomini) for everything else (both OFL, self-hosted through Fontsource). Always light.

Font loading: both woff2 files are preloaded (`src/head.ts`). Until they arrive, size-matched system fonts stand in so headings do not jump: [fontaine](https://github.com/made-in-common/fontaine) generates the one for Quintessential (`vite.config.ts`), and the "Reel Sans" ones are written by hand in `src/assets/main.css`. Re-measure those if the body font changes.

Rules that keep it from reading as generated:

- No claims, numbers, client logos or testimonials that are not real.
- No eyebrow labels, pill badges or slogans that would fit any product. Say what the app does with concrete formats.
- Every animation shows something (wind, a queue filling, a flow lighting up) and stops when off screen or when the visitor asks for reduced motion.

## Deploy

The build output is static, in `landing/dist/`. Asset paths follow `SITE_URL` in `src/config.ts`, so change it when the site moves. The live site is https://reel.ose.web.id/ on GitHub Pages: Settings → Pages (Source "GitHub Actions", custom domain), then run the "Deploy landing" workflow (`.github/workflows/pages.yml`). On Vercel: Root Directory `landing`, framework Vite, install command `bun install`.
