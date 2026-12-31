/**
 * `emberdoor usage ingest --rebuild <file>...` (#423): counts again from the start, from the sources
 * named. The measured events, the reply ids and their rolled files are moved together into a dated
 * folder beside them, and nothing is deleted. Gate events stay where they are. It refuses, touching
 * nothing, when a session on record is in none of the sources.
 */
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
  fs.mkdirSync(folder, { recursive: true });
  for (const name of present) fs.renameSync(path.join(metrics, name), path.join(folder, name));
  for (const [name, lines] of kept) if (lines.length) safeAppend(root, path.join(metrics, name), `${lines.join('\n')}\n`);
  return folder;
}

/**
 * `{ refused }` with the reason and nothing touched, or `{ aside, before, after }` with the totals before
 * and after. A file that cannot be read throws before anything is moved.
 */
export function rebuildUsage(root, files, { wave, workflow, now = new Date() } = {}) {
  const covered = new Set();
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const format = detectUsageFormat(text);
    if (format === 'unknown') return { refused: `${file} is neither OTLP/JSON metrics nor a session transcript` };
    for (const e of (format === 'otel' ? parseOtlpMetrics : parseTranscript)(text)) covered.add(keyOf(e));
  }
  const events = readEvents(root);
  const recorded = events.filter((e) => e.kind === 'usage');
  const lost = uncovered(recorded, covered);
  if (lost.length) {
    const shown = lost.slice(0, 5).map((l) => `${l.session} (in ${l.input}, out ${l.output})`).join(', ');
    return { refused: `${lost.length} recorded session(s) are in none of the files given, and would be lost: ${shown}. `
      + 'Name their transcripts or exports too' };
  }
  const aside = setAside(root, now);
  for (const file of files) ingestUsageFile(root, file, { wave, workflow });
  return { aside, before: summarizeUsage(events).total, after: summarizeUsage(readEvents(root)).total };
}
