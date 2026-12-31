/**
 * The question of the rule `emberdoor-config-write`: does a shell command write the files that switch the gates on and
 * off, or can that not be ruled out? Two answers are joined: the writes that lib/switchboard-write.mjs knows, and the
 * proof of lib/switchboard-reads.mjs that a command which names the files only reads them.
 *
 * A target with a variable in it was refused as soon as the command named the files. Where the command itself settles
 * the variable (lib/settled-names.mjs), the command is judged a second time with the value in its place, by both
 * answers: it passes only when the same command, written out, passes (issue #294).
 * Node standard library only.
 */
import { step } from './judge-budget.mjs';
import { shellReadings } from './shell-comments.mjs';
import { namesWithoutProof, provenToRead } from './switchboard-reads.mjs';
import { writesSwitchboard } from './switchboard-write.mjs';

/** The text with the values of `settled` for its variables: as many texts as the name with most values has. */
function writtenOut(text, settled) {
  const most = Math.max(...[...settled.values()].map((v) => v.length));
  return Array.from({ length: most }, (_, i) => {
    step(text.length);
    return text.replace(/\$(?:\{([A-Za-z_]\w*)\}|([A-Za-z_]\w*))/g, (typed, a, b) => { const values = settled.get(a ?? b); return values ? values[i % values.length] : typed; });
  });
}

/**
 * @param {string} command the command as the tool received it
 * @param {{ text?: string, cwd?: string, pwsh?: boolean }} [call] `text`: without the heredocs that are data
 */
export function writesOwnConfig(command, { text = command, cwd = '', pwsh = false } = {}) {
  const settled = new Map();
  const judge = (typed, read) => shellReadings(read, { pwsh }).some((r) => writesSwitchboard(r, cwd, 0, undefined, {
    onlyReads: (t) => !pwsh && provenToRead(t, cwd),
    onSettled: pwsh ? null : (name, values) => settled.set(name, values),
  })) || namesWithoutProof(typed, { pwsh, text: read, cwd });
  if (judge(command, text)) return true;
  if (!settled.size) return false;
  const texts = writtenOut(text, settled);
  return writtenOut(command, settled).some((typed, i) => judge(typed, texts[i]));
}
