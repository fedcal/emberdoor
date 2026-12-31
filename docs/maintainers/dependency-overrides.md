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
5. Do what the next section says: the lock file changed.

## When a lock file changes, for any reason

1. Run `node scripts/dependency-lists.mjs`. It writes `docs/records/dependencies/site.cdx.json` and
   `desktop.cdx.json` from the two lock files, and a unit test fails until they are up to date.
2. Look at the licences of the packages that are new or changed: the difference of the two lists shows
   them, one on each line. A licence that is not in the list already is the case to stop at.
3. Write what you found in `docs/records/reviews/licences-<date>.json` (`review.v1`, dimension
   `licence`), and commit it with the lists or after them. State what you did not read.
