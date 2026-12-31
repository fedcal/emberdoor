/**
 * The one way to a connection. Every outward command calls authorise() first and uses the destination it returns.
 *
 *  1. The capability is on in a configuration layer, for one named destination. Off is the default, and nothing in
 *     the environment is read to decide it.
 *  2. The destination and what is sent are printed, at every send.
 *  3. A person says yes at a terminal: once per project and destination, or at every use for the capabilities that
 *     act on another system. Those also follow the connector rules of the kernel: its table names them, and where the
 *     project's scale asks for two people, `approvals.json` must name an approver.
 *
 * The yes is recorded in the person's own folder, never in the project: a project that arrives with its settings
 * file must not arrive with an answer. A new destination is a new question.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CouldNotMeasure } from '../scope.mjs';
import { askPerson } from '../ask.mjs';
import { readLayers } from '../layers.mjs';
import { clean } from '../query.mjs';
import { redact } from '../redact.mjs';
import { classifyTool, compileToolClasses, findApproval, loadOutwardTools, readApprovals } from '../outward-tools.mjs';
import { stateFiles, stateName } from '../state-folders.mjs';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');
export const { capabilities: CAPABILITIES } = JSON.parse(fs.readFileSync(path.join(DATA, 'outward.json'), 'utf8'));
/** Scales at which one person is enough; any other word needs two (profiles/scales.json of the kernel, held by a test). */
export const ONE_PERSON = Object.freeze([undefined, null, 'solo', 'sme']);

/** Nothing was sent, and why. Exit code 2. */
export class NotSent extends CouldNotMeasure {}

/** `to` as one destination: scheme, host, port, and a path only for a database. Never a user name or a password. */
export function destination(to, schemes) {
  let url;
  try { url = new URL(to); } catch { throw new NotSent('"to" must be one address, for example "https://docs.example.org"'); }
  if (!schemes.includes(url.protocol)) throw new NotSent(`"to" must start with ${schemes.map((s) => `${s}//`).join(' or ')}`);
  if (url.username || url.password || url.search || url.hash) throw new NotSent('"to" must hold no user name, password, query or fragment');
  if (!url.hostname) throw new NotSent('"to" names no host');
  return url;
}

/** Where the person's answers are kept, by project. The gates of the kernel guard this folder against agents. */
function recordFile(root, seam) {
  const home = seam.home ?? os.homedir();
  const base = process.platform === 'win32' ? path.join(home, 'AppData', 'Local') : path.join(home, '.local', 'state');
  const id = crypto.createHash('sha256').update(fs.realpathSync(root)).digest('hex');
  return path.join(base, 'emberdoor', 'layer-records', 'graph', `${id}.json`);
}
const readAnswers = (file) => { try { const v = JSON.parse(fs.readFileSync(file, 'utf8')); return Array.isArray(v) ? v : []; } catch { return []; } };

function remember(file, answer) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const next = `${file}.${process.pid}`;
  fs.writeFileSync(next, `${JSON.stringify([...readAnswers(file), answer], null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(next, file);
}

/** The connector rules for a tool: refused where two people are needed and nobody approved. */
function connectorRules(root, tool) {
  const table = loadOutwardTools(path.join(DATA, 'outward-tools.json'));
  const configs = stateFiles(root, 'config.json').map((f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } });
  const found = classifyTool(tool, table.table ?? null, compileToolClasses(configs[0]?.connectors?.toolClasses));
  if (configs.every((c) => ONE_PERSON.includes(c.scale))) return found.class;
  const today = new Date().toISOString().slice(0, 10);
  const states = stateFiles(root, 'approvals.json').map((f) => findApproval(readApprovals(f), tool, today).state);
  const bad = states.find((s) => s !== 'active');
  if (bad) throw new NotSent(`the scale of this project asks for two people: ${stateName(root)}/approvals.json has no active approval for ${tool} (${bad})`);
  return found.class;
}

/** The setting of a capability, or NotSent with how to turn it on. */
export function setting(root, id, seam) {
  const about = CAPABILITIES[id];
  const { value, layer, locked } = readLayers(root, seam).value(`graph.outward.${id}`);
  if (value?.on !== true) {
    if (locked) throw new NotSent(`${id} is locked off by the team settings of this project`);
    throw new NotSent(`${id} is off. It sends ${about.sends}. To turn it on, a person writes "graph": { "outward": { "${id}": { "on": true, "to": "${about.to}" } } } with their own address in ${stateName(root)}/config.local.json, in the team settings or in their global settings`);
  }
  if (typeof value.to !== 'string') throw new NotSent(`graph.outward.${id} names no destination: add "to"`);
  return { ...value, layer };
}

/**
 * Prints the destination and what is sent, and asks when it must. Returns nothing: it throws NotSent when the
 * answer is no. `sends` is what this call sends, in words; `details` are lines about it.
 */
export async function authorise({ root, id, to, sends, details = [], out, seam }) {
  const { ask, tool } = CAPABILITIES[id];
  const kind = tool ? connectorRules(root, tool) : null;
  out(clean(`destination: ${to}`));
  out(clean(`sends: ${redact(sends).text}${kind ? ` [connector rules: ${kind}]` : ''}`));
  details.forEach((d) => out(clean(`  ${d}`)));
  const file = recordFile(root, seam);
  if (ask === 'once' && readAnswers(file).some((a) => a?.capability === id && a.to === to)) return;
  const { yes, why } = await (seam.ask ?? askPerson)(`Send this to ${clean(to)}?`);
  if (!yes) throw new NotSent(`nothing was sent: ${why ?? 'the answer was no'}`);
  if (ask === 'once') remember(file, { capability: id, to, at: new Date().toISOString() });
}
