# Contributing to World Data Atlas

Thanks for helping improve the atlas. The project values small, verifiable changes: accurate data, clear writing, accessible interfaces and no unnecessary dependencies.

## Before you start

- Open an issue for data corrections, accessibility problems or substantial feature proposals.
- Do not include secrets, API keys or private data in issues, commits or pull requests.
- Keep the site local-first: no third-party scripts, trackers, remote fonts or analytics.
- Do not add npm dependencies unless there is a clear, reviewed reason. The production site runs on Astro and plain browser JavaScript; the 3D engine has no runtime dependencies.
- Missing values must never be converted to zero. Every displayed value needs its unit, year and source context.

## Local setup

Requires Node 22.23.4 or newer (tested on Node 24).

```sh
npm ci
npm run dev
npm run build
npm run preview
```

`npm run build` validates the committed data, runs `astro check`, builds `dist/` and runs `scripts/postbuild.mjs`, which copies the standalone `preview.html` and `assets/` into `dist/`.

## Checks to run before opening a pull request

```sh
npm run data:validate
npm run test:a11y
npm run test:interactions
npm run test:preview
```

The test suites start a preview server on `http://127.0.0.1:4321` if one is not already running. To test a base-path build, set `BASE_PATH=/world-data-atlas` when running `npm run test:preview`.

If your change touches `public/assets/atlas-3d.js`, copy the same file to `assets/atlas-3d.js` so the home page and the interactive tour use the identical engine.

## Data changes

- Indicator metadata lives in `scripts/indicators.mjs`.
- `scripts/fetch-world-bank.mjs` downloads WDI bulk archives into `data/raw/` (gitignored) and regenerates `src/data/*.json` and `public/datapackage.json`. Use `node scripts/fetch-world-bank.mjs --cache-only` to rebuild from cached archives.
- Commit generated data files when data changes, and mention the snapshot date and affected indicators in the pull request.
- Run `npm run data:validate` and confirm coverage counts in `src/data/meta.json`.
- The CO₂ per person series comes from an archived WDI bulk file. Keep the caveat visible whenever that series changes.
- Do not hand-edit generated files in `src/data/` unless a script cannot produce the fix; explain why in the pull request.

## Accessibility and content standards

- Target WCAG 2.2 AA: keyboard access, visible focus, semantic headings, useful labels, sufficient contrast and no keyboard traps.
- Respect `prefers-reduced-motion`; 3D views must start paused for reduced motion and provide a working text fallback when WebGL is unavailable.
- Write plainly. Explain units, years and methods in the page where the number appears.
- Charts need accessible text summaries or data tables that convey the same information.
- Keep claims honest: no invented live values, no implied affiliation with the World Bank and no unsupported causal language.

## Pull request checklist

- [ ] The change is focused and follows the existing style.
- [ ] `npm run build` passes.
- [ ] Relevant test suites pass, including `tests/preview.mjs` for tour, 3D mission or Academy changes.
- [ ] New UI text is clear, sourced where needed and free of tracking or external script requests.
- [ ] Media or README changes do not include secrets or licensed material without attribution.

By participating, you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
