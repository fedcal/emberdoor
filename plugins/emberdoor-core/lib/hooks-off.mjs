/**
 * Does a write to the settings of Claude Code switch the gates off (issue #269)? Every gate of Emberdoor is a hook, so
 * `disableAllHooks`, or one of its plugins set to `false` or taken off the list, ends them all, this one too: "A marketplace
 * plugin with no entry at any scope stays off" (code.claude.com/docs/en/settings, `enabledPlugins`, read 2026-12-31).
 *
 * It ASKS. A person can have a reason, and says so in one answer; what is lost otherwise is every protection of the
 * session, in silence. There is no override: an override would switch off the rule that watches the switch.
 * Only the settings files that hold in this session are watched, and only a change that switches something off, or one
 * whose result cannot be read; a command that replaces, fills or takes away the folder that holds them as a whole;
 * and `claude plugin disable`, `uninstall` and `marketplace remove` for a plugin of ours or for a name the text does not tell.
 * Not seen: a link to that folder, a patch, an archive unpacked into it, a file written by a program that the command starts, and `--settings` given
 * to another session. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { stripComments } from './eol/text.mjs';
import { foldName } from './fold-name.mjs';
import { PRODUCT_NAMES, isOwnPluginKey, ownPlugin } from './names.mjs';
import { STARTS } from './placed-commands.mjs';
import { newPlaces, realPlace } from './real-place.mjs';
import { settingsFiles } from './renamed-rules.mjs';
import { wrongSettingsShape } from './plugins.mjs';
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
  before: (rel) => `\`${rel}\` cannot be read, is not valid JSON or is too long, so the gate cannot tell whether this change takes a plugin of Emberdoor off the list of those that are on. ${NO_WAY_OUT}`,
  folder: (rel) => `This command changes the folder \`${rel}\` as a whole, and the settings of Claude Code are in it, so the gate cannot tell whether it switches the hooks off. Name the files that it changes. ${NO_WAY_OUT}`,
  place: (rel) => `This command changes \`${rel}\` and does not say which folder it is in, so the gate cannot tell whether it is a settings file of Claude Code, or whether it switches the hooks off. Write the whole path in the command. ${NO_WAY_OUT}`,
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
  const here = (file) => {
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
  /** Can `tail`, in a folder that nobody tells, be a settings file? */
  const unplaced = (tail) => /^(?:managed-)?settings(?:\.local)?\.json$/.test(foldName(path.posix.basename(tail))) && ['.', ...own].includes(foldName(path.posix.basename(path.posix.dirname(tail))));
  return Object.assign(here, { unplaced });
}

/** A string, closed or not, so that the search never starts again inside it: the time grows with the length only. */
const STRING_OR_LAST_COMMA = /"(?:[^"\\]|\\[\s\S]?)*"?|,(?=\s*[}\]])/g;
/** `{ data }`, and `loose` for a text with a byte order mark, comments or a comma too many: who reads it may be less strict than JSON. */
function parsed(text) {
  try { return { data: JSON.parse(text) }; } catch { /* perhaps only a mark or comments */ }
  try { return { loose: true, data: JSON.parse(stripComments(text.replace(/^\uFEFF/, '')).replace(STRING_OR_LAST_COMMA, (m) => (m === ',' ? '' : m))) }; } catch { return { broken: true }; }
}
const strictly = (text) => { const p = parsed(text); return !p.broken && !p.loose; };
/** The keys of ours that a text nobody can parse still names: one of them may have been on. */
const oursNamed = (text) => [...text.matchAll(/"([^"\n]{1,200})"/g)].map(([, key]) => key).filter(isOwnPluginKey);
const pluginsOn = (data) => Object.entries(data?.enabledPlugins ?? {}).filter(([key, on]) => on && isOwnPluginKey(key)).map(([key]) => key);
const pluginsOff = (data) => Object.entries(data?.enabledPlugins ?? {}).filter(([key, on]) => !on && isOwnPluginKey(key)).map(([key]) => key);

/** Which of HOOKS_OFF_WHY a file that goes from `before` to `after` deserves, or null. `before` is null where nobody could read it. */
export function switchedOff(before, after) {
  const [was, is] = [parsed(before || '{}'), parsed(after || '{}')];
  const named = was.broken ? oursNamed(before) : [];
  // Nobody knows that a loose text is read, so a file that was plain JSON does not become one without a question.
  if (is.broken ? !was.broken || named.length : is.loose && !was.loose && !was.broken) return 'unread';
  if (is.broken) return null;
  if (is.data?.disableAllHooks && !was.data?.disableAllHooks) return 'all';
  const [already, still] = [new Set(pluginsOff(was.data)), new Set(pluginsOn(is.data))];
  if (before === null ? !still.size : named.some((key) => !still.has(key))) return 'before';
  if (pluginsOn(was.data).some((key) => !still.has(key))) return 'plugin';
  return pluginsOff(is.data).some((key) => !already.has(key)) ? 'plugin' : null;
}

/** The text of a file, '' when there is none, null when it cannot be read or is too long. */
export function textOf(file) {
  try { return fs.statSync(file).size > MAX_BYTES ? null : fs.readFileSync(file, 'utf8'); } catch (err) { return err.code === 'ENOENT' || err.code === 'ENOTDIR' ? '' : null; }
}

/**
 * What a settings file says about the gates now, for the record of a change: `{ holds, pluginsOn, pluginsOff }`, with
 * counts of our plugins. `unread` has no counts: nobody knows them. `managed`: is it a file of the organisation? Only
 * there does `allowManagedHooksOnly` hold; it stops the hooks of every plugin that the managed settings do not switch on
 * (code.claude.com/docs/en/settings-reference, read 2026-12-31).
 */
export function settingsHold(file, { managed = false } = {}) {
  const text = file === null ? null : textOf(file);
  if (text === '') return { holds: 'no-file', pluginsOn: 0, pluginsOff: 0 };
  const { data, broken } = text === null ? { broken: true } : parsed(text);
  if (broken || wrongSettingsShape(data)) return { holds: 'unread' };
  const [on, off] = [pluginsOn(data).length, pluginsOff(data).length];
  const holds = [['all-hooks-off', data?.disableAllHooks], ['managed-hooks-only', managed && data?.allowManagedHooksOnly], ['plugin-off', off]].find(([, yes]) => yes)?.[0] ?? 'nothing-off';
  return { holds, pluginsOn: on, pluginsOff: off };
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
  if (what === 'unplaced') {
    const off = shellSwitchesOff(command, null, contents);
    return off === 'before' || off === 'shell' ? 'place' : off;
  }
  const plain = contents.length === 1 && !/>>|\btee\b[^|;&\n]*\s-\w*a|--append|add-content/i.test(command) && !/[%$`\\]/.test(contents[0]);
  if (!plain || !strictly(contents[0])) return 'shell';
  return switchedOff(before, contents[0]);
}

const ENDS = new Set(['disable', 'uninstall', 'remove', 'rm']);
/** The program of Claude Code, by its name or as the package that `npx` and its kin fetch. */
const isClaude = (word) => word !== null && (commandName(word) === 'claude' || /^@anthropic-ai\/claude-code(?:@[\w.^~-]+)?$/.test(word));
const FETCHERS = new Set(['npx', 'bunx', 'pnpx', 'npm', 'pnpm', 'yarn', 'bun']);
/** Can the word before it start another program? `sudo` and `env` are gone already, and may leave an option. */
const starts = (first, before) => /^-/.test(first) || STARTS.has(first) || FETCHERS.has(first) || /^-(?:exec|ok)(?:dir)?$/.test(before);
/**
 * `claude plugin disable emberdoor-core` and the like: does a command of the line end a plugin of ours? A name or an
 * action that the text does not tell counts as ours: it comes from a variable, a loop, `$( … )`, backticks, `find` or `xargs`.
 */
export function endsPlugin(command, placed) {
  if (!/plugin/.test(command.replace(/["'\\]/g, ''))) return false;
  return placed().some((at) => {
    const all = [at.name, ...at.args];
    const program = all.findIndex(isClaude);
    if (program === -1 || (program > 0 && !starts(commandName(at.name), all[program - 1] ?? ''))) return false;
    const from = all.findIndex((a, i) => i > program && (a === 'plugin' || a === 'plugins'));
    if (from === -1) return false;
    // What backticks print is a word that the reader leaves out.
    const given = all.slice(0, program).some((w) => w === 'xargs' || w === 'find') || command.includes('`');
    const words = all.slice(from + 1);
    const market = words[0] === 'marketplace';
    const [action = given ? null : undefined, ...names] = market ? words.slice(1) : words;
    if (action === undefined || (action !== null && !ENDS.has(action))) return false;
    if (given || names.includes(null)) return true;
    if (market) return names.some((n) => PRODUCT_NAMES.includes(n));
    return names.some((n) => n === '--all' || n === '-a' || (n.includes('@') ? isOwnPluginKey(n) : ownPlugin(n) !== null));
  });
}
