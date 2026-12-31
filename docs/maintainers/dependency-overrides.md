# Dependency overrides

For maintainers. `package.json` takes no comments, so every npm `overrides` entry is explained here.
An override forces a version outside the range that the parent package declares: nobody upstream has
tested that combination, so each one records how it was proved here and when it goes away.

| Where | Override | Why | Remove when |
|---|---|---|---|
| `site/package.json` | under `svgo`: `css-select ^7.0.0`, `css-what ^8.1.0` | Takes `css-what` 8.1.0 and `domutils` 4.1.2, which fix the advisories open on `css-what` below 8.1.0 and `domutils` below 4.1.0. `svgo` 4.1.0 asks for `css-select ^6` and `css-what ^7`. | A `svgo` release asks for those ranges itself ([svg/svgo#2357](https://github.com/svg/svgo/pull/2357)) and `astro` accepts that release. |
| `desktop/package.json` | under `@electron/asar`: `glob ^15.0.14` | Takes the fix for GHSA-ph72-6qx5-m2gq and GHSA-w4g8-mp59-hhc3, which `glob` 14 does not have. `@electron/asar` 4.3.4 asks for `glob ^14`. | An `@electron/asar` release asks for `glob` 15 ([electron/asar#516](https://github.com/electron/asar/pull/516)) and `@electron/packager` accepts that release. |

None of these advisories was reachable here when the overrides were added (2026-12-31).

## How they were proved (2026-12-31)

- `svgo`: the 375 plugin fixtures of `svgo` 4.1.0 pass before and after; its selector functions, the
  repository's SVG files and one sample that uses many selectors give the same output; the built site
  is the same apart from the search index.
- `glob`: the unsigned macOS app, packaged before and after, holds the same files with the same
  hashes in `app.asar`, except the third-party notices, which list the new versions.

## When you touch one

1. Change the entry, then run `npm install --package-lock-only --ignore-scripts` in that folder.
2. Run `npm audit` there, and the build or the package step that uses the dependency.
3. In `desktop/`, run `node scripts/licences.mjs` to write the third-party notices again.
4. When the override is no longer needed, delete it and its row here.
