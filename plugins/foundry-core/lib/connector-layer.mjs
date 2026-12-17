/**
 * Does a connector call write a Foundry configuration file? (ROADMAP M95; security review of
 * 2026-12-17, finding F10.) An MCP file server's `write_file` reaches the same files as a Write or
 * a shell command, so the connector gate asks it the same question, ahead of its off-switches.
 *
 * Every string in the arguments is read, to a bounded depth, count and length: one that looks like
 * a path is matched as guard-write matches a file path, one under a key that holds a command is
 * judged as guard-bash judges a command. The connector gate leaves out the tools that only read
 * (hooks/connector-gate.mjs); the team's own classes do not count there, because they live in the
 * file being protected.
 *
 * Node standard library only.
 */
import path from 'node:path';
import { STATE_DIR, SWITCHBOARD_FILE_NAMES, comparable, expandHome, gatedLayerFiles, hardLinkedSwitchboard, personalLayerHit } from './config-layers.mjs';
import { writesLayer } from './layer-command.mjs';

const MAX_DEPTH = 4;
const MAX_STRINGS = 200;
const MAX_LENGTH = 4096;
const COMMAND_KEYS = /^(?:command|cmd|script|shell|commands?)$/i;
const PATHLIKE = /^(?:file:\/\/|~|\.{1,2}[\\/]|[\\/]|[A-Za-z]:[\\/])|[\\/]/;

/** The strings of `value`, with the key each sits under. */
function strings(value, out = [], key = '', depth = 0) {
  if (out.length >= MAX_STRINGS || depth > MAX_DEPTH) return out;
  if (typeof value === 'string') { if (value.length <= MAX_LENGTH) out.push([key, value]); return out; }
  if (Array.isArray(value)) { for (const v of value) strings(v, out, key, depth + 1); return out; }
  if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) strings(v, out, k, depth + 1);
  return out;
}

const SWITCHBOARD = new RegExp(`(?:^|/)${STATE_DIR.replace('.', '\\.')}(?:/+(?:${SWITCHBOARD_FILE_NAMES.map((n) => n.replace(/\./g, '\\.')).join('|')}))?$`, 'i');

/**
 * The file a call names that is a configuration layer, or null. `scope` "personal": the global,
 * managed and local files and the session records only, for a project that never ran `foundry init`.
 * @returns {{layer: string, file: string} | null}
 */
export function connectorLayerHit(toolInput, { cwd, governing = [], scope = 'all' }) {
  const gated = gatedLayerFiles();
  for (const [key, text] of strings(toolInput)) {
    if (COMMAND_KEYS.test(key) && writesLayer(text, cwd, { scope, governing })) return { layer: 'command', file: STATE_DIR };
    if (!PATHLIKE.test(text) || /[\n\r]/.test(text)) continue;
    let file = text.replace(/^file:\/\//i, '');
    try { file = decodeURIComponent(file); } catch { /* not encoded */ }
    const abs = path.resolve(cwd || '.', expandHome(file));
    const hit = personalLayerHit(abs, gated, governing);
    if (hit) return hit;
    if (scope !== 'all') continue;
    const linked = hardLinkedSwitchboard(abs, governing);
    if (linked || SWITCHBOARD.test(comparable(abs))) return { layer: 'team', file: linked ?? STATE_DIR };
  }
  return null;
}
