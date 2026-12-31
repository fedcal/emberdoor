/**
 * Search in the transcripts of this project's own sessions (ROADMAP M102, decision D74).
 *
 * Claude Code keeps them in `<Claude folder>/projects/<project>/<session>.jsonl`. They hold everything the
 * person typed, so nothing of them is copied into the project: the index is in the person's Claude folder too,
 * `emberdoor/recall/<project>/`, readable by its owner only. It holds, for each message, its place in the
 * file and its words, taken after recognised secrets were removed. An excerpt is read from the
 * transcript itself and redacted again before it is shown.
 *
 * What is searched: what the person wrote and what the model answered, in this project's folder. Not the results of
 * tools, not what a `!` command printed, not the transcripts of subagents, not what was said with the session moved to
 * another folder. No network, no model, Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { keyFolder } from '../corrections-key.mjs';
import { cutSafe, flatten, redactString } from '../diagnose-redact.mjs';
import { ignoreFolder } from '../fact-cache.mjs';
import { readSince } from '../orchestration/run.mjs';
import { readInside, safeWrite } from '../safe-write.mjs';

const FORMAT = 3;
const MAX_MESSAGE = 20_000;
/** Larger than the limit of the hooks, which have to answer at once: the longest session is the one most worth searching. */
const MAX_SESSION_BYTES = 1024 * 1024 * 1024;
const EXCERPT = 240;
const SESSION_FILE = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}\.jsonl$/;

const real = (p) => { try { return fs.realpathSync.native(p); } catch { return null; } };
const slugOf = (root) => root.replace(/[^A-Za-z0-9]/g, '-');
/** Throws when this account has no home folder. */
const places = (root) => { const own = keyFolder(); return { transcripts: path.join(path.dirname(own), 'projects', slugOf(root)), own, index: path.join(own, 'recall', slugOf(root)) }; };

export const wordsOf = (text) => [...new Set((String(text).normalize('NFC').toLowerCase().match(/[\p{L}\p{N}_][\p{L}\p{N}_.-]*/gu) ?? []).map((w) => w.replace(/[.-]+$/, '')).filter((w) => w.length > 1))];

/**
 * What Claude Code puts into a message of the person: notes, commands run with `!` and what they printed. The output
 * can hold any text, also a closing tag, so nothing after the start of it counts as typed.
 */
const NOT_TYPED = /<(?:bash-input|bash-stdout|bash-stderr|local-command-stdout|local-command-stderr)>[\s\S]*$|<(system-reminder|task-notification)>[\s\S]*?(?:<\/\1>|$)/g;
const DAY_AND_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

/** What a person or the model wrote in this record, or ''. */
function textOf(r) {
  if ((r.type !== 'user' && r.type !== 'assistant') || r.isMeta || r.isCompactSummary || r.origin?.kind === 'task-notification') return '';
  const c = r.message?.content;
  const text = typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b?.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n') : '';
  return text.replace(NOT_TYPED, ' ').slice(0, MAX_MESSAGE).trim();
}

const clean = (text) => flatten(redactString(text));

/** The index of one transcript brought up to date, or null when it cannot be read. `here`: any of it was said in this project. */
function indexed(place, name, root) {
  const file = path.join(place.transcripts, name);
  const kept = path.join(place.index, `${name.slice(0, -6)}.json`);
  let st;
  try { st = fs.statSync(file); } catch { return null; }
  let known = null;
  try { known = JSON.parse(readInside(place.own, kept) ?? 'null'); } catch { /* made again */ }
  if (known?.format !== FORMAT || known.ino !== st.ino || known.offset > st.size) known = { format: FORMAT, ino: st.ino, offset: 0, line: 0, inside: false, here: false, messages: [] };
  if (known.offset === st.size) return known;
  const next = { ...known, messages: [...known.messages] };
  const seen = new Map();
  const within = (cwd) => {
    if (!seen.has(cwd)) { const rel = path.relative(root, real(cwd) ?? cwd); seen.set(cwd, rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel)); }
    return seen.get(cwd);
  };
  const offset = readSince(file, known.offset, (r, at) => {
    // Two folders can have one name in `projects`, and a session can move: each message counts where it was said.
    // One that names no folder is where the one before it was, and nowhere before the first.
    if (typeof r.cwd === 'string') next.inside = within(r.cwd);
    next.here ||= next.inside;
    const text = next.inside ? textOf(r) : '';
    // [line, first byte, bytes, who, when, words]
    if (text) next.messages.push([known.line + at.line, at.from, at.bytes, r.type === 'user' ? 'you' : 'model', DAY_AND_TIME.exec(r.timestamp ?? '')?.[0] ?? '', ` ${wordsOf(clean(text)).join(' ')} `]);
  }, (lines) => { next.line = known.line + lines; }, MAX_SESSION_BYTES);
  if (offset === null) return null;
  const result = { ...next, offset };
  if (offset !== known.offset) {
    ignoreFolder(place.own, place.own);
    fs.mkdirSync(place.index, { recursive: true, mode: 0o700 });
    safeWrite(place.own, kept, JSON.stringify(result), { mode: 0o600 });
    // One made by an earlier version may be open to others, and its file names are session ids.
    for (const dir of [path.dirname(place.index), place.index]) if (fs.statSync(dir).mode & 0o077) fs.chmodSync(dir, 0o700);
  }
  return result;
}

/** Remove the index of this project. Returns whether there was one. */
export function forgetTranscripts(root) {
  let place;
  try { place = places(root); } catch { return false; }
  if (!fs.existsSync(place.index)) return false;
  fs.rmSync(place.index, { recursive: true, force: true });
  return true;
}

function recordAt(file, from, bytes) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(bytes);
    fs.readSync(fd, buf, 0, bytes, from);
    return JSON.parse(buf.toString('utf8'));
  } catch { return null; } finally { if (fd !== undefined) fs.closeSync(fd); }
}

function around(text, terms) {
  const low = text.toLowerCase();
  const at = Math.max(0, Math.min(...terms.map((t) => low.indexOf(t)).filter((i) => i >= 0), text.length) - 60);
  return `${at > 0 && at < text.length ? '...' : ''}${cutSafe(at < text.length ? text.slice(at) : text, EXCERPT)}`;
}

/** `{ hits, sessions, notRead }`, newest first; `matches(words, time)` decides. null when there is no transcript at all. */
export function searchTranscripts(root, { terms, matches, limit }) {
  const place = places(root);
  let names;
  try { names = fs.readdirSync(place.transcripts).filter((n) => SESSION_FILE.test(n)); } catch { return null; }
  if (!names.length) return null;
  const read = names.map((name) => ({ name, index: indexed(place, name, real(root) ?? root) }));
  const found = read.filter((x) => x.index && x.index.here).flatMap(({ name, index }) => index.messages.filter((m) => matches(m[5], m[4])).map((m) => ({ name, m })));
  const hits = found.sort((a, b) => b.m[4].localeCompare(a.m[4])).slice(0, limit).map(({ name, m: [line, from, bytes, who, time] }) => {
    const r = recordAt(path.join(place.transcripts, name), from, bytes);
    return { where: `${name.slice(0, -6)}:${line}`, time, kind: who, text: around(r ? clean(textOf(r)) : '(the transcript changed since)', terms) };
  });
  return { hits, total: found.length, sessions: read.filter((x) => x.index && x.index.here).length, notRead: read.filter((x) => !x.index).map((x) => x.name.slice(0, -6)) };
}

/** The messages around `line` of one session, each redacted and cut, or null. */
export function readAround(root, session, line, around_) {
  const place = places(root);
  const name = `${session}.jsonl`;
  const index = SESSION_FILE.test(name) ? indexed(place, name, real(root) ?? root) : null;
  if (!index || !index.here) return null;
  const at = index.messages.findIndex((m) => m[0] >= line);
  if (at === -1) return [];
  return index.messages.slice(Math.max(0, at - around_), at + around_ + 1).map(([n, from, bytes, who, time]) => {
    const r = recordAt(path.join(place.transcripts, name), from, bytes);
    return { where: `${session}:${n}`, time, kind: who, text: cutSafe(r ? clean(textOf(r)) : '', 2000) };
  });
}
