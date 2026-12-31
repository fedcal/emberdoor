/**
 * The checks of a classified record and of the statements an update writes (ROADMAP M139). The
 * program cannot judge an entry: it checks that each was judged, quoted as written and backed.
 * Pure; no I/O.
 */
import { DATE, VERSION, compare } from './versions.mjs';

export const CLASSES = Object.freeze(['breaks', 'native', 'opportunity', 'documentation', 'not-relevant']);
const text = (v) => typeof v === 'string' && v.trim() !== '';

/**
 * `record.entries` are `{ id, version, line, text }`; `classes` is `{ id: { class, quote, files,
 * reverses, action, tests } }`. Returns `{ findings, groups }`; a group is a reversed pair.
 */
export function checkClasses(record, classes, exists) {
  const findings = [];
  const groups = [];
  const byId = new Map(record.entries.map((e) => [e.id, e]));
  for (const id of Object.keys(classes)) if (!byId.has(id)) findings.push(`${id}: classified, and not in the record`);
  for (const entry of record.entries) {
    const c = classes[entry.id];
    const say = (what) => findings.push(`${entry.id}: ${what}`);
    if (!CLASSES.includes(c?.class)) { say(`no class; one of ${CLASSES.join(', ')}`); continue; }
    if (c.quote !== entry.text) say('the quoted text is not the text of the record');
    if (c.class !== 'not-relevant') {
      if (!Array.isArray(c.files) || !c.files.length) say(`class ${c.class} names no file of the project that it touches`);
      else for (const f of c.files) if (!exists(f)) say(`names ${String(f)}, which is not a file of the project`);
    }
    if (c.class === 'native') {
      const t = c.tests;
      if (!['removed', 'kept'].includes(c.action)) say('class native needs "action": "removed" or "kept"');
      else if (!text(t?.command) || !text(t?.output) || !Number.isInteger(t?.exit)) say('class native needs the tests run against the native feature: command, exit and output');
      else if (c.action === 'removed' && t.exit !== 0) say("the project's own version is removed and the tests did not pass");
      else if (c.action === 'kept' && t.exit !== 0 && !text(t.failed)) say('the project keeps its own and the failing test is not named');
    }
    if (c.reverses !== undefined) {
      const earlier = byId.get(c.reverses);
      if (!earlier || compare(entry.version, earlier.version) <= 0) say(`"reverses" must name an entry of an earlier version, not ${String(c.reverses)}`);
      else {
        groups.push({ earlier, later: entry, class: c.class });
        if (classes[earlier.id]?.class !== c.class) findings.push(`${earlier.id}: reversed by ${entry.id}, so its class must be ${c.class}`);
      }
    }
  }
  return { findings, groups };
}

/** Each statement has a version, a date and a basis with what that basis needs. */
export function checkStatements(statements) {
  const findings = [];
  statements.forEach((s, i) => {
    const say = (what) => findings.push(`statement ${i + 1}: ${what}`);
    if (!text(s?.text)) say('no text');
    if (!text(s?.version) || !VERSION.test(s.version)) say('no version');
    if (!text(s?.date) || !DATE.test(s.date)) say('no date');
    if (s?.basis === 'run') { if (!text(s.command) || !text(s.output)) say('marked run with no command and output'); } else if (s?.basis === 'read') { if (!/^https?:\/\/\S+$/.test(s.address ?? '')) say('marked read with no address'); } else if (s?.basis === 'not verified') { if (!text(s.settle)) say('not verified, with nothing that would settle it'); } else say('basis must be run, read or not verified');
  });
  return findings;
}
