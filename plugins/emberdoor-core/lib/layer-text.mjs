/**
 * What a command holds as TEXT, for the judge of the configuration layers (lib/layer-command.mjs, ROADMAP M95): a
 * list of commands stored for a later test, the message of a commit, the bodies of its heredocs. Only that judge asks:
 * the configuration rule of lib/switchboard-write.mjs reads the whole command, so nothing left out here is let through
 * by it.
 *
 * Linear in the command's length. Node standard library only; reads nothing from disk.
 */
import { CONSUMERS, DELIMITER, EXPANDS, NOT_A_FILE, OPERATOR_LOOKAHEAD, nameOf, scan } from './heredoc-data.mjs';
import { riskyVariable } from './program-environment.mjs';

/* ------------------------------------------------ text stored for a later read (issue #272) */

/** Commands that only read or print, whatever text reaches them. `tee` is checked by its operands. */
const STORES = new Set(['cat', 'tee', '', 'echo', 'pwd', 'true', 'false', ':', 'cd', 'mkdir', 'ls', 'wc', 'head', 'tail', 'grep', 'diff', 'stat', 'jq',
  'test', '[', 'sleep', 'date', 'basename', 'dirname']);
const GIT_LOOKS = new Set(['status', 'log', 'rev-parse']);
/** `gh issue` and `gh pr` subcommands that leave the working tree and the repository's hooks alone. */
const GH_FILES = { issue: new Set(['create', 'comment', 'edit', 'view', 'list', 'close']), pr: new Set(['comment', 'edit', 'view', 'list', 'close']) };
const DATA_FILE = /\.(?:json|jsonl|ndjson|txt|md|csv|tsv|log)$/i;
/** Source files too, for a call in which nothing runs a file. */
const TEXT_FILE = /\.(?:json|jsonl|ndjson|txt|md|csv|tsv|log|[cm]?[jt]s|[jt]sx|mdx|py|html|css)$/i;
const RUNNERS = new Set(['node', 'python3', 'python']);
/** The script as the first argument: an option in its place (`-r FILE`, `-e`) is not read here. */
const SCRIPT = /^(?:\$\w+|\$\{\w+\})?[\w./~@+][\w./~@+-]*\.(?:[cm]?js|py)$/;
const PLAIN_VALUE = /^([A-Za-z_]\w*)=(?:[\w./~][\w./:@%+~-]*)?$/;
/** Variables that make a program load or run a file: the ones of lib/program-environment.mjs, and the runners' own. */
const LOADS = /^(?:NODE_\w+|PYTHON\w*|PATH|IFS|HOME|CDPATH|GH_\w+|XDG_\w+)$/i;

function runsScript(command) {
  const name = nameOf(command);
  if (!RUNNERS.has(name)) return false;
  // `node --test FILE…`: every word after it is a test file, so no option can load another one.
  if (name === 'node' && command.words[1]?.text === '--test') return command.words.length > 2 && command.words.slice(2).every((w) => SCRIPT.test(w.text));
  return SCRIPT.test(command.words[1]?.text ?? '');
}
const files = (command) => nameOf(command) === 'gh' && command.words.slice(1, 3).every((w) => w.plain)
  && Object.hasOwn(GH_FILES, command.words[1]?.text ?? '') && GH_FILES[command.words[1].text].has(command.words[2]?.text);
function passive(command) {
  const name = nameOf(command);
  if (name === null) return command.words.every((w) => { const m = PLAIN_VALUE.exec(w.text); return m !== null && !LOADS.test(m[1]) && !riskyVariable(m[1]); });
  if (name === 'git') return Boolean(command.words[1]?.plain) && GIT_LOOKS.has(command.words[1].text);
  return STORES.has(name) || runsScript(command) || files(command);
}

/**
 * The command without the heredoc bodies it only stores or files: a list of commands for a later
 * test, a fixture beside a `gh issue create`. readHeredocs() refuses such a call as soon as it runs
 * `node` or `gh`, and the configuration gate then read each stored line as a command (issue #272).
 *
 * A body is taken out only when every command of the call is known, by the grammar of scan(), not
 * to run it: each one prints, looks, files an issue or runs a script by name; each heredoc feeds
 * `cat`, `tee`, a redirection or `gh`; the shell expands nothing in it; and each file written has the name of
 * a text file no program loads by itself (no hook, Makefile or git configuration). A call that
 * runs a script may write data files only, so the script is not one of them. What that script does
 * with the data is as unseen as the script itself (docs/adr/0008, rule 4). The rest of the call,
 * the names of the written files included, is still judged.
 */
export function withoutStoredText(command) {
  if (!command.includes('<<')) return command;
  const { ok, commands, heredocs } = scan(command);
  if (!ok || !heredocs.length || !commands.every(passive)) return command;
  if (!heredocs.every((h) => (h.quoted || !EXPANDS.test(h.body)) && (CONSUMERS.has(nameOf(h.owner)) || files(h.owner)))) return command;
  const written = commands.flatMap((c) => [...c.targets.map((w) => w.text), ...(nameOf(c) === 'tee' ? c.words.slice(1).map((w) => w.text).filter((t) => t !== '-a') : [])]);
  const named = commands.some(runsScript) ? DATA_FILE : TEXT_FILE;
  if (!written.every((t) => NOT_A_FILE.test(t) || (named.test(t) && !t.includes('$()')))) return command;
  let text = '';
  let from = 0;
  // The end word stays: without it the next reader would take what follows for the body.
  const lastLine = (h) => command.slice(h.bodyStart, h.bodyEnd).replace(/\n$/, '').split('\n').pop();
  for (const h of heredocs) { text += `${command.slice(from, h.bodyStart)}${lastLine(h)}\n`; from = h.bodyEnd; }
  return text + command.slice(from);
}

/** Stands for a heredoc body in the text splitHeredocs() returns, followed by its index. */
export const BODY_MARK = '\uE0D0';

/**
 * The heredocs written outside quotes, taken out of the command: `{ text, bodies }`, where each
 * `<<WORD` of `text` is now `<<< MARK<index>` and `bodies[index]` is `{ body, expands }`. Unlike
 * readHeredocs() this says nothing about which bodies are data: the caller judges each one with the
 * command it feeds (lib/layer-command.mjs). Where this reader and the shell could disagree on what
 * opens a heredoc (a comment, arithmetic, `${…}`, a delimiter that is not one plain word, a body
 * with no end) nothing is taken out, and the body is read as commands.
 */
export function splitHeredocs(command) {
  const whole = { text: command, bodies: [] };
  if (!command.includes('<<')) return whole;
  const bodies = [];
  let out = '';
  let pending = [];
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i];
    if (ch === '\\') { out += command.slice(i, i + 2); i += 1; continue; }
    if (ch === "'" || ch === '"') {
      let j = i + 1;
      while (j < command.length && command[j] !== ch) j += ch === '"' && command[j] === '\\' ? 2 : 1;
      out += command.slice(i, j + 1);
      if (pending.length && command.slice(i, j).includes('\n')) return whole;
      i = j;
      continue;
    }
    if (ch === '\n' && pending.length) {
      let at = i + 1;
      for (const { tabs, word, index } of pending) {
        const lines = [];
        for (;;) {
          if (at >= command.length) return whole;
          const end = command.indexOf('\n', at);
          const line = command.slice(at, end === -1 ? command.length : end);
          at = end === -1 ? command.length : end + 1;
          if ((tabs ? line.replace(/^\t+/, '') : line) === word) break;
          lines.push(line);
        }
        bodies[index].body = lines.join('\n');
      }
      pending = [];
      out += '\n';
      i = at - 1;
      continue;
    }
    if (ch === '<' && command[i + 1] === '<') {
      if (command[i + 2] === '<') { out += '<<<'; i += 2; continue; }
      const m = DELIMITER.exec(command.slice(i, i + OPERATOR_LOOKAHEAD));
      const line = command.slice(command.lastIndexOf('\n', i) + 1, i);
      if (!m || /(?:^|\s)#|\(\(|\$\[|\$\{[^}]*$/.test(line)) return whole;
      const quoted = m[2] ?? m[3] ?? m[4];
      pending.push({ tabs: m[1] === '-', word: quoted ?? m[5], index: bodies.length });
      out += `<<< ${BODY_MARK}${bodies.length} `;
      bodies.push({ body: '', expands: quoted === undefined });
      i += m[0].length - 1;
      continue;
    }
    out += ch;
  }
  return pending.length ? whole : { text: out, bodies };
}

const MESSAGE = /"\$\(cat <<-?[ \t]*'([A-Za-z0-9_]+)'\n([\s\S]*?)\n[ \t]*\1\n\s*\)"/;
/** Text in which every quote closes and nothing is escaped, expanded, commented or defined. */
const PLAIN_BEFORE = /^(?:[^'"\\#`(){}$]|"[^"\\$`]*"|'[^']*')*$/;
const TAKES_MESSAGE = /^\s*(?:git\s+(?:commit|tag)|gh\s+(?:pr|issue|release))\s(?:[^'"]|"[^"]*"|'[^']*')*$/;
const MAX_MESSAGES = 8;

/**
 * The command without the messages of `git commit -m "$(cat <<'EOF' … )"` and its `gh` forms: text
 * git and GitHub store and nobody runs, where an apostrophe or a path would be read as shell. Taken
 * out only where the words before it leave no doubt that the shell reads the quotes the same way.
 */
export function withoutMessages(command) {
  let done = '';
  let rest = command;
  for (let i = 0; i < MAX_MESSAGES; i += 1) {
    const m = MESSAGE.exec(rest);
    if (!m) break;
    const before = done + rest.slice(0, m.index);
    if (!PLAIN_BEFORE.test(before) || !TAKES_MESSAGE.test(before.split(/&&|\|\||[;|&\n]/).pop())) break;
    done = `${before}"message"`;
    rest = rest.slice(m.index + m[0].length);
  }
  return done + rest;
}
