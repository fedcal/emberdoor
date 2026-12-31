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
/** What Pagefind compiled into its files, taken from the published sources by fetch-pagefind-notices.mjs. */
const PAGEFIND = 'site/src/data/pagefind-notices.json';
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
    about: (p) => `The search of this site is made by Pagefind ${p.pagefind}. The software below is compiled into its files, and
its npm packages have no notice for it. These notices come from the published source of each one, at the
version that Pagefind uses, read on ${day(p.read, 'en')}. The file of hifijson is one that its project
added after that version. The list of the parts was made by hand, so it may miss something: if you find a
work that is not here, [tell us](https://github.com/fedcal/emberdoor/issues).`,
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
    about: (p) => `La ricerca di questo sito è fatta con Pagefind ${p.pagefind}. Il software qui sotto è compilato dentro i suoi
file, e i suoi pacchetti npm non hanno avvisi che lo riguardino. Questi avvisi vengono dai sorgenti
pubblicati di ognuno, nella versione che Pagefind usa, letti il ${day(p.read, 'it')}. Il file di hifijson è stato
aggiunto dal suo progetto dopo quella versione. L'elenco delle parti è stato fatto a mano, quindi può mancare
qualcosa: se trovi un'opera che qui non c'è, [scrivici](https://github.com/fedcal/emberdoor/issues).`,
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
const inside = JSON.parse(readRepo(PAGEFIND));
const pagefind = packages.find((p) => p.name === 'pagefind');
if (pagefind && pagefind.version !== inside.pagefind) stop(`Pagefind is ${pagefind.version}, and the notices of what it contains are for ${inside.pagefind}: run node site/scripts/fetch-pagefind-notices.mjs`);
const date = reviewDate([LIST, PAGEFIND, 'site/package-lock.json', 'site/scripts/gen-notices.mjs']);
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

${w.about(inside)}

${inside.parts.map(noticeBlock).join('\n')}`;

emit('gen-notices', Object.fromEntries(Object.entries(WORDS).map(([lang, w]) => [`site/src/content/docs/${lang}/project/notices.md`, page(w)])), process.argv.slice(2));
