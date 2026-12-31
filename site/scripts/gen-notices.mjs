#!/usr/bin/env node
// Generates project/notices.md (EN, IT): the licence notices of the packages with code in the built site, from their installed files.
// The names are in site/src/data/shipped-packages.json, which check-notices.mjs compares with each build.
//   node site/scripts/gen-notices.mjs           write the pages
//   node site/scripts/gen-notices.mjs --check   exit 1 if a committed page differs
// Exit 2 when a package is not installed (`npm ci` in site/), or when what a package contains has to be read again. Node standard library only.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { emit, readRepo, repoRoot, reviewDate } from './lib/gen-util.mjs';
import { noticeBlock, noticeOf } from '../../scripts/lib/notices.mjs';

const LIST = 'site/src/data/shipped-packages.json';
const INSTALLED = path.join(repoRoot, 'site', 'node_modules');
const stop = (why) => { console.error(`gen-notices: ${why}`); process.exit(2); };

/** The site has only the helper of Vite that loads a file. Its licence file goes on with what is inside the tool, from this heading. */
const VITE_TOOL = '\n# Licenses of bundled dependencies\n';
/** Works of others that a package contains with their notice inside a file: the comment at the head of the file. */
const WITHIN = [{ name: 'Night Owl VS Code Theme', licence: 'MIT', file: '@astrojs/starlight/dist/integrations/expressive-code/themes/night-owl-dark.js' }];
/**
 * What Pagefind contains by its own build files, and has no notice for in its installed files. Read on `read` in pagefind_web/Cargo.toml
 * and pagefind_ui/default/package.json of that version, with the licence that crates.io and npm give. Another version: read them again.
 */
const PAGEFIND = {
  version: '1.6.0', read: '2026-12-31',
  parts: [
    ['Svelte', '^4.2.1', 'MIT', 'https://github.com/sveltejs/svelte'], ['bcp-47', '^2.1.2', 'MIT', 'https://github.com/wooorm/bcp-47'],
    ['wasm-bindgen', '0.2.122', 'MIT OR Apache-2.0', 'https://github.com/wasm-bindgen/wasm-bindgen'], ['bit-set', '0.11', 'Apache-2.0 OR MIT', 'https://github.com/contain-rs/bit-set'],
    ['pagefind_stem', '1.0.0', 'MIT', 'https://crates.io/crates/pagefind_stem'], ['minicbor', '2.2.2', 'BlueOak-1.0.0', 'https://github.com/twittner/minicbor'],
    ['hifijson', '0.5', 'MIT', 'https://github.com/01mf02/hifijson'], ['write-json', '0.1.4', 'MIT OR Apache-2.0', 'https://github.com/matklad/write-json'],
  ],
};

const day = (date, lang) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date));

const WORDS = {
  en: {
    title: 'Third-party notices', description: 'The code by others that this website sends to your browser, with the licence notice of each package.',
    intro: `This website sends your browser some code that others wrote. Below is the licence notice of each package,
copied from the files installed to build the site. Of Vite, the site has only the helper that loads a
file, so the licences of what is inside the Vite tool are left out.

This page is only about the website. The desktop app has
[its own notices](https://github.com/fedcal/emberdoor/blob/main/desktop/THIRD-PARTY-NOTICES.md).`,
    packages: 'Packages', within: 'Inside Starlight', pagefind: 'Inside Pagefind',
    about: (p) => `The search of this site is made by Pagefind ${p.version}. Its build files name the software below, and its installed
files have no notice for it. The licence is the one that each project states, read on ${day(p.read, 'en')}.
The list has what Pagefind names itself, and not what these projects need in turn.`,
    head: ['Software', 'Version asked for', 'Licence'],
  },
  it: {
    title: 'Avvisi di terze parti', description: 'Il codice di altri che questo sito invia al tuo browser, con l\'avviso di licenza di ogni pacchetto.',
    intro: `Questo sito invia al tuo browser del codice scritto da altri. Qui sotto c'è l'avviso di licenza di ogni
pacchetto, copiato dai file installati per costruire il sito. Di Vite il sito ha solo la funzione che carica un file,
quindi le licenze di ciò che sta dentro lo strumento Vite non ci sono. Gli avvisi sono in inglese, come li hanno
scritti gli autori.

Questa pagina riguarda solo il sito. L'app desktop ha
[i suoi avvisi](https://github.com/fedcal/emberdoor/blob/main/desktop/THIRD-PARTY-NOTICES.md).`,
    packages: 'Pacchetti', within: 'Dentro Starlight', pagefind: 'Dentro Pagefind',
    about: (p) => `La ricerca di questo sito è fatta con Pagefind ${p.version}. I suoi file di costruzione nominano il software qui
sotto, e i suoi file installati non hanno avvisi che lo riguardino. La licenza è quella che ogni progetto
dichiara, letta il ${day(p.read, 'it')}. L'elenco ha ciò che Pagefind nomina, e non ciò di cui questi progetti hanno
bisogno a loro volta.`,
    head: ['Software', 'Versione richiesta', 'Licenza'],
  },
};

function installed(name) {
  if (!existsSync(path.join(INSTALLED, name, 'package.json'))) stop(`${name} is not installed: run \`npm ci\` in site/`);
  const notice = noticeOf(path.join(INSTALLED, name));
  if (name !== 'vite') return notice;
  if (!notice.text.includes(VITE_TOOL)) stop('the licence file of Vite has another form: read it again');
  return { ...notice, text: notice.text.split(VITE_TOOL)[0].trim() };
}

/** The comment at the head of a text that a package keeps as a string of JavaScript. */
function noticeWithin({ file }) {
  const found = /"\/\*\*((?:[^"\\]|\\.)*?)\*\//.exec(readFileSync(path.join(INSTALLED, file), 'utf8'))?.[1];
  if (!found || !/copyright/i.test(found)) stop(`${file} no longer begins with its notice: read it again`);
  return JSON.parse(`"${found}"`).split('\n').map((l) => l.replace(/^\s*\* ?/, '')).join('\n').trim();
}

const packages = JSON.parse(readRepo(LIST)).map(installed);
const pagefind = packages.find((p) => p.name === 'pagefind');
if (pagefind && pagefind.version !== PAGEFIND.version) stop(`Pagefind is ${pagefind.version}, and what it contains was read for ${PAGEFIND.version}: read it again and correct PAGEFIND`);
const date = reviewDate([LIST, 'site/package-lock.json', 'site/scripts/gen-notices.mjs']);
const within = WITHIN.map((w) => `### ${w.name} (${w.licence})\n\n\`\`\`text\n${noticeWithin(w)}\n\`\`\`\n`).join('\n');

const page = (w) => `---
title: ${JSON.stringify(w.title)}
description: ${JSON.stringify(w.description)}
last_reviewed: "${date}"
pagefind: false
tableOfContents: { maxHeadingLevel: 2 }
---

<!-- Generated by site/scripts/gen-notices.mjs. Do not edit by hand. -->

${w.intro}

## ${w.packages}

${packages.map(noticeBlock).join('\n')}
## ${w.within}

${within}
## ${w.pagefind}

${w.about(PAGEFIND)}

| ${w.head.join(' | ')} |
|---|---|---|
${PAGEFIND.parts.map(([name, version, licence, url]) => `| [${name}](${url}) | \`${version}\` | ${licence} |`).join('\n')}
`;

emit('gen-notices', Object.fromEntries(Object.entries(WORDS).map(([lang, w]) => [`site/src/content/docs/${lang}/project/notices.md`, page(w)])), process.argv.slice(2));
