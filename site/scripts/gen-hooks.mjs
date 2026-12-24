#!/usr/bin/env node
/**
 * Generates the registration table, the Bash rule list and the secret detector list of
 * reference/hooks.md (EN and IT) from plugins/foundry-core/hooks/hooks.json,
 * hooks/guard-bash.mjs (the RULES array, read as text because it is not exported) and
 * lib/secrets.mjs (imported).
 *
 *   node site/scripts/gen-hooks.mjs           rewrite the blocks
 *   node site/scripts/gen-hooks.mjs --check   exit 1 if a committed block is out of date
 */
import fs from 'node:fs';
import path from 'node:path';
import { CORE, REPO, run, table } from './lib/b3.mjs';
import { SECRETS, DOCUMENTED_EXAMPLES } from '../../plugins/foundry-core/lib/secrets.mjs';

const hooksJson = JSON.parse(fs.readFileSync(path.join(CORE, 'hooks', 'hooks.json'), 'utf8'));

const rows = [];
for (const [event, groups] of Object.entries(hooksJson.hooks)) {
  for (const g of groups) {
    for (const h of g.hooks) {
      const script = path.basename(h.args[0]);
      rows.push({ event, matcher: g.matcher ?? '', script, timeout: h.timeout, onFailure: h.onFailure ?? '', status: h.statusMessage ?? '' });
    }
  }
}
const scripts = [...new Set(rows.map((r) => r.script))];
const events = [...new Set(rows.map((r) => r.event))];
const blocking = [...new Set(rows.filter((r) => r.onFailure === 'block').map((r) => r.script))];

const T = {
  en: {
    h: ['Event', 'Matcher', 'Script', 'Timeout', '`onFailure`'],
    none: 'all', sec: 's', summary: `\`foundry-core\` registers ${scripts.length} hook scripts on ${events.length} events in \`plugins/foundry-core/hooks/hooks.json\`, in ${rows.length} entries (\`guard-bash.mjs\` is registered four times: \`Bash\` and \`PowerShell\`, each on \`PreToolUse\` and \`PreSkillShellCommand\`; on \`PreToolUse\` the first also covers the \`Monitor\` tool). Every entry that sets \`onFailure: "block"\` is a gate: ${blocking.map((b) => `\`${b}\``).join(', ')}.`,
    r: ['Rule id', 'Reason shown to the model', 'Gate page'], s: ['Detector id', 'Detects', 'Pattern'],
    ex: (l) => `Values allowed by exact match at any path (\`DOCUMENTED_EXAMPLES\`): ${l}.`, page: 'gate page',
  },
  it: {
    h: ['Evento', 'Matcher', 'Script', 'Timeout', '`onFailure`'],
    none: 'tutti', sec: 's', summary: `\`foundry-core\` registra ${scripts.length} script di hook su ${events.length} eventi in \`plugins/foundry-core/hooks/hooks.json\`, in ${rows.length} voci (\`guard-bash.mjs\` è registrato quattro volte: \`Bash\` e \`PowerShell\`, ciascuno su \`PreToolUse\` e \`PreSkillShellCommand\`; su \`PreToolUse\` il primo copre anche lo strumento \`Monitor\`). Ogni voce che imposta \`onFailure: "block"\` è un gate: ${blocking.map((b) => `\`${b}\``).join(', ')}.`,
    r: ['Id regola', 'Motivo mostrato al modello', 'Pagina del gate'], s: ['Id rilevatore', 'Rileva', 'Pattern'],
    ex: (l) => `Valori ammessi per corrispondenza esatta in qualunque percorso (\`DOCUMENTED_EXAMPLES\`): ${l}.`, page: 'pagina del gate',
  },
};

function ruleList() {
  const src = fs.readFileSync(path.join(CORE, 'hooks', 'guard-bash.mjs'), 'utf8');
  const block = /\nconst RULES = \[([\s\S]*?)\n\];/.exec(src);
  if (!block) throw new Error('gen-hooks: RULES not found in guard-bash.mjs');
  const out = [...block[1].matchAll(/id: '([\w-]+)'[\s\S]*?why: '((?:[^'\\]|\\.)*)'/g)].map((m) => ({ id: m[1], why: m[2].replace(/\\'/g, "'") }));
  const ids = [...block[1].matchAll(/id: '([\w-]+)'/g)].map((m) => m[1]);
  if (out.length !== ids.length || !out.length) throw new Error('gen-hooks: could not read every rule reason from guard-bash.mjs');
  return out;
}

const regexText = (re) => `\`${re.source.replace(/\|/g, '\\|')}\``;

run({
  'reference/hooks.md': (lang) => {
    const t = T[lang];
    const base = `/foundry/${lang}/reference/gates`;
    return {
      summary: t.summary,
      events: table(t.h, rows.map((r) => [`\`${r.event}\``, r.matcher ? `\`${r.matcher.replace(/\|/g, '\\|')}\`` : t.none, `\`${r.script}\``, `${r.timeout} ${t.sec}`, r.onFailure ? `\`${r.onFailure}\`` : '—'])),
      rules: table(t.r, ruleList().map((r) => [`\`${r.id}\``, r.why, `[${t.page}](${base}/${r.id}/)`])),
      secrets: `${table(t.s, SECRETS.map((s) => [`\`${s.id}\``, s.label, regexText(s.re)]))}\n\n${t.ex(DOCUMENTED_EXAMPLES.map((e) => `\`${e}\``).join(', '))}`,
    };
  },
});
void REPO;
