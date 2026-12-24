# Publishing & licensing

## Licensing

- `@vishwjeet/vue-scheduler` is **MIT** licensed. The licence covers this repository's original code only.
- The package has **no runtime dependencies**. `vue` is a peer dependency (MIT) installed by the application.
- The calendar engine (date maths, timezones, layout, drag & drop, rendering) is original code. No third-party
  calendar library, premium plugin or licence key is used, bundled or required.
- Development tools (Vite, Vitest, Playwright, ESLint, TypeScript …) are used to build and test the package but are
  **not** shipped in the tarball. One of them, `lightningcss` (MPL-2.0), is a CSS tool used by Vite at build time;
  none of its code ends up in `dist/`.

### Licence audit

```bash
npm run build
node scripts/license-report.mjs
```

The script:

1. fails if `dependencies` is not empty;
2. lists every installed package (including transitive ones) with its licence and fails on non-permissive licences
   outside development tooling;
3. checks `dist/` for bundled third-party code (licence banners, `node_modules` paths, undeclared imports);
4. writes [`THIRD_PARTY_LICENSES.md`](../THIRD_PARTY_LICENSES.md).

Run it before every release.

## Release checklist

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run test:e2e          # needs Playwright browsers: npx playwright install chromium
npm run build
node scripts/license-report.mjs
npm run verify:pack       # tarball → fresh Vue 3 app → type-check, build, browser smoke test
```

Then:

1. Update `CHANGELOG.md` (move *Unreleased* to the new version).
2. Bump the version: `npm version patch|minor|major` (creates a git tag).
3. Inspect the tarball contents: `npm pack --dry-run` — only `dist/`, `README.md`, `CHANGELOG.md`, `LICENSE`
   and `package.json` should be listed.
4. Log in to the npm account that owns the `@vishwjeet` scope: `npm login`.
5. Publish (scoped packages are private by default):

   ```bash
   npm publish --access public
   ```

   `prepublishOnly` runs lint, tests and the build again as a safety net. Add `--provenance` when publishing from
   CI (GitHub Actions with `id-token: write`) to attach a signed build attestation.
6. Push the tag: `git push --follow-tags`.

### Pre-releases

```bash
npm version 1.1.0-beta.0
npm publish --access public --tag beta   # users opt in with @beta
```

### Semantic versioning

- **Patch** — bug fixes, no API changes.
- **Minor** — new features, options, slots, events; existing behaviour unchanged.
- **Major** — breaking changes to props, events, slot props, config keys, CSS variable names or types.
  Document migrations in `CHANGELOG.md`.

## What gets published

```
dist/index.js       ES module (tree-shakable, Vue external)
dist/index.cjs      CommonJS build
dist/index.d.ts     + per-module .d.ts files
dist/style.css      all styles
dist/*.map          source maps
README.md CHANGELOG.md LICENSE package.json
```
