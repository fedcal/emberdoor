# Emberdoor documentation site

Astro + Starlight, English and Italian, published to GitHub Pages by
`.github/workflows/docs.yml` on every push to `main` that touches `site/`.

```bash
npm ci
npm run dev      # http://localhost:4321/
npm run build    # writes dist/, including the Pagefind search index
```

## Structure

```
src/content/docs/en/    English pages   (defaultLocale)
src/content/docs/it/    Italian pages   — same filenames, same sidebar.order
src/components/Footer.astro   footer with federicocalo.dev and the independence notice
src/styles/emberdoor.css        light and dark palettes, both defined explicitly
```

A missing Italian page falls back to the English one rather than 404ing, and Starlight marks it as
untranslated. That is deliberate: an incomplete translation should degrade, not break.

## Rules for writing pages

- **Document only what exists.** Before describing a command, a flag or an MCP tool, check it in
  the source. Inventing a plausible flag is the worst failure this site can have.
- Italian pages keep the English filename and `sidebar.order`. Only the content is translated.
- Write Italian with full orthography: `è`, `perché`, `così`, `più`. Never ASCII substitutes.
- Internal links start at the site root: `/en/...`, `/it/...`.
- Use `.mdx` only when the page imports a component; plain `.md` otherwise.

## The domain

The site is published at `https://emberdoor.federicocalo.dev`. Three things must agree: the custom
domain in the repository's Pages settings; the DNS `CNAME` record of that host, which points at
`fedcal.github.io`; and `site` in `astro.config.mjs`, with `base` at `'/'`. There is no `CNAME` file:
a workflow publishes the site, and GitHub ignores the file then.

To change the host, set the domain in the settings **before** the DNS record: a record that points at
GitHub with no repository claiming it lets somebody else publish there. DNS and the certificate can
take up to 24 hours each. The runbook `rename-the-product` has the steps and the way back.

## The presentation video

The home page has a player (`src/components/Film.astro`). The films are **not in this repository**: a
marketplace install clones it, and every version of a video would stay in its history. They are the assets
of a GitHub release, and `scripts/fetch-film.mjs` (part of `prebuild`) puts them in `public/film/` and
checks each against the sha256 in `src/data/film.json`. With `release` set to `null` there, and no file in
`public/film/`, the site is built without the player. The steps to publish them are in the runbook
`publish-film`.

To try the player with local files, copy them into `public/film/` (ignored by git) under the names
`filmFiles()` gives in `src/lib/film.mjs`, build, then run `node --test test/film-player.test.mjs` from `site/`.
