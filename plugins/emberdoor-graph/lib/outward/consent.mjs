/**
 * The one way to a connection. Every outward command calls authorise() first and uses the destination it returns.
 *
 *  1. The capability is on in a configuration layer, for one named destination. Off is the default, and nothing in
 *     the environment is read to decide it.
 *  2. The destination and what is sent are printed, at every send.
 *  3. A person says yes at a terminal. At every use for the capabilities whose content differs each time (a model) or
 *     that act on another system; those also follow the connector rules of the kernel: its table names them, and where
 *     the project's scale asks for two people, `approvals.json` must name an approver. For the others a yes covers one
 *     project, one destination and one text of the setting, and it counts only while a person is at a terminal: an
 *     agent's shell never sends on a yes that was given before.
 *
 * The yes is recorded in the person's own folder, never in the project: a project that arrives with its settings
 * file must not arrive with an answer. `revoke` takes it back. The record is a plain file: a program that runs as the person can write it, which the page says.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CouldNotMeasure } from '../scope.mjs';
import { askPerson, atTerminal } from '../ask.mjs';
import { isIgnored } from '../git-keeps.mjs';
import { LOCAL_FILE, readLayers } from '../layers.mjs';
import { clean } from '../query.mjs';
import { redact } from '../redact.mjs';
import { classifyTool, compileToolClasses, findApproval, loadOutwardTools, readApprovals } from '../outward-tools.mjs';
import { keptCount } from '../sources.mjs';
import { stateBase, stateFiles, stateName } from '../state-folders.mjs';
import { personalState } from './personal.mjs';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');
export const { capabilities: CAPABILITIES } = JSON.parse(fs.readFileSync(path.join(DATA, 'outward.json'), 'utf8'));
/** Scales at which one person is enough; any other word needs two (profiles/scales.json of the kernel, held by a test). */
export const ONE_PERSON = Object.freeze([undefined, null, 'solo', 'sme']);

/** Nothing was sent, and why. Exit code 2. */
export class NotSent extends CouldNotMeasure {}

const CLEAR = ['http:', 'redis:'];
const HOST = /^(?:[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?|\[[0-9a-f:.]+\])$/i;
/** Is this host name or address this machine? */
export const isHere = (host) => /^(?:localhost|127(?:\.\d+){3}|\[?::1\]?)$/i.test(host);
/** Does this address travel in clear text? net.mjs then lets it reach this machine alone. */
export const isClear = (url) => CLEAR.includes(url.protocol);

/** `to` as one destination: scheme, host, port, and a path only for a database. Never a user name or a password. */
export function destination(to, schemes) {
  let url;
  try { url = new URL(to); } catch { throw new NotSent('"to" must be one address, for example "https://docs.example.org"'); }
  if (!schemes.includes(url.protocol)) throw new NotSent(`"to" must start with ${schemes.map((s) => `${s}//`).join(' or ')}`);
  if (url.username || url.password || url.search || url.hash) throw new NotSent('"to" must hold no user name, password, query or fragment');
  if (!HOST.test(url.hostname)) throw new NotSent('"to" must name one host');
  if (isClear(url) && !isHere(url.hostname)) throw new NotSent(`nothing was sent: ${url.protocol}// to ${url.host} would travel unencrypted, which is allowed to this machine only`);
  return url;
}

/** A credential named by the setting: its name is checked before the question, its value read after the yes. */
export function credential(conf, key) {
  const name = conf[key];
  if (name === undefined) return { name: null, read: () => null };
  if (typeof name !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new NotSent(`"${key}" must be the name of an environment variable, not the value`);
  return { name, read: (env) => { if (!env[name]) throw new NotSent(`nothing was sent: the variable ${name}, named in "${key}", is not set`); return env[name]; } };
}

/** Where the person's answers are kept, by project. The gates of the kernel guard this folder against agents. */
function recordFile(root, seam) {
  const id = crypto.createHash('sha256').update(fs.realpathSync(root)).digest('hex');
  return path.join(personalState(seam), 'layer-records', 'graph', `${id}.json`);
}
const readAnswers = (file) => { try { const v = JSON.parse(fs.readFileSync(file, 'utf8')); return Array.isArray(v) ? v : []; } catch { return []; } };

function writeAnswers(file, answers) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const next = `${file}.${process.pid}`;
  fs.writeFileSync(next, `${JSON.stringify(answers, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(next, file);
}

/** What a withdrawal does not touch, so that nobody takes it for a clean-up. */
function leftOver(root, seam, id) {
  const stays = [];
  try {
    const layers = readLayers(root, seam);
    const on = Object.keys(CAPABILITIES).filter((k) => (id === undefined || k === id) && layers.value(`graph.outward.${k}`).value?.on === true);
    if (on.length) stays.push(`the setting of ${on.join(', ')}, which is on`);
  } catch { stays.push('the settings, which could not be read'); }
  const documents = keptCount(root);
  if (documents) stays.push(`${documents} document(s) in ${stateName(root)}/sources/`);
  if (fs.existsSync(path.join(stateBase(root), 'scratch', 'graph-concepts.json'))) stays.push(`${stateName(root)}/scratch/graph-concepts.json`);
  return stays;
}

/** `revoke [name]`: the next use asks again. */
export function revoke(root, [id], options, { out, seam }) {
  if (id !== undefined && !Object.hasOwn(CAPABILITIES, id)) throw new NotSent(`revoke takes one of ${Object.keys(CAPABILITIES).join(', ')}, or nothing for all of them`);
  const file = recordFile(root, seam);
  // A file that holds no list is one damaged record: it counts for nothing, and goes too.
  let all = [];
  if (fs.existsSync(file)) try { const v = JSON.parse(fs.readFileSync(file, 'utf8')); all = Array.isArray(v) ? v : [null]; } catch { all = [null]; }
  const readable = (a) => ['capability', 'to', 'at'].every((k) => typeof a?.[k] === 'string');
  const gone = all.filter((a) => id === undefined || a?.capability === id);
  if (gone.length) writeAnswers(file, all.filter((a) => !gone.includes(a)));
  gone.filter(readable).forEach((a) => out(clean(`withdrawn: ${a.capability} to ${a.to}, given ${a.at}`)));
  const damaged = gone.filter((a) => !readable(a)).length;
  if (damaged) out(`withdrawn: ${damaged} damaged record(s)`);
  if (!gone.length) out('no yes is on record for this project');
  const stays = leftOver(root, seam, id);
  if (stays.length) out(`still here, until you remove it yourself: ${stays.join('; ')}`);
  out('what was sent before cannot be called back');
  return 0;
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
 * answer is no. `sends` is what this call sends, in words; `details` are lines about it. `query` is for a capability
 * that takes an address: true asks about this use alone, whatever was said before, and keeps no record of the yes.
 */
export async function authorise({ root, id, to, sends, details = [], query, out, seam }) {
  const { ask, tool } = CAPABILITIES[id];
  const kind = tool ? connectorRules(root, tool) : null;
  out(clean(`destination: ${to}`));
  out(clean(`sends: ${redact(sends).text}${kind ? ` [connector rules: ${kind}]` : ''}`));
  details.forEach((d) => out(clean(`  ${d}`)));
  const conf = setting(root, id, seam);
  const local = `${stateName(root)}/${LOCAL_FILE}`;
  if (conf.layer === 'local' && !isIgnored(root, local)) out(`warning: git does not ignore ${local}, which holds your own settings: add that line to .gitignore`);
  const once = ask === 'once' && query !== true;
  const answer = { capability: id, to, setting: crypto.createHash('sha256').update(JSON.stringify(conf)).digest('hex') };
  const file = recordFile(root, seam);
  if (once && readAnswers(file).some((a) => Object.entries(answer).every(([k, v]) => a?.[k] === v))) {
    if (seam.terminal ?? atTerminal()) return;
    throw new NotSent('nothing was sent: an earlier yes does not count without a person at a terminal, so run it yourself in one');
  }
  const { yes, why } = await (seam.ask ?? askPerson)(once ? `Send this to ${clean(to)}, this and every later use of ${id} in this project${query === false ? ', but for an address with a query' : ''}?` : `Send this to ${clean(to)}?`);
  if (!yes) throw new NotSent(`nothing was sent: ${why ?? 'the answer was no'}`);
  if (once) writeAnswers(file, [...readAnswers(file).filter((a) => a?.capability !== id || a.to !== to), { ...answer, at: new Date().toISOString() }]);
}
