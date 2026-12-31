/**
 * Finds, in a shell command, what the delivery cycle does that others see (REQ-DELIV-014), for hooks/guard-bash.mjs.
 * Node standard library only; every step is linear in the length of the command.
 *
 *   deploysOf(roots)            [{ words, environments }]   the deploy commands that the delivery files of these folders name
 *   outwardCalls(texts, deploys) [{ kind: 'setup' | 'deploy', environments }]   what the command would do, once each
 *   outwardReason(calls)        what the person is asked
 *
 * `texts` is every command of the call, those of `bash -c` and of substitutions included (lib/run-options.mjs).
 * It finds the command as the delivery file writes it, and its script under another shell or on its own. It does not
 * find the same work under another name: `npm run ship`, a script that starts the script, a name put together at run
 * time. So it is a question to a person who may have forgotten, and what holds production is the approval that the
 * platform asks for. A delivery file that cannot be read names no command, and nothing is asked about a deployment.
 */
import fs from 'node:fs';
import path from 'node:path';

import { step } from './judge-budget.mjs';
import { STATE_DIRS } from './names.mjs';
import { EMBERDOOR } from './only-reads.mjs';
import { clean, cut } from './printable.mjs';

const MAX_FILE = 1_000_000;
const SHOWN = 200;
const SHELLS = /^(?:ba|z|k|da|fi)?sh$|^(?:pwsh|powershell)$/i;
/** What may stand before the program without being it: another program that starts it, a setting, an option, a number. */
const BEFORE = /^(?:sudo|doas|env|exec|command|time|nohup|timeout|nice|npx|call|source|\.|&)$|^[A-Za-z_]\w*=|^[-+]|^\d+[smhd]?$/;

const nameOf = (word) => word.split(/[\\/]/).at(-1).replace(/\.(?:exe|cmd|bat)$/i, '');
const isPath = (word) => /[\\/]/.test(word) || /\.[a-z]\w{0,4}$/i.test(word);
const same = (a, b) => a === b || (isPath(b) && nameOf(a) === nameOf(b));
const wordsOf = (text) => text.replace(/['"`]/g, '').split(/[\s()<>{}]+/).filter(Boolean);
const commandsOf = (text) => text.split(/\|\||&&|\$\(|[;|&\n`]/).map(wordsOf).filter((w) => w.length);

function readFile(file) {
  try {
    if (fs.statSync(file).size > MAX_FILE) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch { return null; }
}

/** The words of a deploy command that name it: without the shell in front, and with the text of a `-c` as words. */
function named(command) {
  const words = command.flatMap(wordsOf);
  const start = SHELLS.test(nameOf(words[0] ?? '')) ? words.findIndex((w, i) => i > 0 && !w.startsWith('-')) : 0;
  return start < 0 ? words : words.slice(start);
}

export function deploysOf(roots) {
  const files = [...new Set(roots.filter(Boolean))].flatMap((root) => STATE_DIRS.map((dir) => path.join(root, dir, 'delivery.json')));
  const all = files.flatMap((file) => {
    const environments = readFile(file)?.environments;
    return (Array.isArray(environments) ? environments : []).map((e) => ({ id: String(e?.id ?? '?'), deploy: e?.commands?.deploy }));
  }).filter((e) => Array.isArray(e.deploy) && e.deploy.length && e.deploy.every((w) => typeof w === 'string'));
  const byCommand = all.reduce((map, e) => {
    const key = JSON.stringify(named(e.deploy));
    return map.set(key, [...(map.get(key) ?? []), e.id]);
  }, new Map());
  return [...byCommand].map(([key, ids]) => ({ words: JSON.parse(key), environments: [...new Set(ids)] })).filter((d) => d.words.length);
}

/** Whether one command is that deploy command: its program is started here, and its other words are there too, in any order. */
function isDeploy(command, [program, ...rest]) {
  const at = command.findIndex((w) => same(w, program));
  if (at < 0 || !command.slice(0, at).every((w) => BEFORE.test(w) || SHELLS.test(nameOf(w)))) return false;
  const after = command.slice(at + 1);
  return rest.every((r) => after.some((w) => same(w, r)));
}

function isSetup(words) {
  const at = words.findIndex((w, i) => EMBERDOOR.test(w) && words[i + 1] === 'delivery');
  return at >= 0 && words.slice(at).includes('setup') && words.slice(at).some((w) => /^--apply(?:=|$)/.test(w));
}

export function outwardCalls(texts, deploys) {
  let setup = false;
  const found = new Set();
  for (const text of texts) {
    // A backslash is an escape in one reading and a Windows path in the other.
    for (const reading of text.includes('\\') ? [text.replace(/\\\r?\n/g, ' ').replace(/\\/g, ''), text.replace(/\\/g, '/')] : [text]) {
      step(reading.length * (1 + deploys.length));
      for (const words of commandsOf(reading)) {
        setup ||= isSetup(words);
        for (const d of deploys) if (!found.has(d) && isDeploy(words, d.words)) found.add(d);
      }
    }
  }
  return [...(setup ? [{ kind: 'setup', environments: [] }] : []), ...[...found].map((d) => ({ kind: 'deploy', environments: d.environments }))];
}

const SAYS = {
  setup: () => '`emberdoor delivery setup --apply` changes the settings of the platforms that this project uses.',
  deploy: ({ environments }) => `this is the project's deploy command for ${cut(clean(environments.join(', ')), SHOWN)}. In the delivery cycle the pipeline runs it, after the approval that the environment asks for.`,
};
export const outwardReason = (calls) => [...calls.map((c) => SAYS[c.kind](c)), 'Others see what it does. Confirm it only if you meant it.'].join('\n');
