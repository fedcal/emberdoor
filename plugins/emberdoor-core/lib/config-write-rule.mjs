/**
 * The question of the rule `emberdoor-config-write`: does a shell command write the files that switch the gates on and
 * off, or can that not be ruled out? Two answers are joined: the writes that lib/switchboard-write.mjs knows, and the
 * proof of lib/switchboard-reads.mjs that a command which names the files only reads them.
 *
 * A target with a variable in it was refused as soon as the command named the files. Where the command itself settles
 * the variable (lib/settled-names.mjs), the command is judged again with the values in place, by both answers: it
 * passes only when it passes written out with every combination of them, the empty value included, which can take a
 * whole word away. With more than MOST_TEXTS combinations it stays refused (issue #294).
 *
 * writesAnyLayer() asks the same of every configuration layer (lib/layer-command.mjs), the global, the managed and the
 * local file included, and takes a refusal back for the same two reasons and no other.
 * Node standard library only.
 */
import { step } from './judge-budget.mjs';
import { ASK, writesLayer } from './layer-command.mjs';
import { shellReadings } from './shell-comments.mjs';
import { namesWithoutProof, provenToRead } from './switchboard-reads.mjs';
import { writesSwitchboard } from './switchboard-write.mjs';

const MOST_TEXTS = 64;

/** Every way to give each name of `settled` one of its values, or null when there are too many. */
function combinations(settled) {
  let all = [new Map()];
  for (const [name, values] of settled) {
    if (all.length * values.length > MOST_TEXTS) return null;
    all = all.flatMap((one) => values.map((value) => new Map([...one, [name, value]])));
  }
  return all;
}
const writtenOut = (text, values) => step(text.length) ?? text.replace(/\$(?:\{([A-Za-z_]\w*)\}|([A-Za-z_]\w*))/g, (typed, a, b) => values.get(a ?? b) ?? typed);

/**
 * @param {string} command the command as the tool received it
 * @param {{ text?: string, cwd?: string, pwsh?: boolean }} [call] `text`: without the heredocs that are data
 */
export function writesOwnConfig(command, { text = command, cwd = '', pwsh = false } = {}) {
  const settled = new Map();
  const judge = (typed, read) => shellReadings(read, { pwsh }).some((r) => writesSwitchboard(r, cwd, 0, undefined, {
    onlyReads: (t) => !pwsh && provenToRead(t, cwd),
    onSettled: pwsh ? null : (name, values) => settled.set(name, values),
    pwsh,
  })) || namesWithoutProof(typed, { pwsh, text: read, cwd });
  if (judge(command, text)) return true;
  if (!settled.size) return false;
  const all = combinations(new Map(settled));
  return !all || all.some((values) => judge(writtenOut(command, values), writtenOut(text, values)));
}

/**
 * Every text that `text` can be once its own variables are filled in: empty when it settles none, null when that cannot
 * be told or there are too many.
 */
function settledTexts(text, cwd) {
  const settled = new Map();
  const writes = shellReadings(text).some((r) => writesSwitchboard(r, cwd, 0, undefined, {
    onlyReads: (t) => provenToRead(t, cwd),
    onSettled: (name, values) => settled.set(name, values),
  }));
  if (writes) return null;
  return settled.size ? combinations(settled)?.map((values) => writtenOut(text, values)) ?? null : [];
}

/**
 * writesLayer() of a command: true, false, ASK or UNCHECKED. A refusal is taken back when every command of the text is proven
 * to only read, or when the text passes written out with each combination of the values it gives its own variables.
 * @param {string} text the command, without the heredocs that are data
 * @param {string} cwd the session's working directory
 * @param {{ scope?: 'all'|'personal', governing?: string[], pwsh?: boolean }} options as for writesLayer()
 */
export function writesAnyLayer(text, cwd, options) {
  const verdict = writesLayer(text, cwd, options);
  if ((verdict !== true && verdict !== ASK) || options.pwsh) return verdict;
  if (provenToRead(text, cwd)) return false;
  const texts = settledTexts(text, cwd);
  if (!texts?.length) return verdict;
  const said = texts.map((t) => writesLayer(t, cwd, options));
  return said.find((v) => v && v !== ASK) ?? said.find(Boolean) ?? false;
}
