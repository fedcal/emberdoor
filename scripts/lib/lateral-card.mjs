/**
 * The "Scan wide, strike narrow" Card in agent files (ROADMAP §4.1, M13/M14, decision D3).
 *
 * The Card is not copied into agents any more: a static copy is text the agent receives even when
 * the protocol is off. `hooks/lateral-inject.mjs` injects it when `lateral.enabled` is true. What
 * this module keeps meaningful is the other half: the reference and Card stay within their line
 * limits, the pilot manifest names real agents, and NO agent file carries a block.
 *
 *   syncPilot(root, {check})  every pilot agent is clean (check) or cleaned (write)
 *   rollback(root)            remove a block from every plugins/<p>/agents/*.md
 */
import fs from 'node:fs';
import path from 'node:path';
import { pluginFolders } from '../../plugins/emberdoor-core/lib/plugins.mjs';
import {
  BEGIN, END, CARD_MAX_LINES, REFERENCE_MAX_LINES, extractCard,
} from '../../plugins/emberdoor-core/lib/lateral.mjs';

export { BEGIN, END, CARD_MAX_LINES, REFERENCE_MAX_LINES, extractCard };
/** A block as the M13 eval harness writes it into a throw-away copy of an agent (evals/lateral-strike). Never into a repository agent file. */
export const renderBlock = (card) => `${BEGIN}\n${card}\n${END}`;
export const REFERENCE = 'plugins/emberdoor-core/references/lateral-strike.md';
export const PILOT = 'plugins/emberdoor-core/data/lateral-pilot.json';

/** { text, state } — 'clean', 'stripped' (a block was removed) or an error string. */
export function stripBlock(agentText) {
  const text = agentText.replace(/\r\n/g, '\n');
  const begins = text.split(BEGIN).length - 1;
  const ends = text.split(END).length - 1;
  if (begins === 0 && ends === 0) return { text, state: 'clean' };
  if (begins !== 1 || ends !== 1) return { text, state: 'error: unbalanced or repeated sentinels' };
  const b = text.indexOf(BEGIN);
  const e = text.indexOf(END) + END.length;
  if (e < b + BEGIN.length) return { text, state: 'error: end sentinel before begin sentinel' };
  const out = `${text.slice(0, b).replace(/\n+$/, '')}\n\n${text.slice(e).replace(/^\n+/, '')}`.replace(/\n{3,}/g, '\n\n');
  return { text: out, state: 'stripped' };
}

const agentFiles = (root) => {
  const out = [];
  const plugins = path.join(root, 'plugins');
  if (!fs.existsSync(plugins)) return out;
  for (const p of pluginFolders(plugins)) {
    const dir = path.join(plugins, p, 'agents');
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.md')).sort()) out.push(path.posix.join('plugins', p, 'agents', f));
  }
  return out;
};

function referenceProblems(root) {
  const problems = [];
  const reference = fs.readFileSync(path.join(root, REFERENCE), 'utf8');
  const refLines = reference.replace(/\n$/, '').split('\n').length;
  if (refLines > REFERENCE_MAX_LINES) problems.push(`${REFERENCE}: ${refLines} lines, over ${REFERENCE_MAX_LINES}`);
  const cardLines = extractCard(reference).split('\n').length;
  if (cardLines > CARD_MAX_LINES) problems.push(`${REFERENCE}: Card has ${cardLines} lines, over ${CARD_MAX_LINES}`);
  return problems;
}

/** Check (or clean) the pilot agents under `root`. With check=true nothing is written. */
export function syncPilot(root, { check = false } = {}) {
  const problems = referenceProblems(root);
  const pilot = JSON.parse(fs.readFileSync(path.join(root, PILOT), 'utf8'));
  const results = [];
  for (const { name, file } of pilot.agents) {
    const full = path.join(root, file);
    if (!fs.existsSync(full)) { problems.push(`${file}: pilot agent ${name} does not exist`); continue; }
    const { text, state } = stripBlock(fs.readFileSync(full, 'utf8'));
    results.push({ file, state: state === 'clean' ? 'current' : state });
    if (state.startsWith('error')) { problems.push(`${file}: ${state}`); continue; }
    if (state === 'clean') continue;
    if (check) problems.push(`${file}: carries a static block, which sends protocol text even when lateral.enabled is false; run node scripts/sync-lateral-card.mjs`);
    else fs.writeFileSync(full, text);
  }
  return { results, problems };
}

/** The rollback: remove a block from every agent in the repository. Returns the files changed. */
export function rollback(root) {
  const changed = [];
  const problems = [];
  for (const file of agentFiles(root)) {
    const full = path.join(root, file);
    const { text, state } = stripBlock(fs.readFileSync(full, 'utf8'));
    if (state.startsWith('error')) { problems.push(`${file}: ${state}`); continue; }
    if (state === 'stripped') { fs.writeFileSync(full, text); changed.push(file); }
  }
  return { changed, problems };
}

export { agentFiles };
