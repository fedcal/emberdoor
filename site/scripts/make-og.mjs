// Renders site/public/og.png (1200x630), the social card, from the logo mark and the project's
// mission line. Run by hand when the line changes: `node scripts/make-og.mjs` in site/.
// It is not part of the build: the PNG is committed, so a build never depends on system fonts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { startedDirectly } from '../../scripts/lib/entry.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '..', 'public', 'og.png');

export const OG_LINES = ['The departments of an IT consulting company,', 'working together on your project.'];
export const OG_ALT = `Foundry logo mark and the line "${OG_LINES.join(' ')}"`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#ffffff"/>
  <rect x="0" y="0" width="1200" height="12" fill="#c2622f"/>
  <g transform="translate(90 96) scale(4.5)">
    <rect width="32" height="32" rx="7" fill="#c2622f"/>
    <path d="M9 8h14v4h-9v4h7.5v4H14v8H9z" fill="#fff"/>
  </g>
  <text x="270" y="200" font-family="Helvetica, Arial, sans-serif" font-size="96" font-weight="700" fill="#c2622f">Foundry</text>
  <text x="90" y="360" font-family="Helvetica, Arial, sans-serif" font-size="44" font-weight="700" fill="#17181c">${OG_LINES[0]}</text>
  <text x="90" y="420" font-family="Helvetica, Arial, sans-serif" font-size="44" font-weight="700" fill="#17181c">${OG_LINES[1]}</text>
  <text x="90" y="540" font-family="Helvetica, Arial, sans-serif" font-size="32" fill="#5a5d66">A framework for Claude Code · rules applied, not suggested</text>
</svg>`;

if (startedDirectly(import.meta.url)) {
  await sharp(Buffer.from(svg)).png().toFile(out);
  const meta = await sharp(out).metadata();
  console.log(`wrote ${path.relative(process.cwd(), out)} ${meta.width}x${meta.height}, ${fs.statSync(out).size} bytes`);
}
