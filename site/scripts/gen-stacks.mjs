#!/usr/bin/env node
/**
 * Fills the stack table of start/limits.md (EN and IT) from every plugins/<plugin>/packs/*.json of kind
 * stack and from the kernel's list of known stacks. `--check` exits 1 when a committed page differs.
 */
import fs from 'node:fs';
import path from 'node:path';

import { DOCS, LOCALES, PLUGINS_DIR, emit, finish } from './lib/catalog.mjs';
import { fillStacks, stacksRegion } from './lib/stacks-table.mjs';
import { knownStacks } from '../../plugins/emberdoor-core/lib/stack-packs/detect.mjs';
import { loadPacks } from '../../plugins/emberdoor-core/lib/packs.mjs';
import { packSources } from '../../plugins/emberdoor-core/lib/plugins.mjs';

const loaded = loadPacks({ sources: packSources({ pluginsDir: PLUGINS_DIR }) });
const broken = loaded.problems.filter((p) => p.level === 'error');
if (broken.length) throw new Error(`gen-stacks: ${broken.map((p) => `${p.file}: ${p.message}`).join('; ')}`);
const packs = loaded.packs.filter((p) => p.kind === 'stack').map((p) => ({ plugin: p.plugin, id: p.id, name: p.header.name }));

for (const lang of LOCALES) {
  const page = path.join(DOCS, lang, 'start', 'limits.md');
  emit(page, fillStacks(fs.readFileSync(page, 'utf8'), stacksRegion(lang, knownStacks(), packs)));
}
finish('gen-stacks');
