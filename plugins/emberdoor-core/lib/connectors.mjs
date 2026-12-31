/**
 * The connector catalogue (ROADMAP M70, section 4.13): its rules, and which entries have an MCP
 * server configured on this machine.
 *
 * Detection reads the NAMES of the configured servers and nothing else: no command is run, no
 * server is started, and no `env` or header value is looked at. `configured` therefore means
 * "named in a configuration", not "answers". A connector added outside these files (on the
 * claude.ai account, or by a plugin) is not seen.
 */
import fs from 'node:fs';
import path from 'node:path';
import { classifyTool, operationWords } from './outward-tools.mjs';
import { isCalendarDate } from './emberdoor.mjs';
import { shown } from './write-rules.mjs';

export const REQUESTED_IDS = ['google-search-console', 'google-analytics', 'google-play-console', 'app-store-connect'];
export const PROPOSED_IDS = ['google-ads', 'google-merchant-center', 'stripe', 'bing-webmaster-tools', 'hubspot', 'zendesk', 'quickbooks'];
export const RESEARCHED_FIELDS = ['server', 'auth', 'readTools', 'outwardTools', 'irreversible', 'credentials', 'personalData', 'terms', 'licence', 'price'];
const SERVER_VALUES = ['official', 'community', 'none', 'unknown'];
const OUTSIDE = ['environment', 'file-outside-repository', 'client-store', 'environment-or-client-store', 'environment-or-file'];
const STORES = new Set(['google-play-console', 'app-store-connect']);
const NO_UNDO = new Set(['release', 'rollout', 'promote', 'submit', 'deploy']);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v) => typeof v === 'string' && v.trim() !== '';
const listOf = (field) => (Array.isArray(field?.value) ? field.value : []);
const isUrls = (v) => Array.isArray(v) && v.length > 0 && v.every((u) => typeof u === 'string' && u.startsWith('https://'));

function fieldProblems(at, field) {
  if (!isObj(field) || field.value === undefined || field.value === '') return [`${at}: has no "value"`];
  const out = [];
  if (!isCalendarDate(field.checkedOn)) out.push(`${at}: "checkedOn" must be a date`);
  if (field.value !== 'unknown') {
    if (!isUrls(field.source)) out.push(`${at}: a value needs "source", a list of https addresses`);
    return out;
  }
  if (!Array.isArray(field.searched) || !field.searched.length || !field.searched.every(text)) out.push(`${at}: unknown needs "searched"`);
  if (!text(field.question)) out.push(`${at}: unknown needs "question"`);
  return out;
}

function toolProblems(c, table) {
  const out = [];
  const outward = listOf(c.outwardTools);
  const irreversible = listOf(c.irreversible);
  if (outward.length && !text(c.serverNames?.[0])) out.push(`${c.id}: tools are listed with no server name`);
  for (const tool of irreversible) if (!outward.includes(tool)) out.push(`${c.id}: ${tool} is irreversible but not in outwardTools`);
  for (const tool of outward) {
    const found = classifyTool(`mcp__${c.serverNames?.[0]}__${tool}`, table);
    if (!found?.gated) out.push(`${c.id}: ${tool} would not be gated (add it to data/outward-tools.json)`);
    if (STORES.has(c.id) && operationWords(tool).some((w) => NO_UNDO.has(w)) && !irreversible.includes(tool)) {
      out.push(`${c.id}: ${tool} must be listed in irreversible`);
    }
  }
  return out;
}

function entryProblems(c, table) {
  const out = [];
  const status = REQUESTED_IDS.includes(c.id) ? 'requested' : 'proposed';
  if (c.status !== status) out.push(`${c.id}: status must be "${status}"`);
  if (!text(c.provider) || !text(c.name)) out.push(`${c.id}: "provider" and "name" are needed`);
  if (!Array.isArray(c.serverNames)) out.push(`${c.id}: "serverNames" must be a list`);
  if (!Array.isArray(c.consumers) || !c.consumers.length) out.push(`${c.id}: "consumers" must name the milestones`);
  if (!isCalendarDate(c.expires)) out.push(`${c.id}: "expires" must be a date`);
  for (const name of RESEARCHED_FIELDS) out.push(...fieldProblems(`${c.id}.${name}`, c[name]));
  if (c.server?.value !== undefined && !SERVER_VALUES.includes(c.server.value)) out.push(`${c.id}.server: value must be ${SERVER_VALUES.join(', ')}`);
  const credentials = c.credentials?.value;
  if (isObj(credentials) && !OUTSIDE.includes(credentials.location)) out.push(`${c.id}.credentials: location must be outside the repository (${OUTSIDE.join(', ')})`);
  const unsettled = ['server', 'auth', 'terms'].some((f) => c[f]?.value === 'unknown') || c.server?.value === 'none';
  if (typeof c.verified !== 'boolean' || (c.verified && unsettled)) out.push(`${c.id}: "verified" must be false when server, auth or terms is not established`);
  const note = c.privacyNote;
  if (c.personalData?.value !== 'none' && !(note?.reviewedBy === 'privacy-engineer' && isCalendarDate(note?.checkedOn) && text(note?.note))) {
    out.push(`${c.id}: privacyNote needs "reviewedBy": "privacy-engineer", "checkedOn" and "note"`);
  }
  return [...out, ...toolProblems(c, table)];
}

/** Every problem with a parsed catalogue, as messages. `table` is a loaded outward-tools table. */
export function catalogueProblems(doc, table) {
  if (!isObj(doc) || doc.schema !== 'connectors.v1' || !Array.isArray(doc.connectors)) {
    return ['the catalogue must be an object with "schema": "connectors.v1" and a "connectors" list'];
  }
  const ids = doc.connectors.map((c) => c?.id);
  const missing = [...REQUESTED_IDS, ...PROPOSED_IDS].filter((id) => !ids.includes(id)).map((id) => `${id}: entry is missing`);
  const twice = ids.filter((id, i) => ids.indexOf(id) !== i).map((id) => `${id}: listed twice`);
  return [...missing, ...twice, ...doc.connectors.flatMap((c) => (isObj(c) && text(c.id) ? entryProblems(c, table) : ['an entry has no "id"']))];
}

/** The names in one configuration file: `{ names }`, `{ broken }`, or null when there is no file. */
function serverNames(file, pick) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8'); } catch (e) { return e.code === 'ENOENT' ? null : { broken: `${file}: ${e.code}` }; }
  let doc;
  // The parser's message can quote the file, which can hold credentials: it is not passed on.
  try { doc = JSON.parse(raw.replace(/^﻿/, '')); } catch { return { broken: `${file}: not valid JSON` }; }
  return { names: pick(doc).flatMap((servers) => (isObj(servers) ? Object.keys(servers) : [])) };
}

/** The server names of the project's `.mcp.json` and of the user's `.claude.json`. */
export function configuredServers({ projectRoot, home, env = process.env }) {
  const user = path.join(env.CLAUDE_CONFIG_DIR || home, '.claude.json');
  const read = [
    serverNames(path.join(projectRoot, '.mcp.json'), (d) => [d?.mcpServers]),
    serverNames(user, (d) => [d?.mcpServers, d?.projects?.[projectRoot]?.mcpServers]),
  ].filter(Boolean);
  return {
    names: new Set(read.flatMap((r) => r.names ?? [])),
    readable: read.some((r) => r.names),
    broken: read.flatMap((r) => (r.broken ? [r.broken] : [])),
  };
}

/** One `{ id, status, state, server }` per entry: configured, absent or could-not-measure. */
export function connectorStates({ catalogue, cfg = {}, projectRoot, home, env = process.env }) {
  const found = configuredServers({ projectRoot, home, env });
  return catalogue.connectors.map((c) => {
    const mapped = cfg.connectors?.map?.[c.id];
    const server = [...[mapped ?? []].flat(), ...c.serverNames].find((n) => found.names.has(n));
    const unmeasured = !found.readable || found.broken.length > 0;
    const state = server ? 'configured' : unmeasured ? 'could-not-measure' : 'absent';
    return { id: c.id, status: c.status, state, server: server ?? null };
  });
}

/** The `emberdoor doctor` lines, all notes: a connector nobody configured is not a defect. */
export function connectorDoctorChecks({ pluginRoot, projectRoot, home, cfg, env = process.env }) {
  let catalogue;
  try { catalogue = JSON.parse(fs.readFileSync(path.join(pluginRoot, 'data', 'connectors.json'), 'utf8')); } catch (e) {
    return [{ status: 'cnm', label: `connector catalogue: could-not-measure — ${e.code || 'not valid JSON'}` }];
  }
  const states = connectorStates({ catalogue, cfg, projectRoot, home, env });
  const known = new Set(catalogue.connectors.map((c) => c.id));
  const strays = Object.keys(cfg?.connectors?.map ?? {}).filter((id) => !known.has(id));
  const line = (s) => `${s.id}: ${s.state}${s.server ? ` (server "${shown(s.server)}", named but not started)` : ''}`;
  const lines = states.filter((s) => s.status === 'requested').map((s) => ({ status: 'note', label: `connector ${line(s)}` }));
  lines.push({ status: 'note', label: 'connectors proposed in the catalogue', detail: states.filter((s) => s.status === 'proposed').map(line).join('\n') });
  if (strays.length) lines.push({ status: 'note', label: `connectors.map names no catalogue entry: ${strays.map(shown).join(', ')}` });
  return lines;
}
