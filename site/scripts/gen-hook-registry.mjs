#!/usr/bin/env node
/**
 * Generates the hook registry table of concepts/gates.md (EN and IT) from the declarations every
 * plugin ships in `data/hook-registry.json`, joined with its `hooks/hooks.json` by
 * plugins/emberdoor-core/lib/hook-registry.mjs (ROADMAP M95). One row per registration. Every cell
 * is an id, a key or a closed word, so only the headers are translated.
 *
 *   node site/scripts/gen-hook-registry.mjs           rewrite the block
 *   node site/scripts/gen-hook-registry.mjs --check   exit 1 if the committed block is out of date
 */
import path from 'node:path';
import { REPO, code, run, table } from './lib/b3.mjs';
import { loadHookRegistry, registryRows } from '../../plugins/emberdoor-core/lib/hook-registry.mjs';

const loaded = loadHookRegistry({ pluginsDir: path.join(REPO, 'plugins') });
const problems = [...loaded.unregistered, ...loaded.stale, ...loaded.invalid, ...loaded.unreadable];
if (problems.length) {
  console.error(`gen-hook-registry: the registry does not load clean:\n${problems.map((p) => `  ${JSON.stringify(p)}`).join('\n')}`);
  process.exit(1);
}
const rows = registryRows(loaded.registrations);

const T = {
  en: { h: ['Hook', 'Plugin', 'Class', 'Registered on', 'Switch key', 'Input deadline and cap', 'On a crash', 'On unreadable input'], none: 'none', all: 'every call' },
  it: { h: ['Hook', 'Plugin', 'Classe', 'Registrato su', 'Chiave che lo spegne', 'Scadenza e limite dell\'input', 'In caso di crash', 'Con input illeggibile'], none: 'nessuna', all: 'ogni chiamata' },
};

run({
  'concepts/gates.md': (lang) => {
    const t = T[lang];
    return {
      'hook-registry': table(t.h, rows.map((r) => [
        code(r.id), code(r.plugin), code(r.class),
        `${code(r.event)}, ${r.matcher ? code(r.matcher) : t.all}`,
        r.keys.length ? r.keys.map(code).join(', ') : t.none,
        r.stdin ? `${r.stdin.idleMs} ms, ${r.stdin.maxBytes / (1024 * 1024)} MiB` : t.none,
        code(r.crash), code(r.unreadableInput),
      ])),
    };
  },
});
