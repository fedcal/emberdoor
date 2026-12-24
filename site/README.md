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

The site is published at `https://emberdoor.federicocalo.dev`. Three things must agree: the DNS `CNAME`
record of that host, which points at `fedcal.github.io`; `site/public/CNAME`, which holds only the
hostname; and `site` in `astro.config.mjs`, with `base` at `'/'`.

To change the host, add the DNS record first and wait until it resolves: Pages answers on the new host
as soon as `public/CNAME` is published. GitHub then issues a certificate, which can take up to an hour.
