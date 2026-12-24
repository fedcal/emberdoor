#!/usr/bin/env node
// Generates reference/index (EN and IT): every reference page with its description, read from the
// pages' own frontmatter, in sidebar order.
//   node site/scripts/gen-reference-index.mjs           write the pages
//   node site/scripts/gen-reference-index.mjs --check   exit 1 on drift
// Node standard library only.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { docsRoot, emit, yamlString } from './lib/gen-util.mjs';
import { pageFacts } from './lib/page-facts.mjs';
import { cell } from './lib/table-cell.mjs';

const T = {
  en: {
    title: 'Reference',
    description: 'Every reference page of the Foundry site with what it covers: gates, hooks, contracts, configuration, command line, agents and skills.',
    intro: 'Reference pages describe what Foundry does and nothing else. Most are generated from the code, so they cannot drift from it; the tutorial and how-to pages are under [Docs](/foundry/en/start/).',
    cols: ['Page', 'What it covers'],
  },
  it: {
    title: 'Riferimento',
    description: 'Ogni pagina di riferimento del sito di Foundry con ciò che copre: gate, hook, contratti, configurazione, riga di comando, agenti e skill.',
    intro: 'Le pagine di riferimento descrivono che cosa fa Foundry e nient\'altro. La maggior parte è generata dal codice, quindi non può divergere da esso; i tutorial e le guide operative sono sotto [Documentazione](/foundry/it/start/).',
    cols: ['Pagina', 'Che cosa copre'],
  },
};

function page(loc) {
  const dir = join(docsRoot, loc, 'reference');
  const rows = [];
  let newest = '';
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    let file;
    let slug;
    if (f.isFile() && f.name.endsWith('.md') && f.name !== 'index.md') { file = join(dir, f.name); slug = f.name.replace(/\.md$/, ''); }
    else if (f.isDirectory()) { file = join(dir, f.name, 'index.md'); slug = f.name; }
    else continue;
    const d = pageFacts(readFileSync(file, 'utf8'), file);
    if (!d.title || !d.description) throw new Error(`${file}: title and description are required`);
    if (d.reviewed > newest) newest = d.reviewed;
    rows.push({ slug, ...d });
  }
  rows.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
  return [
    '---',
    `title: ${yamlString(T[loc].title)}`,
    `description: ${yamlString(T[loc].description)}`,
    'sidebar:',
    '  order: 0',
    `last_reviewed: "${newest}"`,
    '---',
    '',
    T[loc].intro,
    '',
    `| ${T[loc].cols.join(' | ')} |`,
    '|---|---|',
    ...rows.map((r) => `| [${cell(r.title)}](/foundry/${loc}/reference/${r.slug}/) | ${cell(r.description)} |`),
    '',
  ].join('\n');
}

emit(
  'gen-reference-index',
  Object.fromEntries(['en', 'it'].map((l) => [`site/src/content/docs/${l}/reference/index.md`, page(l)])),
  process.argv.slice(2),
);
