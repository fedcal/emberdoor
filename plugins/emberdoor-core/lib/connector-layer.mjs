/**
 * Does a connector call write an Emberdoor configuration file? (ROADMAP M95; security review of
 * 2026-12-17, finding F10.) An MCP file server's `write_file` reaches the same files as a Write or
 * a shell command, so the connector gate asks it the same question, ahead of its off-switches.
 *
 * Every string in the arguments is read, to a bounded depth and count, past which a person is
 * asked: one that looks like a path is matched as guard-write matches a file path, one under a key
 * that holds a command is judged as guard-bash judges a command. The connector gate leaves out the
 * tools that only read (hooks/connector-gate.mjs); the team's own classes do not count there,
 * because they live in the file being protected.
 *
 * Node standard library only.
 */
import path from 'node:path';
import { STATE_DIR, SWITCHBOARD_FILE_NAMES, comparable, expandHome, gatedLayerFiles, hardLinkedSwitchboard, personalLayerHit } from './config-layers.mjs';
import { writesLayer } from './layer-command.mjs';
import { STATE_DIRS } from './names.mjs';
import { writesSwitchboard } from './switchboard-write.mjs';

const MAX_DEPTH = 32;
/** Strings checked in one call: paths and commands, not the text of a document. */
const MAX_CHECKED = 2000;
const MAX_COMMANDS = 100;
/** Characters of command text judged in one call. */
const MAX_COMMAND_TEXT = 100_000;
/** No system opens a longer path. */
const MAX_PATH = 4096;
const COMMAND_KEYS = /^(?:command|cmd|script|shell|commands?)$/i;
const PATHLIKE = /^(?:file:\/\/|~|\.{1,2}[\\/]|[\\/]|[A-Za-z]:[\\/])|[\\/]/;

/** Past a limit the call is not read to the end, and a person is asked instead of nobody. */
const UNREAD = Object.freeze({ layer: 'command', file: `${STATE_DIR}: this call holds more paths or commands than the gate checks` });

/** The strings of `value` that are a command or could be a path, each with its key; null past a limit. */
function strings(value) {
  const out = [];
  let commands = 0;
  let commandText = 0;
  const walk = (v, key, depth) => {
    if (typeof v === 'string') {
      const command = COMMAND_KEYS.test(key);
      if (command) { commands += 1; commandText += v.length; }
      if (command || PATHLIKE.test(v)) out.push([key, v]);
      return out.length <= MAX_CHECKED && commands <= MAX_COMMANDS && commandText <= MAX_COMMAND_TEXT;
    }
    if (v === null || typeof v !== 'object') return true;
    if (depth >= MAX_DEPTH) return false;
    return Array.isArray(v) ? v.every((x) => walk(x, key, depth + 1)) : Object.entries(v).every(([k, x]) => walk(x, k, depth + 1));
  };
  return walk(value, '', 0) ? out : null;
}

const escapeRe = (n) => n.replace(/\./g, '\\.');
const SWITCHBOARD = new RegExp(`(?:^|/)(?:${STATE_DIRS.map(escapeRe).join('|')})(?:/+(?:${SWITCHBOARD_FILE_NAMES.map(escapeRe).join('|')}))?$`, 'i');

/**
 * The file a call names that is a configuration layer, or null. `scope` "personal": the global,
 * managed and local files and the session records only, for a project that never ran `emberdoor init`.
 * @returns {{layer: string, file: string} | null}
 */
export function connectorLayerHit(toolInput, { cwd, governing = [], scope = 'all' }) {
  const gated = gatedLayerFiles();
  const all = strings(toolInput);
  if (all === null) return UNREAD;
  for (const [key, text] of all) {
    if (COMMAND_KEYS.test(key) && ((scope === 'all' && writesSwitchboard(text, cwd)) || writesLayer(text, cwd, { scope, governing }))) return { layer: 'command', file: STATE_DIR };
    if (!PATHLIKE.test(text)) continue;
    let file = text.replace(/^file:\/\//i, '');
    try { file = decodeURIComponent(file); } catch { /* not encoded */ }
    const abs = path.resolve(cwd || '.', expandHome(file));
    if (abs.length > MAX_PATH) continue;
    const hit = personalLayerHit(abs, gated, governing);
    if (hit) return hit;
    if (scope !== 'all') continue;
    const linked = hardLinkedSwitchboard(abs, governing);
    if (linked || SWITCHBOARD.test(comparable(abs))) return { layer: 'team', file: linked ?? STATE_DIR };
  }
  return null;
}
