/**
 * The listed commands that can move, heat or switch something are asked every time (ROADMAP M132, REQ-CONS-IND-012).
 *
 *   actuationQuestion({ policy, texts })   { decision: 'ask' | 'deny', family, why } or null
 *   commandReaches(root, command)          every match in a command that the project's own configuration starts
 *
 * WHEN IT FIRES. In every project with a state folder, unless every folder that governs the place says
 * "product.physical-actuation": false and names the person who decided it, the day and the reason. Not knowing is not a no. The rule has its
 * own setting, industry.actuation ("ask" or "deny"), so `enforcement` does not lower it, and it has no override:
 * a person answers each time. What matches is in lib/actuation-words.mjs. `emberdoor robotics simulate` and its like are
 * asked by the command of the project that they start.
 *
 * WHAT IT CANNOT SEE. A program that is not on the list, one started from a script, and whether a simulator or a machine is at the other end. The question says so.
 */
import path from 'node:path';

import { actuationsIn, settingsStartedBy } from './actuation-words.mjs';
import { config } from './emberdoor.mjs';
import { decidedNo, factValue, readFacts } from './industry.mjs';
import { openDecisions } from './industry-packs.mjs';
import { simulationState } from './simulation-state.mjs';
import { shown } from './write-rules.mjs';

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

const ownOf = (configs) => configs.flatMap((c) => c.industry?.actuationCommands ?? []);
const valueAt = (cfg, setting) => setting.split('.').reduce((v, k) => v?.[k], cfg);
/** An `emberdoor` command that starts a command written in the configuration is asked by what it starts. */
function startedIn(text, configs, own) {
  for (const { command, setting } of settingsStartedBy(text)) for (const value of configs.map((c) => valueAt(c, setting))) {
    const hit = typeof value === 'string' ? actuationsIn(value, { declared: true, own })[0] : null;
    if (hit) return { ...hit, startedBy: `\`emberdoor ${command}\` starts the command of ${setting}: \`${shown(value)}\`.` };
  }
  return null;
}
export const commandReaches = (root, command) => actuationsIn(command, { declared: true, own: ownOf([config(root)]) });

export function actuationQuestion({ policy, texts }) {
  const profiles = policy.chain.map((dir) => readFacts(dir));
  if (profiles.every((p) => decidedNo(p, 'product.physical-actuation'))) return null;
  const configs = policy.chain.map((dir) => config(dir));
  const own = ownOf(configs);
  const declared = profiles.some((p) => DECLARING.some((f) => factValue(p, f) === true));
  let family = null;
  for (const t of texts) { family = actuationsIn(t, { declared, own })[0] ?? startedIn(t, configs, own); if (family) break; }
  if (!family) return null;
  const known = profiles.some((p) => factValue(p, 'product.physical-actuation') === true);
  const why = [
    family.startedBy,
    `\`${shown(family.program)}\` ${family.what}. It can move, heat, switch or restart something in the physical world.`,
    ...context(policy.root, policy.cfg),
    'Emberdoor sees the command, not the machine: it cannot tell a simulator from hardware, or whether somebody is near it. Say yes only if you are ready to stop it.',
    known ? null : `If nothing here can move, a person writes "product.physical-actuation": false with their name, the day and the reason in ${path.basename(path.dirname(path.dirname(profiles[0].file)))}/compliance/profile.json ("provenance": decidedBy, decidedOn, reason), and this question ends.`,
  ].filter(Boolean).join('\n');
  return { decision: policy.cfg.industry?.actuation === 'deny' ? 'deny' : 'ask', family: family.id, why };
}
