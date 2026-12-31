/**
 * `emberdoor usage ingest --rebuild <file>...` (#423): counts again from the start, from the sources
 * named. The measured events, the reply ids and their rolled files are moved together into a dated
 * folder beside them, and nothing is deleted. Gate events stay where they are. It refuses, touching
 * nothing, when a session on record is in none of the sources, when a subagent file that was read is left
 * out, and, unless the loss is accepted, when a recorded reading is held by none of them. While it runs a
 * lock names its process: a second one is refused, and a run that was killed leaves the totals marked
 * incomplete. The lock also names the folders already set aside, so the run that takes it over must still
 * account for what they hold: fewer files cannot lower the totals by coming second.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { paths } from './emberdoor.mjs';
import { checkWritable, readInside, safeAppend } from './safe-write.mjs';
import { detectUsageFormat, ingestUsageFile, parseOtlpMetrics, parseTranscript, readEvents, summarizeUsage } from './usage.mjs';

const EVENT_FILES = ['events.1.jsonl', 'events.jsonl'];
const ASIDE = [...EVENT_FILES, 'replies.1.jsonl', 'replies.jsonl'];

const keyOf = (e) => JSON.stringify([e.session ?? null, e.source ?? null, e.model ?? null]);
const isUsage = (line) => { try { return JSON.parse(line).kind === 'usage'; } catch { return false; } };

/** The sessions on record that no source holds, with what each would lose. */
function uncovered(recorded, covered) {
  const lost = new Map();
  for (const e of recorded.filter((r) => !covered.has(keyOf(r)))) {
    const had = lost.get(e.session) ?? { session: e.session ?? 'unnamed', input: 0, output: 0 };
    lost.set(e.session, { ...had, input: had.input + (e.input ?? 0), output: had.output + (e.output ?? 0) });
  }
  return [...lost.values()];
}

const LOCK = 'rebuild.lock';
const lockFile = (root) => path.join(paths(root).metrics, LOCK);

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (err) { return err.code === 'EPERM'; } };

/** `null`, or `{ pid, running }` for the lock of a rebuild under way or cut short. */
export function rebuildMark(root) {
  const text = readInside(root, lockFile(root));
  if (text === null) return null;
  const pid = Number.parseInt(text, 10);
  return { pid, running: Number.isInteger(pid) && pid > 0 && alive(pid) };
}

const ASIDE_NAME = /^aside-[0-9TZ-]+$/;

/**
 * Takes the lock, over that of a dead process: `{ other }` is the pid that holds it instead. Otherwise
 * `{ stale, folders }`: the text of the dead lock, and the folders its runs had set aside.
 */
function lock(root) {
  const file = lockFile(root);
  checkWritable(root, file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const held = rebuildMark(root);
  if (held?.running) return { other: held.pid };
  const stale = held ? readInside(root, file) : null;
  const folders = (stale ?? '').split('\n').filter((line) => ASIDE_NAME.test(line));
  if (held) fs.rmSync(file, { force: true });
  try { fs.writeFileSync(file, [process.pid, ...folders, ''].join('\n'), { flag: 'wx' }); } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    return { other: rebuildMark(root)?.pid ?? 0 };
  }
  return { stale, folders };
}

/** The measured readings a set-aside folder holds. */
function readingsIn(root, folder) {
  return EVENT_FILES.flatMap((name) => (readInside(root, path.join(paths(root).metrics, folder, name)) ?? '')
    .split('\n').filter(isUsage).map((line) => JSON.parse(line)));
}

/** What is on record: the store, and what interrupted runs moved out of it, each reading once. */
function onRecord(root, events, folders) {
  const current = events.filter((e) => e.kind === 'usage');
  if (!folders.length) return { recorded: current, was: events };
  const moved = folders.map((folder) => readingsIn(root, folder));
  const once = new Map();
  for (const e of [...moved.flat(), ...current]) {
    const key = JSON.stringify([e.batch, keyOf(e)]);
    if (!once.has(key)) once.set(key, e);
  }
  return { recorded: [...once.values()], was: moved.find((m) => m.length) ?? events };
}

/** The hash an ingestion would have recorded for this text, and for every beginning of it that ends a line. */
function readingsOf(text) {
  const hash = crypto.createHash('sha256');
  const found = new Set();
  const look = () => found.add(hash.copy().digest('hex').slice(0, 16));
  let from = 0;
  for (let at = text.indexOf('\n'); at !== -1; at = text.indexOf('\n', from)) {
    hash.update(text.slice(from, at));
    look();
    hash.update('\n');
    look();
    from = at + 1;
  }
  hash.update(text.slice(from));
  look();
  return found;
}

/** `<session>/subagents/*.jsonl` beside a transcript. */
function subagentFiles(file) {
  const dir = path.join(file.replace(/\.jsonl$/, ''), 'subagents');
  if (dir === path.join(file, 'subagents') || !fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((name) => name.endsWith('.jsonl')).sort().map((name) => path.join(dir, name));
}

/** Why the recorded readings cannot all be counted again from `files`, or null. */
function unread(recorded, files, acceptLoss) {
  const held = new Set(files.flatMap((file) => [...readingsOf(fs.readFileSync(file, 'utf8'))]));
  const missing = recorded.filter((e) => !held.has(e.batch));
  if (!missing.length) return null;
  const wanted = new Set(missing.map((e) => e.batch));
  const left = files.flatMap(subagentFiles).filter((file) => !files.includes(file)
    && [...readingsOf(fs.readFileSync(file, 'utf8'))].some((h) => wanted.has(h)));
  if (left.length) return `subagent files that were read are not among the files given: ${left.join(', ')}. Name them too`;
  if (acceptLoss) return null;
  const sum = (k) => missing.reduce((n, e) => n + (e[k] ?? 0), 0);
  const sessions = [...new Set(missing.map((e) => e.session))].slice(0, 5).join(', ');
  return `${missing.length} recorded figure(s) (in ${sum('input')}, out ${sum('output')}; ${sessions}) come from a reading that `
    + 'none of the files holds: a file left out, or one rewritten since. Name it too, or add --accept-loss to count only what is there';
}

/** Moves the measured files into a dated folder and leaves the other events in place; null when there was none. */
function setAside(root, now) {
  const metrics = paths(root).metrics;
  const present = ASIDE.filter((name) => fs.existsSync(path.join(metrics, name)));
  if (!present.length) return null;
  const folder = path.join(metrics, `aside-${now.toISOString().replace(/[:.]/g, '-')}`);
  for (const name of present) {
    checkWritable(root, path.join(metrics, name));
    checkWritable(root, path.join(folder, name));
  }
  const kept = EVENT_FILES.filter((name) => present.includes(name)).map((name) => [name,
    (readInside(root, path.join(metrics, name)) ?? '').split('\n').filter((l) => l.trim() && !isUsage(l))]);
  // Named before anything moves, so a run cut short from here on can be accounted for.
  safeAppend(root, lockFile(root), `${path.basename(folder)}\n`);
  fs.mkdirSync(folder, { recursive: true });
  for (const name of present) fs.renameSync(path.join(metrics, name), path.join(folder, name));
  for (const [name, lines] of kept) if (lines.length) safeAppend(root, path.join(metrics, name), `${lines.join('\n')}\n`);
  return folder;
}

/**
 * `{ refused }` with the reason and nothing touched, or `{ aside, before, after }` with the totals before
 * and after. A file that cannot be read throws before anything is moved.
 */
export function rebuildUsage(root, files, { wave, workflow, acceptLoss = false, now = new Date() } = {}) {
  const covered = new Set();
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const format = detectUsageFormat(text);
    if (format === 'unknown') return { refused: `${file} is neither OTLP/JSON metrics nor a session transcript` };
    for (const e of (format === 'otel' ? parseOtlpMetrics : parseTranscript)(text)) covered.add(keyOf(e));
  }
  const { other, stale, folders } = lock(root);
  if (other !== undefined) return { refused: `another rebuild is running (process ${other}): wait for it to end` };
  const release = () => fs.rmSync(lockFile(root), { force: true });
  const events = readEvents(root);
  const { recorded, was } = onRecord(root, events, folders);
  const lost = uncovered(recorded, covered);
  const shown = lost.slice(0, 5).map((l) => `${l.session} (in ${l.input}, out ${l.output})`).join(', ');
  const why = lost.length
    ? `${lost.length} recorded session(s) are in none of the files given, and would be lost: ${shown}. Name their transcripts or exports too`
    : unread(recorded, files, acceptLoss);
  if (why) {
    // A refusal touches nothing: the mark of an interrupted run stays as it was.
    if (stale === null) release(); else fs.writeFileSync(lockFile(root), stale);
    return { refused: why };
  }
  // From here the lock stays if anything fails: it says that the totals are incomplete.
  const aside = setAside(root, now);
  for (const file of files) ingestUsageFile(root, file, { wave, workflow });
  release();
  return { aside, before: summarizeUsage(was).total, after: summarizeUsage(readEvents(root)).total };
}
