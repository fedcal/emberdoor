// The palette files and the logo variants a project holds, for the brand kit (ROADMAP M146, REQ-CRAFT-026).
// The palette and the variants are made by `design-palette` of emberdoor-dev; this file only finds them.
import fs from 'node:fs';
import path from 'node:path';

/** The line recolour-logo of emberdoor-dev ends each variant with; a test compares the two. */
export const VARIANT_STAMP = '<!-- Made by Emberdoor recolour-logo from ';

const SKIPPED = new Set(['node_modules', 'vendor', 'dist', 'build', 'out', 'target', 'coverage', 'test', 'tests', 'fixtures', '__tests__', '__fixtures__']);
const PALETTE_NAME = /^(?:.*[-_.])?(?:palette|colou?rs)(?:[-_.]tokens)?\.(?:css|scss|sass|less|json|ya?ml|[cm]?[jt]s)$|^(?:.*[-_.])?tokens\.json$/i;
const COLOUR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b|\b(?:rgba?|hsla?|oklch|oklab)\(\s*[\d.]|"colorSpace"\s*:/gi;
const MAX_FILES = 20_000;
const MAX_BYTES = 1_000_000;

/** A file named as a palette or a token file, with two colours or more in it. */
const holdsPalette = (text) => (text.match(COLOUR)?.length ?? 0) >= 2;

/** `{ palettes, variants, unread }`: paths from the root with "/". `unread` says why the search is not whole. */
export function brandFiles(root) {
  const found = { palettes: [], variants: [], unread: [] };
  let seen = 0;
  const walk = (dir) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { found.unread.push(`a folder cannot be read (${e.code})`); return; }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (seen > MAX_FILES) return;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (!e.name.startsWith('.') && !SKIPPED.has(e.name)) walk(full); continue; }
      if (!e.isFile()) continue;
      seen += 1;
      const palette = PALETTE_NAME.test(e.name) && e.name !== 'tokens.manifest.json';
      if (!palette && !/\.svg$/i.test(e.name)) continue;
      const name = path.relative(root, full).split(path.sep).join('/');
      let text;
      try {
        if (fs.statSync(full).size > MAX_BYTES) { found.unread.push(`${name} is larger than 1 MB`); continue; }
        text = fs.readFileSync(full, 'utf8');
      } catch (err) { found.unread.push(`${name} cannot be read (${err.code})`); continue; }
      if (palette && holdsPalette(text)) found.palettes.push(name);
      else if (!palette && text.includes(VARIANT_STAMP)) found.variants.push(name);
    }
  };
  walk(root);
  if (seen > MAX_FILES) found.unread.push(`more than ${MAX_FILES} files: the search stopped`);
  return found;
}

/** "a/palette.tokens.json" and "a/palette.css" are one palette in two forms. */
export const paletteOf = (name) => name.replace(/(?:[-_.]tokens)?\.[^./]+$/i, '');
