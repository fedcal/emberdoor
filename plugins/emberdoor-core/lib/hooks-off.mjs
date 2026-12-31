/**
 * Does a write to the settings of Claude Code switch the gates off (issue #269)? Every gate of Emberdoor is a hook, so
 * `disableAllHooks`, or one of its plugins set to `false` or taken off the list, ends them all, this one too: "A marketplace
 * plugin with no entry at any scope stays off" (code.claude.com/docs/en/settings, `enabledPlugins`, read 2026-12-31).
 *
 * It ASKS. A person can have a reason, and says so in one answer; what is lost otherwise is every protection of the
 * session, in silence. There is no override: an override would switch off the rule that watches the switch.
 * Only the settings files that hold in this session are watched, and only a change that switches something off, or one
 * whose result cannot be read; a command that replaces, fills or takes away the folder that holds them as a whole;
 * and `claude plugin disable`, `uninstall` and `marketplace remove` for a plugin of ours.
 * Not seen: a link to that folder, a patch, an archive unpacked into it, a file written by a program that the command starts, and `--settings` given
 * to another session. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { foldName } from './fold-name.mjs';
import { PRODUCT_NAMES, isOwnPluginKey, ownPlugin } from './names.mjs';
import { newPlaces, realPlace } from './real-place.mjs';
import { settingsFiles } from './renamed-rules.mjs';
import { commandName } from './switchboard-write.mjs';

export const HOOKS_OFF = 'hooks-off';
const MAX_BYTES = 1_000_000;

const NO_WAY_OUT = 'This rule has no override. If the gates are in the way, say which one and why, and let the person decide.';
const STOPS = 'Every gate of Emberdoor is a hook, so from then on none of them checks a command or a write, and nothing says so.';
export const HOOKS_OFF_WHY = Object.freeze({
  all: (rel) => `This change to \`${rel}\` sets \`disableAllHooks\`. ${STOPS} ${NO_WAY_OUT}`,
  plugin: (rel) => `This change to \`${rel}\` switches a plugin of Emberdoor off, with \`false\` or by taking its entry away. Its gates then check nothing, and nothing says so. ${NO_WAY_OUT}`,
  program: () => `This command switches a plugin of Emberdoor off, or takes it away. Its gates then check nothing, and nothing says so. ${NO_WAY_OUT}`,
  unread: (rel) => `This change to \`${rel}\` is not valid JSON, so the gate cannot tell whether it switches the hooks off. Write the whole file as valid JSON. ${NO_WAY_OUT}`,
  before: (rel) => `\`${rel}\` cannot be read, or is too long to read, so the gate cannot tell whether this change takes a plugin of Emberdoor off the list of those that are on. ${NO_WAY_OUT}`,
  folder: (rel) => `This command changes the folder \`${rel}\` as a whole, and the settings of Claude Code are in it, so the gate cannot tell whether it switches the hooks off. Name the files that it changes. ${NO_WAY_OUT}`,
  shell: (rel) => `This command changes \`${rel}\`, the settings of Claude Code, and does not say what the file will hold, so the gate cannot tell whether it switches the hooks off. Make the change with the Write or Edit tool. ${NO_WAY_OUT}`,
});

/**
 * `(file) => 'file' | 'folder' | null`: is it one of the settings files that hold in this session, or the folder that
 * holds one, by its name or by where it really is?
 */
export function settingsHere({ cwd, projectDir = process.env.CLAUDE_PROJECT_DIR || null }) {
  const seen = newPlaces();
  const both = (file) => [file, realPlace(file, seen) ?? file].map((f) => foldName(path.resolve(f)));
  const own = new Set(['.claude', foldName(path.basename(process.env.CLAUDE_CONFIG_DIR || '.claude'))]);
  const isFolderName = (n) => own.has(path.basename(n));
  let places = null;
  return (file) => {
    // Cheap first: the settings files are looked for on the disk only for a name that can be one, or a link.
    const names = both(file);
    if (!names.some((n) => /settings[^/\\]*\.json$/.test(n) || isFolderName(n))) return null;
    if (!places) {
      const files = settingsFiles({ cwd, projectDir }).flatMap(both);
      places = { files: new Set(files), folders: new Set(files.map((f) => path.dirname(f)).filter(isFolderName)) };
    }
    if (names.some((n) => places.files.has(n))) return 'file';
    return names.some((n) => places.folders.has(n)) ? 'folder' : null;
  };
}

const parsed = (text) => { try { return { data: JSON.parse(text) }; } catch { return { broken: true }; } };
const pluginsOn = (data) => Object.entries(data?.enabledPlugins ?? {}).filter(([key, on]) => on && isOwnPluginKey(key)).map(([key]) => key);
const pluginsOff = (data) => Object.entries(data?.enabledPlugins ?? {}).filter(([key, on]) => !on && isOwnPluginKey(key)).map(([key]) => key);

/** Which of HOOKS_OFF_WHY a file that goes from `before` to `after` deserves, or null. `before` is null where nobody could read it. */
export function switchedOff(before, after) {
  const [was, is] = [parsed(before || '{}'), parsed(after || '{}')];
  if (is.broken) return was.broken ? null : 'unread';
  if (is.data?.disableAllHooks && !was.data?.disableAllHooks) return 'all';
  const [already, still] = [new Set(pluginsOff(was.data)), new Set(pluginsOn(is.data))];
  if (before === null) return pluginsOn(is.data).length ? null : 'before';
  if (pluginsOn(was.data).some((key) => !still.has(key))) return 'plugin';
  return pluginsOff(is.data).some((key) => !already.has(key)) ? 'plugin' : null;
}

/** The text of a file, '' when there is none, null when it cannot be read or is too long. */
export function textOf(file) {
  try { return fs.statSync(file).size > MAX_BYTES ? null : fs.readFileSync(file, 'utf8'); } catch (err) { return err.code === 'ENOENT' || err.code === 'ENOTDIR' ? '' : null; }
}

/** What the file holds after a Write or an Edit; null when the tool itself will refuse the call. */
export function afterTool(before, input) {
  if (typeof input.content === 'string') return input.content;
  if (before === null) return null;
  let text = before;
  for (const e of Array.isArray(input.edits) ? input.edits : [input]) {
    if (typeof e?.old_string !== 'string' || typeof e.new_string !== 'string') return null;
    if (e.old_string === '') { text = e.new_string + text; continue; }
    if (!text.includes(e.old_string)) return null;
    text = e.replace_all ? text.replaceAll(e.old_string, () => e.new_string) : text.replace(e.old_string, () => e.new_string);
  }
  return text;
}

/** The same question for a shell write with this inline content. Only one plain text, not added to a file, is known. */
export function shellSwitchesOff(command, before, contents, what = 'file') {
  if (what === 'folder') return 'folder';
  const plain = contents.length === 1 && !/>>|\btee\b[^|;&\n]*\s-\w*a|--append|add-content/i.test(command) && !/[%$`\\]/.test(contents[0]);
  if (!plain || parsed(contents[0]).broken) return 'shell';
  return switchedOff(before, contents[0]);
}

const ENDS = new Set(['disable', 'uninstall', 'remove', 'rm']);
/** `claude plugin disable emberdoor-core` and the like: does a command of the line end a plugin of ours? */
export function endsPlugin(command, placed) {
  if (!/plugin/.test(command.replace(/["'\\]/g, ''))) return false;
  return placed().some((at) => {
    if (commandName(at.name) !== 'claude') return false;
    const from = at.args.findIndex((a) => a === 'plugin' || a === 'plugins');
    if (from === -1) return false;
    const words = at.args.slice(from + 1).map((a) => a ?? '');
    const market = words[0] === 'marketplace';
    if (!ENDS.has(words[market ? 1 : 0])) return false;
    const names = words.slice(market ? 2 : 1);
    if (market) return names.some((n) => PRODUCT_NAMES.includes(n));
    return names.some((n) => n === '--all' || n === '-a' || (n.includes('@') ? isOwnPluginKey(n) : ownPlugin(n) !== null));
  });
}
