/**
 * PowerShell twins of guard-bash's rules (ROADMAP M05).
 *
 * guard-bash reads `tool_name` and, for the `PowerShell` tool, runs each rule's Bash test AND its
 * PowerShell twin from this table. Both run because PowerShell 7 on Linux and macOS resolves
 * `rm`, `git` and `curl` to the native programs, so a Bash spelling typed into PowerShell can
 * still do exactly what the Bash rule was written against.
 *
 * The keys are guard-bash's rule ids, so one override in `.emberdoor/overrides.json` covers an
 * action whichever shell runs it: an override is a decision about the action, not the shell.
 * `test/powershell-gate.test.mjs` fails when a Bash rule has no twin here.
 *
 * What PowerShell changes, and what each twin therefore has to survive:
 *  - cmdlets, aliases and parameters are case-insensitive, and a parameter may be shortened to
 *    any unambiguous prefix (`-Rec`, `-Fo`) or given an explicit value (`-Recurse:$true`);
 *  - the escape character is the backtick (`` Remove-It`em `` is `Remove-Item`), and a backtick at
 *    the end of a line continues it; backslash is a path separator, never an escape;
 *  - an en dash or em dash works as a parameter prefix;
 *  - `(…)` runs a command wherever it appears, and so does `$(…)`, even inside double quotes;
 *  - `;`, a newline, `&&`, `||` and a trailing `&` all end a statement, so every statement is
 *    judged on its own (`lib/pwsh-scan.mjs` splits them, respecting quotes and here-strings);
 *  - `-EncodedCommand` hides a whole command in base64, and `Start-Process pwsh` hides one in
 *    an argument list. `normalisePwsh` decodes and appends both, so every rule, Bash or twin,
 *    reads what would really run. A payload that cannot be read is denied, never allowed.
 *
 * Out of reach for any text match, and not claimed: a command name built at run time
 * (`& $c`, `Set-Alias`, string concatenation, `Invoke-Command -ScriptBlock $sb`), a script file
 * run by path, and anything a profile or module defines.
 *
 * Node standard library only. Nothing here reads the disk or the environment.
 */

import { step } from './judge-budget.mjs';
import {
  scanPwsh, naiveStages, stripBackticks, SMART_QUOTE, encodedFlag, decodeEncodedCommand,
} from './pwsh-scan.mjs';

/** How deep an encoded command or a `Start-Process` argument list is unwrapped before giving up. */
const MAX_DEPTH = 4;

/** The token-level spellings that change the text but not the command PowerShell runs. */
function normaliseOnce(cmd, smartQuotes = true) {
  return stripBackticks(String(cmd), { smartQuotes })
    .replace(/[–—―]/g, '-')        // en dash, em dash, horizontal bar as `-`
    .replace(/\r\n?/g, '\n')
    .replace(/(^|\s)--%(?=\s|$)/g, '$1')          // stop-parsing token: arguments follow verbatim
    // Native programs resolve case-insensitively on Windows and may carry `.exe`; the Bash rules
    // match the lowercase bare name, so give it to them.
    .replace(/(^|[\s;|&({'"])(git|rm|chmod|curl|wget|bfg|sh|bash)(?:\.exe)?(?=[\s'")]|$)/gi,
      (_m, lead, name) => lead + name.toLowerCase());
}

/**
 * Tokens of a stage, broken at whitespace and at `( ) { } =` so that a command glued to
 * punctuation (`&{pwsh …}`, `if(1){Remove-Item …}`, `$r=pwsh …`) is still a token of its own;
 * and the same tokens with the remaining punctuation peeled off.
 */
// An `=` is a break only when a word follows it, so base64 padding (`…AA==`) stays attached.
const rawTokens = (stage) => stage.split(/[\s(){}]+|=(?=[\w$&(@[-])/).filter(Boolean);
const peel = (t) => t.replace(/^[&.$@({'"]+|[)}'";,]+$/g, '');
const words = (stage) => rawTokens(stage).map(peel).filter(Boolean);

const memo = { key: null, value: null };

/**
 * Every statement visible in `cmd`, each an array of stage texts: the quote-aware split under
 * both readings of typographic quotes, the body of every quoted string (it may be handed to
 * `-Command`, `cmd /c` or `Invoke-Expression`), and the quote-blind split when the text does not
 * scan. More views can only add a finding.
 */
function statementsOf(cmd, depth = 0) {
  if (depth === 0 && memo.key === cmd) return memo.value;
  const readings = [scanPwsh(cmd)];
  if (SMART_QUOTE.test(cmd)) readings.push(scanPwsh(cmd, { smartQuotes: false }));
  const out = [];
  for (const r of readings) {
    out.push(...r.statements.map((st) => st.map((s) => s.raw)));
    if (!r.ok) out.push(...naiveStages(cmd).map((s) => [s.raw]));
    if (depth < MAX_DEPTH) for (const s of r.strings) out.push(...statementsOf(s.body, depth + 1));
  }
  if (depth === 0) Object.assign(memo, { key: cmd, value: out });
  return out;
}

const allStages = (cmd) => statementsOf(cmd).flat();

// ---------------------------------------------------------------------------------------------
// Hidden commands: -EncodedCommand and Start-Process of a shell.

const SHELL = /^(?:.*[\\/])?(?:pwsh|powershell)(?:\.exe)?$/i;
const ANY_SHELL = /^(?:.*[\\/])?(?:pwsh|powershell|cmd)(?:\.exe)?$/i;
const START_PROCESS = /^(?:[\w.]+\\)?(?:start-process|saps|start)$/i;
const stripQuotes = (t) => t.replace(/^[&.('"]+|[)'";,]+$/g, '');
// After `-Command`, `-File` or `-CommandWithArgs` the rest is the command or the script's own
// arguments, so a `-e` there (`pwsh -Command "docker run -e A=1 img"`) is not the shell's flag.
const ENDS_SHELL_PARAMS = /^[-/](?:c|comm|comma|comman|command|f|fi|fil|file|cwa|commandwithargs)$/i;

/**
 * Each `-EncodedCommand` payload in one stage: `{ text }` when it decodes, `{ text: null }` when
 * it does not. A variable, an expression or a missing value is undecodable.
 */
function encodedPayloads(stage) {
  step(stage.length);
  const tokens = rawTokens(stage);
  const found = [];
  let inShell = false;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = stripQuotes(tokens[i]);
    if (SHELL.test(token)) { inShell = true; continue; }
    if (!inShell) continue;
    if (ENDS_SHELL_PARAMS.test(token)) { inShell = false; continue; }
    const flag = encodedFlag(token);
    if (!flag) continue;
    const payload = stripQuotes(flag.inlineValue ?? tokens[i + 1] ?? '');
    const literal = payload && !/[$()@{}]/.test(payload);
    found.push({ text: literal ? decodeEncodedCommand(payload) : null });
  }
  return found;
}

/** `Start-Process pwsh|powershell|cmd …`: the child's command line, argument list flattened. */
function startProcessLine(stage) {
  step(stage.length);
  const tokens = rawTokens(stage);
  const at = tokens.findIndex((t) => START_PROCESS.test(peel(t)));
  if (at < 0) return null;
  const shellAt = tokens.findIndex((t, i) => i > at && ANY_SHELL.test(stripQuotes(t)));
  if (shellAt < 0) return null;
  const isListParam = (t) => /^-(?:a|ar|arg|args|argu\w*)$/i.test(t);
  const rest = tokens.slice(shellAt + 1).filter((t) => !isListParam(t)).join(' ')
    .replace(/[,'"]/g, ' ').replace(/\s+/g, ' ').trim();
  return `${stripQuotes(tokens[shellAt])} ${rest}`.trim();
}

/** Decoded payloads and child command lines in `cmd`, recursively; `opaque` when any is unreadable. */
function hiddenCommands(cmd, depth = 0) {
  const found = [];
  let opaque = false;
  for (const stage of allStages(cmd)) {
    const inner = [];
    for (const p of encodedPayloads(stage)) {
      if (p.text === null) opaque = true;
      else inner.push(normaliseOnce(p.text));
    }
    const child = startProcessLine(stage);
    if (child) inner.push(child);
    for (const text of inner) {
      if (depth >= MAX_DEPTH) { opaque = true; continue; }
      found.push(text);
      const deeper = hiddenCommands(text, depth + 1);
      found.push(...deeper.found);
      opaque ||= deeper.opaque;
    }
  }
  return { found: [...new Set(found)], opaque };
}

/**
 * Undo the spellings that change the text but not the command PowerShell runs, then append, one
 * per line, every command hidden in an encoded payload or a `Start-Process` argument list, so the
 * Bash rules and the twins judge those too.
 */
export function normalisePwsh(cmd) {
  const base = normaliseOnce(cmd);
  const readings = SMART_QUOTE.test(String(cmd)) ? [base, normaliseOnce(cmd, false)] : [base];
  const hidden = readings.flatMap((r) => hiddenCommands(r).found);
  return [...new Set([...readings, ...hidden])].join('\n');
}

// ---------------------------------------------------------------------------------------------
// rm-recursive-force

/** A parameter token is `-<prefix of name>` with an optional `:$true` / `:$false` value. */
function paramSet(token, name, minPrefix) {
  const m = /^-([a-z]+)(?::\$?(true|false|1|0))?$/i.exec(token);
  if (!m) return false;
  const given = m[1].toLowerCase();
  if (given.length < minPrefix || !name.startsWith(given)) return false;
  return m[2] === undefined || /^(true|1)$/i.test(m[2]);
}

// Remove-Item and every built-in alias of it, optionally module-qualified.
const REMOVE_ITEM = /^(?:[\w.]+\\)?(?:remove-item|ri|rm|rmdir|rd|del|erase)$/i;
// `-r` is unambiguous on Remove-Item (only -Recurse starts with r); `-f` is not (-Filter), so
// -Force needs at least `-fo`, and a bare `-f` is a parameter-binding error, not a delete.
const isRecurse = (t) => paramSet(t, 'recurse', 1);
const isForce = (t) => paramSet(t, 'force', 2);
// `@name` splats a hashtable or array of parameters; `@(` and `@{` are literals, not splats.
const SPLAT = /^[({]*@[A-Za-z_?][\w:]*[)};,]*$/;

/** Each Remove-Item invocation: its parameter tokens, whether it splats, and its pipeline position. */
function removeItemCalls(cmd) {
  // One right-to-left pass per stage: what follows each Remove-Item is summarised as it is
  // walked, instead of re-slicing the rest of the stage for every Remove-Item token. The old
  // form was quadratic in `rm rm rm ...` (15 s on 99 kB, past the 15 s hook timeout; appsec
  // review of 0873b87). Each call reports what any parameter after it sets, as before.
  const calls = [];
  for (const statement of statementsOf(cmd)) {
    statement.forEach((stage, position) => {
      step(stage.length);
      const raw = rawTokens(stage);
      let recurse = false;
      let force = false;
      let splat = false;
      for (let i = raw.length - 1; i >= 0; i -= 1) {
        const tok = peel(raw[i]);
        if (REMOVE_ITEM.test(tok)) calls.push({ recurse, force, splat, piped: position > 0 });
        if (tok.startsWith('-')) {
          recurse = recurse || isRecurse(tok);
          force = force || isForce(tok);
        }
        splat = splat || SPLAT.test(raw[i]);
      }
    });
  }
  return calls;
}

/** cmd.exe's own recursive quiet delete, reachable from PowerShell through `cmd /c`. */
function cmdExeRecursiveQuiet(cmd) {
  return allStages(cmd).some((stage) => {
    step(stage.length);
    const tokens = words(stage).map((t) => t.toLowerCase());
    // Right to left, remembering which switches follow: linear, where slicing the rest of the
    // stage for every token was quadratic in `rd rd rd ...`.
    let s = false;
    let q = false;
    let f = false;
    for (let i = tokens.length - 1; i >= 0; i -= 1) {
      const tok = tokens[i];
      if ((tok === 'rd' || tok === 'rmdir') && s && q) return true;
      if ((tok === 'del' || tok === 'erase') && s && (q || f)) return true;
      s = s || tok === '/s';
      q = q || tok === '/q';
      f = f || tok === '/f';
    }
    return false;
  });
}

/** The argument text of a call whose `(` is at `open`, up to its matching `)` or the end. */
function callArgs(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '(') depth += 1;
    if (text[i] === ')' && --depth === 0) return text.slice(open + 1, i);
  }
  return text.slice(open + 1);
}

/** A top-level comma: the call has a second argument. */
function hasSecondArg(args) {
  let depth = 0;
  for (const ch of args) {
    if ('([{'.includes(ch)) depth += 1;
    if (')]}'.includes(ch)) depth -= 1;
    if (ch === ',' && depth === 0) return true;
  }
  return false;
}

// `[IO.Directory]::Delete(path, recursive)` with any second argument, `DirectoryInfo.Delete(…)`
// with any argument other than a literal false (`FileInfo.Delete()` takes none), and the
// VisualBasic `DeleteDirectory(…, DeleteAllContents)`.
const DIRECTORY_DELETE = /\[(?:system\.)?io\.directory\]\s*::\s*delete\s*\(/gi;
const INSTANCE_DELETE = /\.delete\s*\(\s*(?!\)|\$false\s*\)|0\s*\))/i;
const VB_DELETE_ALL = /deletedirectory\s*\([^\n]*deleteallcontents/i;

// The longest argument list read for one .NET Delete( call. Every call used to be read to its
// closing parenthesis, so 3000 unclosed `[System.IO.Directory]::Delete(` re-read the rest of the
// command each time: quadratic, 1.7 s on 99 kB (appsec review of 0873b87). A call whose arguments
// run past this bound cannot be judged, so it is treated as the recursive delete (fail closed).
const MAX_CALL_ARGS = 4096;

function dotnetRecursiveDelete(cmd) {
  for (const m of cmd.matchAll(DIRECTORY_DELETE)) {
    step(MAX_CALL_ARGS);
    const open = m.index + m[0].length - 1;
    const args = callArgs(cmd.slice(0, open + MAX_CALL_ARGS + 2), open);
    if (args.length >= MAX_CALL_ARGS || hasSecondArg(args)) return true;
  }
  return INSTANCE_DELETE.test(cmd) || VB_DELETE_ALL.test(cmd);
}

// ---------------------------------------------------------------------------------------------
// curl-pipe-shell

// A download, by cmdlet, alias, native program or .NET client.
const DOWNLOAD = /(?<![\w-])(?:invoke-webrequest|iwr|invoke-restmethod|irm|curl|wget|start-bitstransfer)(?![\w-])|\.download(?:string|data|file)\s*\(|net\.webclient|net\.http\.httpclient|\bhttpclient\b/i;
// Something that runs text as code: the evaluator cmdlet, a script block built from text, or a
// pipe into a shell that reads its script from stdin.
const EVALUATOR = /(?<![\w-])(?:invoke-expression|iex)(?![\w-])|\[scriptblock\]::create|\|\s*&?\s*(?:powershell|pwsh)(?:\.exe)?(?![\w-])|\|\s*(?:sudo\s+)?(?:ba|z|k|da)?sh(?![\w-])/i;

// ---------------------------------------------------------------------------------------------
// chmod-777

// Write access for everyone: the Windows spelling of `chmod 777`.
const WORLD = String.raw`(?:everyone|\*s-1-1-0|\*s-1-5-11|\*s-1-5-32-545|users|authenticated users)`;
const ICACLS_GRANT = new RegExp(String.raw`\/grant(?::r)?\s+["']?${WORLD}:([^\s"']+)`, 'gi');
const WRITE_RIGHTS = new Set(['f', 'm', 'w', 'wd', 'ad', 'wdac', 'wo', 'ga', 'gw', 'de']);
const ACL_RULE = new RegExp(String.raw`filesystemaccessrule\s*\(\s*["']${WORLD}["']\s*,\s*["']?(?:fullcontrol|modify|write)`, 'i');

function worldWritable(cmd) {
  if (ACL_RULE.test(cmd)) return true;
  if (!/\bicacls\b/i.test(cmd)) return false;
  for (const m of cmd.matchAll(ICACLS_GRANT)) {
    const rights = m[1].replace(/\((?:oi|ci|io|np|i)\)/gi, '').replace(/[()]/g, ',').split(',').map((r) => r.trim().toLowerCase());
    if (rights.some((r) => WRITE_RIGHTS.has(r))) return true;
  }
  return false;
}

/**
 * PowerShell twin per guard-bash rule id, each taking the text `normalisePwsh` returns. The git
 * rules and the SQL rule need nothing PowerShell-specific beyond normalisation: git's own parser
 * is the same under every shell, and SQL text is SQL text. Their twin is the Bash rule itself,
 * which guard-bash already runs on the normalised PowerShell text (hidden commands included);
 * they are listed so that a missing twin is a visible absence and not an accident.
 *
 * `rm-recursive-force` is conservative where it cannot see: a Remove-Item that splats its
 * parameters (`Remove-Item @p`) or receives piped input with -Force (`gci -Recurse | ri -Fo`)
 * counts as a recursive forced delete. `curl-pipe-shell` also owns code nobody can read: an
 * `-EncodedCommand` payload that does not decode, or nests deeper than MAX_DEPTH.
 */
export const PWSH_TWINS = {
  'rm-recursive-force': (cmd) =>
    removeItemCalls(cmd).some((c) => (c.recurse && c.force) || c.splat || (c.piped && c.force))
    || cmdExeRecursiveQuiet(cmd)
    || dotnetRecursiveDelete(cmd),
  // The Bash test of emberdoor-config-write already names the PowerShell cmdlets that write a file.
  'emberdoor-config-write': () => false,
  'git-push-force': () => false,
  'git-reset-hard-remote': () => false,
  'git-clean-force': () => false,
  'db-drop': () => false,
  'chmod-777': worldWritable,
  'curl-pipe-shell': (cmd) => (DOWNLOAD.test(cmd) && EVALUATOR.test(cmd)) || hiddenCommands(cmd).opaque,
  'history-rewrite': () => false,
};

// Reading or printing a destructive command is not running one. Every stage of every statement
// must be one of these, nothing may sit in unquoted parentheses (which run a command), and no
// `$(` may sit outside single quotes (which is the only quoting that keeps it literal).
const PWSH_MENTIONS_ONLY = /^\s*(?:select-string|sls|get-content|gc|cat|type|more|write-output|write-host|echo|findstr(?:\.exe)?|rg|grep|git\s+(?:grep|log|show|commit|tag)|gh\s+(?:issue|pr))(?![\w-])/i;

/**
 * True only when the command provably runs nothing but readers and printers. Anything the
 * scanner is unsure of (an unclosed quote, a typographic quote, a comment, `--%`, `${…}`) is
 * not exempt.
 */
export function isPwshMentionOnly(cmd) {
  const text = String(cmd);
  if (SMART_QUOTE.test(text)) return false;
  const { statements, ok } = scanPwsh(text);
  if (!ok) return false;
  const stages = statements.flat().filter((s) => s.masked.trim());
  if (stages.length === 0) return false;
  if (stages.some((s) => /[()]/.test(s.masked) || /\$\(/.test(s.expand))) return false;
  // Constructs the scanner does not model, where a quote may not be a quote: refuse.
  if (stages.some((s) => /#|--%|\$\{/.test(s.masked))) return false;
  return stages.every((s) => PWSH_MENTIONS_ONLY.test(s.masked));
}
