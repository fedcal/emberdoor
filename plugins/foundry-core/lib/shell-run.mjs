/**
 * What a shell line ran, in order: verification commands by kind, and file writes (ROADMAP M94).
 * Node standard library only.
 */
import path from 'node:path';
import { tokenize, parse, writeTargets, toPosix, isAbsolute, CD, IN_PLACE, QUOTED_GT } from './switchboard-write.mjs';
import { loadStacks } from './stack-data.mjs';
import { classify, headOf, COMPOUND } from './shell-classify.mjs';
import { ignoredTarget, opaqueWrite, powershellTarget, hasExtension, NOT_FILES, REMOVERS, UNKNOWN_FILE } from './shell-edits.mjs';

const MAX_COMMAND = 500;

// Commands that change what a later word means or what the line's exit status is.
const REWIRES = new Set(['trap', 'alias', 'unalias', 'eval', 'source', '.', 'shopt', 'enable', 'hash', 'exit', 'return']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh']);

/** `source .venv/bin/activate`: sourcing a virtual environment of the project is how its tools are reached. */
const activates = (sg) => (sg.name === 'source' || sg.name === '.') && sg.args.length === 1
  && /^(?:\.\/)?(?:[\w.-]+\/)?\.?venv\/(?:bin|Scripts)\/activate(?:\.(?:sh|fish|csh|ps1))?$/.test(toPosix(sg.args[0]));

/**
 * What in a shell line the tokenizer cannot see through: a comment, a here-document, a
 * substitution, a subshell or a function. One pass, no backtracking. null when the line has none.
 */
function lineHazard(line) {
  let quote = null;
  let wordStart = true;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === '\\' && quote === '"') i += 1;
      else if (ch === quote) quote = null;
      wordStart = false;
      continue;
    }
    if (ch === '\\') { i += 1; wordStart = false; continue; }
    if (ch === '"' || ch === "'") { quote = ch; wordStart = false; continue; }
    if (ch === '#' && wordStart) return 'a comment';
    if (ch === '<' && line[i + 1] === '<') return 'a here-document';
    if (ch === '`' || (ch === '$' && line[i + 1] === '(')) return 'a command substitution';
    if (ch === '(' || ch === ')') return 'a subshell or a function';
    wordStart = /\s/.test(ch) || ch === ';' || ch === '&' || ch === '|';
  }
  return quote ? 'an unterminated quote' : null;
}

const SECRET_OPTION = /^(--?[\w.-]*(?:key|token|passw(?:or)?d|secret|credential|auth)[\w.-]*)=(.+)$/i;
/** A command as a receipt shows it: no leading NAME=value, no secret-looking option value, one line. */
function shownCommand(ws) {
  let k = 0;
  while (k < ws.length - 1 && /^[A-Za-z_]\w*=/.test(ws[k])) k += 1;
  const out = [];
  for (let i = k; i < ws.length; i += 1) {
    const m = SECRET_OPTION.exec(ws[i]);
    if (m) { out.push(`${m[1]}=***`); continue; }
    out.push(ws[i]);
    if (/^--?[\w.-]*(?:key|token|passw(?:or)?d|secret|credential)[\w.-]*$/i.test(ws[i]) && i + 1 < ws.length) { out.push('***'); i += 1; }
  }
  // eslint-disable-next-line no-control-regex
  return out.join(' ').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').slice(0, MAX_COMMAND);
}

const SAFE_AFTER = new Set(['&&']);

/**
 * What a shell line ran, in order.
 *
 * @returns {Array<{type:'verify', kind:string, runner:string|null, command:string, masked:boolean, maskedBy:string|null}
 *                 |{type:'write', file:string}>}
 * `masked`: the line's exit code does not prove this command's — it is piped into another
 * command without `pipefail`, followed by `;`, `||` or a newline without `set -e`, or sent to the
 * background. A write in the same pipeline as a verification command is that command's output
 * (a log, a report), not an edit.
 */

export function commandEvents(line, { data = loadStacks(), profiles = null, checks = null, root = null, depth = 0 } = {}) {
  let tokenised;
  try { tokenised = tokenize(String(line ?? '')); } catch { return []; }
  const { segments, meta } = tokenised;
  const heads = segments.map((ws) => headOf(ws));
  const segs = segments.map((ws, k) => ({ ...parse(ws), raw: heads[k].raw }));
  // Default deny: unless the line is plain commands, nothing in it has a visible exit status.
  const opaque = lineHazard(String(line ?? '')) !== null || heads.some((h) => h.compound)
    || segs.some((sg) => (REWIRES.has(sg.name) && !activates(sg)) || COMPOUND.has(sg.name)) || meta.some((m) => m.pre || m.end === '(' || m.end === ')' || m.end === '`');
  const inside = (t) => !root || (isAbsolute(t) ? `${toPosix(t)}/`.startsWith(`${toPosix(root).replace(/\/+$/, '')}/`) : !/^\.\.(?:\/|$)/.test(path.posix.normalize(t)));
  let elsewhere = false;
  const state = { cwd: '' };
  const here = (t) => (state.cwd && !isAbsolute(t) ? path.posix.join(state.cwd, t) : t);
  let pipefail = false;
  let errexit = false;
  const events = [];
  for (let i = 0; i < segs.length;) {
    let end = i;
    while (end < segs.length - 1 && meta[end].end === '|') end += 1;
    const verifies = [];
    const written = []; // every file the pipeline wrote; UNKNOWN_FILE for one not known
    for (let j = i; j <= end; j += 1) {
      const seg = segs[j];
      if (seg.name === 'set') {
        for (let a = 0; a < seg.args.length; a += 1) {
          const t = seg.args[a];
          if (/^-[A-Za-z]*e/.test(t)) errexit = true;
          else if (/^\+[A-Za-z]*e/.test(t)) errexit = false;
          if (/^[-+][A-Za-z]*o$/.test(t)) { // `-o pipefail`, `-euo pipefail`
            if (seg.args[a + 1] === 'pipefail') pipefail = t[0] === '-';
            if (seg.args[a + 1] === 'errexit') errexit = t[0] === '-';
            a += 1;
          }
        }
      }
      // `bash -c "npm test"`: the argument is a line of its own.
      if (SHELLS.has(seg.name) && depth < 2) {
        const at = seg.args.findIndex((a) => /^-[A-Za-z]*c$/.test(a));
        if (at >= 0 && typeof seg.args[at + 1] === 'string') {
          for (const e of commandEvents(seg.args[at + 1].replace(new RegExp(QUOTED_GT, 'g'), '>'), { data, profiles, checks, root, depth: depth + 1 })) {
            if (e.type === 'verify') verifies.push({ kind: e.kind, runner: e.runner, at: j, hidden: e.masked ? e.maskedBy : null, command: e.command });
            else written.push(e.file ?? UNKNOWN_FILE);
          }
          continue;
        }
      }
      const v = classify(seg, data, profiles, checks);
      if (v) {
        // A run pointed at another directory says nothing about this project.
        const away = seg.args.some((a, n) => {
          const m = /^(?:--prefix|--cwd|--dir|--directory|--project-dir|--manifest-path|-C)(?:=(.*))?$/.exec(a);
          const value = m ? m[1] ?? seg.args[n + 1] : null;
          return typeof value === 'string' && !inside(value);
        });
        verifies.push({ ...v, at: j, hidden: v.neutral ? 'neutral' : away ? 'elsewhere' : null, command: shownCommand(segments[j]), rewrites: !v.neutral && opaqueWrite(seg, data) });
        continue;
      }
      // Enough of `cd` to name the file of `Set-Location src; Set-Content a.ps1 …`.
      if (CD.has(seg.name) && seg.operands.length === 1 && !inside(here(toPosix(seg.operands[0])))) elsewhere = true;
      if (CD.has(seg.name) && seg.operands.length === 1 && !/[$()`*?~-]/.test(seg.operands[0][0] ?? '$')) {
        const to = toPosix(seg.operands[0]);
        state.cwd = isAbsolute(to) ? to : path.posix.join(state.cwd, to);
        continue;
      }
      const ps = powershellTarget(seg);
      if (ps !== undefined) {
        written.push(ps === UNKNOWN_FILE ? UNKNOWN_FILE : here(toPosix(ps)));
        for (const t of seg.found) if (t) written.push(here(toPosix(t)));
        continue;
      }
      if (opaqueWrite(seg, data)) { written.push(UNKNOWN_FILE); continue; }
      let targets = [];
      try { targets = writeTargets(seg, state); } catch { targets = []; }
      let files = NOT_FILES.has(seg.name) ? seg.found : targets.map(([t]) => String(t ?? ''));
      // Removing a directory, or switching a branch, edits no file by name.
      const branchy = seg.name === 'git' && !seg.args.includes('--') && ['checkout', 'switch', 'reset', 'clean'].includes(seg.operands[0]);
      if (REMOVERS.has(seg.name) || branchy) files = files.filter((t) => hasExtension(t) || seg.found.includes(t));
      if (IN_PLACE.has(seg.name)) {
        // The script of `sed -i 's/a/b/' file` is an operand too, and not a file.
        const at = seg.args.findIndex((a) => /^-[A-Za-z]*[ef]$/.test(a) || a === '--expression' || a === '--file');
        const script = at >= 0 ? seg.args[at + 1] : seg.operands[0];
        files = files.filter((t) => t !== script);
      }
      for (const t of files) if (t) written.push(here(toPosix(t)));
    }
    if (verifies.length) {
      // Why the line's exit status is not this command's: null when it is.
      let hidden = opaque ? 'construct' : elsewhere ? 'elsewhere' : meta[segs.length - 1].end === '&' ? 'background' : null;
      // Before it: only commands joined by `&&`, `;` or a newline. After `a || b`, b may never run.
      for (let k = 0; k < i && !hidden; k += 1) if (!['&&', ';', '\n'].includes(meta[k].end)) hidden = 'list';
      if (!hidden && end > i && !pipefail && verifies.some((v) => v.at < end)) hidden = 'list';
      for (let j = end; j < segs.length - 1 && !hidden; j += 1) {
        const sep = meta[j].end;
        if (SAFE_AFTER.has(sep) || (sep === '|' && j > end && pipefail)) continue;
        if ((sep === ';' || sep === '\n') && errexit) continue;
        hidden = 'list';
      }
      // `eslint --fix` is a lint run and an edit: the edit comes first, so an earlier test run is stale.
      if (verifies.some((v) => v.rewrites)) events.push({ type: 'write', file: null });
      for (const v of verifies) {
        const by = v.hidden ?? hidden;
        events.push({ type: 'verify', kind: v.kind, runner: v.runner, command: v.command, masked: by !== null, maskedBy: by });
      }
    } else {
      const seen = new Set();
      for (const w of written) {
        const file = w === UNKNOWN_FILE ? null : path.posix.normalize(w);
        if (seen.has(file) || (file !== null && ignoredTarget(file, root, data))) continue;
        seen.add(file);
        events.push({ type: 'write', file });
      }
    }
    i = end + 1;
  }
  return events;
}
