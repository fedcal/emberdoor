#!/usr/bin/env node
// Renders CHANGELOG.md into project/changelog for both locales.
//   node site/scripts/gen-changelog.mjs           write the pages
//   node site/scripts/gen-changelog.mjs --check   exit 1 if the committed pages differ
// The Italian page is not translated: it carries a banner and the English text, marked lang="en".
import { emit, readRepo, yamlString } from './lib/gen-util.mjs';

const source = readRepo('CHANGELOG.md');
const firstSection = source.indexOf('\n## ');
if (firstSection < 0) {
  console.error('gen-changelog: CHANGELOG.md has no "## " section');
  process.exit(2);
}
const body = source.slice(firstSection + 1).trimEnd() + '\n';

// last_reviewed is the date of the newest release heading, so the output is deterministic.
const newest = /^## \[\d+\.\d+\.\d+[^\]]*\] — (\d{4}-\d{2}-\d{2})$/m.exec(body);
if (!newest) {
  console.error('gen-changelog: no "## [X.Y.Z] — YYYY-MM-DD" heading found in CHANGELOG.md');
  process.exit(2);
}
const lastReviewed = newest[1];
const note =
  '<!-- Generated from CHANGELOG.md by site/scripts/gen-changelog.mjs. Do not edit; edit CHANGELOG.md. -->';

const en = `---
title: Changelog
description: Release history for the Emberdoor marketplace and its plugins, rendered from CHANGELOG.md at build time.
sidebar:
  order: 3
last_reviewed: ${yamlString(lastReviewed)}
---

${note}

This page is generated from
[\`CHANGELOG.md\`](https://github.com/fedcal/emberdoor/blob/main/CHANGELOG.md) on every build, so it
cannot lag the file. All plugins and the marketplace move in lockstep: one release number, one tag
\`vX.Y.Z\`. Contracts are versioned separately, by filename.

${body}`;

const it = `---
title: Changelog
description: Storico dei rilasci del marketplace Emberdoor e dei suoi plugin, generato da CHANGELOG.md a ogni build.
sidebar:
  order: 3
last_reviewed: ${yamlString(lastReviewed)}
---

${note}

:::note[Questa pagina è in inglese]
Il changelog non viene tradotto: il testo qui sotto è la copia generata di
[\`CHANGELOG.md\`](https://github.com/fedcal/emberdoor/blob/main/CHANGELOG.md) e coincide con la
[pagina inglese](/en/project/changelog/). Tutti i plugin e il marketplace avanzano in
lockstep: un solo numero di rilascio, un solo tag \`vX.Y.Z\`.
:::

<div lang="en">

${body}
</div>
`;

emit(
  'gen-changelog',
  {
    'site/src/content/docs/en/project/changelog.md': en,
    'site/src/content/docs/it/project/changelog.md': it,
  },
  process.argv.slice(2),
);
