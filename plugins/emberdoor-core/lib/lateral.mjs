/**
 * "Scan wide, strike narrow": the Card and who gets it (ROADMAP §4.1, decision D3, M14).
 *
 * The Card is the `## Card` section of references/lateral-strike.md. It reaches an agent only
 * through the `SubagentStart` hook (hooks/lateral-inject.mjs), and only when the project has set
 * `lateral.enabled: true`. An agent file carries no protocol text, so an agent in a project that
 * has not opted in receives none (M13 recorded conflict: a static Card is ~190 tokens per run
 * even when the protocol is off).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const BEGIN = '<!-- emberdoor:lateral-strike:begin v1 -->';
export const END = '<!-- emberdoor:lateral-strike:end -->';
export const CARD_MAX_LINES = 10;
export const REFERENCE_MAX_LINES = 120;

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const REFERENCE_FILE = path.join(PLUGIN_ROOT, 'references', 'lateral-strike.md');
export const PILOT_FILE = path.join(PLUGIN_ROOT, 'data', 'lateral-pilot.json');

/** The Card: every line after `## Card` and its leading HTML comment, trimmed. */
export function extractCard(referenceText) {
  const text = referenceText.replace(/\r\n/g, '\n');
  const at = text.search(/^## Card\s*$/m);
  if (at < 0) throw new Error('reference has no "## Card" section');
  const body = [];
  for (const line of text.slice(at).split('\n').slice(1)) {
    if (/^## /.test(line)) break;
    if (/^<!--.*-->\s*$/.test(line)) continue;
    body.push(line);
  }
  const card = body.join('\n').trim();
  if (!card) throw new Error('the Card section is empty');
  if (card.includes(BEGIN) || card.includes(END)) throw new Error('the Card must not contain the sentinels');
  return card;
}

/** The pilot manifest, or null when it cannot be read. */
export function readPilot(file = PILOT_FILE) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

/** Names of the agents that receive the Card when the protocol is on. */
export function injectedAgents(file = PILOT_FILE) {
  return new Set((readPilot(file)?.agents || []).map((a) => a.name));
}

/** "emberdoor-dev:solution-architect" -> "solution-architect". */
export const bareAgentName = (agentType) => String(agentType || '').split(':').pop();

/** The text a SubagentStart hook injects for `agentType`, or null when the agent gets none. */
export function cardFor(agentType, { lateralEnabled, referenceFile = REFERENCE_FILE, pilotFile = PILOT_FILE } = {}) {
  if (lateralEnabled !== true) return null;
  if (!injectedAgents(pilotFile).has(bareAgentName(agentType))) return null;
  try { return extractCard(fs.readFileSync(referenceFile, 'utf8')); } catch { return null; }
}
