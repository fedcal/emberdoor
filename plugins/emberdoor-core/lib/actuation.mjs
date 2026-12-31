/**
 * A command that can move, heat or switch something is always asked (ROADMAP M132, REQ-CONS-IND-012).
 *
 *   actuationIn(text, { declared, own })   the first family a command line matches: { id, what, program } or null
 *   actuationQuestion({ policy, texts })   { decision: 'ask' | 'deny', family, why } or null
 *
 * WHEN IT FIRES. In every project with a state folder, unless every folder that governs the place says
 * "product.physical-actuation": false and names the person who decided it, the day and the reason. Not knowing is not a no. The rule has its
 * own setting, industry.actuation ("ask" or "deny"), so `enforcement` does not lower it, and it has no override:
 * a person answers each time. The patterns are data of the kernel (data/actuation-patterns.json).
 *
 * WHAT IT CANNOT SEE. A program with another name, one started from a script or named by a variable, and
 * whether a simulator or a machine is at the other end. The question says so.
 */
import fs from 'node:fs';
import path from 'node:path';

import { baseName, commandsOf } from './command-words.mjs';
import { config } from './emberdoor.mjs';
import { decidedNo, factValue, readFacts } from './industry.mjs';
import { openDecisions } from './industry-packs.mjs';
import { simulationState } from './simulation-state.mjs';
import { shown } from './write-rules.mjs';

const FILE = new URL('../data/actuation-patterns.json', import.meta.url);
let loaded;
export const actuationPatterns = () => (loaded ??= JSON.parse(fs.readFileSync(FILE, 'utf8')));

/** Programs whose words are text about a command, not a command. */
const ONLY_NAMES = new Set(['grep', 'egrep', 'fgrep', 'rg', 'ag', 'ack', 'git', 'gh', 'glab', 'man', 'tldr', 'which', 'whereis', 'type', 'whatis', 'apropos', 'cat', 'less', 'more', 'head', 'tail', 'ls', 'find', 'fd', 'sed', 'awk', 'wc', 'pip', 'pip3', 'pipx', 'uv', 'brew', 'apt', 'apt-get', 'dnf', 'pacman', 'snap', 'npm-search', 'emberdoor', 'code', 'vim', 'nano']);
const PRINTS = new Set(['echo', 'printf']);
/** With one of these the program prints and does nothing. `-h` only as the last word: elsewhere it names a host. */
const onlyPrints = (id, rest) => rest.some((w) => ['--help', '--version', '--dry-run'].includes(w)) || rest[0] === 'help' || rest.at(-1) === '-h'
  || (id === 'ros2' && rest.some((w) => w === '--show-args' || w === '-s'));
const matches = (need, word) => (need === '*' ? true : need.endsWith('*') ? word.startsWith(need.slice(0, -1)) : word === need);

function inWords(words, families) {
  for (let i = 0; i < words.length; i += 1) {
    if (words[i].quoted && /\s/.test(words[i].text)) continue;
    const name = baseName(words[i].text);
    const rest = words.slice(i + 1).map((w) => w.text);
    const hit = families.find((f) => f.programs.includes(name) && (!f.needs || rest.some((w) => f.needs.some((n) => matches(n, w)))));
    if (hit && !onlyPrints(hit.id, rest)) return { id: hit.id, what: hit.what, program: name };
  }
  return null;
}

function ownIn(words, own) {
  const text = ` ${words.map((w) => w.text).join(' ')} `;
  const hit = own.find((phrase) => text.includes(` ${phrase.trim()} `) || words.some((w) => baseName(w.text) === phrase.trim().toLowerCase()));
  return hit ? { id: 'own-command', what: 'is on the list of this project (industry.actuationCommands)', program: hit.trim() } : null;
}

export function actuationIn(text, { declared = false, own = [] } = {}) {
  const { families, devices } = actuationPatterns();
  const active = families.filter((f) => declared || !f.declared);
  const device = new RegExp(devices.pattern);
  const toDevice = (file) => (device.test(file) ? { id: devices.id, what: devices.what, program: file } : null);
  for (const { words, writes } of commandsOf(text)) {
    const written = writes.map(toDevice).find(Boolean);
    if (written) return written;
    const first = baseName(words[0]?.text ?? '');
    if (ONLY_NAMES.has(first) || PRINTS.has(first)) continue;
    const teed = first === 'tee' || first === 'dd' || first === 'cp' ? words.slice(1).map((w) => toDevice(w.text.replace(/^of=/, ''))).find(Boolean) : null;
    const hit = teed ?? ownIn(words, own) ?? inWords(words, active);
    if (hit) return hit;
  }
  return null;
}

const DECLARING = ['product.physical-actuation', 'product.embedded-firmware', 'sector.robotics', 'product.aerial', 'product.autonomous-mobile'];

/** What this project already recorded about the machine. A pack that cannot be read is said, never passed over. */
function context(root, cfg) {
  const lines = [simulationState(root, cfg).line];
  try {
    const { open, missing } = openDecisions({ root, cfg, blocks: 'hardware' });
    lines.push(...missing.map((id) => `The pack "${id}" is chosen and not installed, so its questions are not listed here.`));
    lines.push(...open.map((d) => (d.refused ? `The recorded answer to ${d.pack} ${d.id} is "${d.record.answer}": ${d.question}` : `Nobody has recorded an answer to ${d.pack} ${d.id}: ${d.question}`)));
  } catch { lines.push('The questions of the industry packs could not be read.'); }
  return lines.filter(Boolean);
}

export function actuationQuestion({ policy, texts }) {
  const profiles = policy.chain.map((dir) => readFacts(dir));
  if (profiles.every((p) => decidedNo(p, 'product.physical-actuation'))) return null;
  const configs = policy.chain.map((dir) => config(dir));
  const own = configs.flatMap((c) => c.industry?.actuationCommands ?? []);
  const declared = profiles.some((p) => DECLARING.some((f) => factValue(p, f) === true));
  let family = null;
  for (const t of texts) { family = actuationIn(t, { declared, own }); if (family) break; }
  if (!family) return null;
  const known = profiles.some((p) => factValue(p, 'product.physical-actuation') === true);
  const why = [
    `\`${shown(family.program)}\` ${family.what}. It can move, heat, switch or restart something in the physical world.`,
    ...context(policy.root, policy.cfg),
    'Emberdoor sees the command, not the machine: it cannot tell a simulator from hardware, or whether somebody is near it. Say yes only if you are ready to stop it.',
    known ? null : `If nothing here can move, a person writes "product.physical-actuation": false with their name, the day and the reason in ${path.basename(path.dirname(path.dirname(profiles[0].file)))}/compliance/profile.json ("provenance": decidedBy, decidedOn, reason), and this question ends.`,
  ].filter(Boolean).join('\n');
  return { decision: policy.cfg.industry?.actuation === 'deny' ? 'deny' : 'ask', family: family.id, why };
}
