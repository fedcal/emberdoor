/**
 * For one control, every record of a period, with its day: the population an auditor takes a sample from. Rows of a
 * register are named by their id and never by a person. Node standard library only.
 */
import path from 'node:path';
import { recordedOn } from './artefacts.mjs';
import { flowState } from './flows.mjs';
import { mergedIn, releasedIn } from './forge-export.mjs';
import { readRegister } from './kernel.mjs';

const named = (project, file) => path.relative(project.root, file).split(path.sep).join('/');
const inPeriod = (project, day) => typeof day === 'string' && day.slice(0, 10) >= project.from && day.slice(0, 10) <= project.on;

const FROM_FORGE = {
  'pull-requests': (project) => {
    const { merged = [], why } = mergedIn(project);
    return { why, items: merged.map((p) => ({ ref: p.url ?? `pull request ${p.number}`, on: p.mergedOn, approvedOn: p.approvedOn })) };
  },
  releases: (project) => {
    const { released = [], why } = releasedIn(project);
    return { why, items: released.map((r) => ({ ref: `release ${r.tag}`, on: r.on })) };
  },
};

function ofRegister(project, { register, date }) {
  const read = readRegister(project, register);
  if (read.unmeasured.length) return { why: read.unmeasured[0], items: [] };
  const rows = date ? read.rows.filter((r) => inPeriod(project, r[date])) : read.rows;
  return { items: rows.map((r) => ({ ref: `${named(project, read.file)}#${r.id}`, on: date ? r[date].slice(0, 10) : recordedOn(project.root, read.file) })) };
}

function ofFiles(project, records) {
  return { items: [...new Set(records)].map((file) => ({ ref: named(project, file), on: recordedOn(project.root, file) })) };
}

/** { flow, state, items, unmeasured } of one row of the table of flows. */
function ofFlow(project, row) {
  const result = flowState(project, row);
  const forge = row.records.filter((r) => FROM_FORGE[r.trace]).map((r) => FROM_FORGE[r.trace](project));
  const registers = row.records.filter((r) => r.register).map((r) => ofRegister(project, r));
  const parts = [...forge, ...registers, ...(forge.length || registers.length ? [] : [ofFiles(project, result.records)])];
  const whys = [...parts.map((p) => p.why).filter(Boolean), ...(result.state === 'could-not-measure' ? result.why : [])];
  return { flow: row.id, state: result.state, items: parts.flatMap((p) => p.items), unmeasured: [...new Set(whys)] };
}

/** [{ control, flows, items, unmeasured }] for each control that a flow serves, or for the one asked. */
export function evidenceIndex(project, rows, only) {
  const wanted = rows.filter((r) => !only || r.controls.includes(only));
  const done = new Map(wanted.map((r) => [r.id, ofFlow(project, r)]));
  const ids = only ? [only] : [...new Set(wanted.flatMap((r) => r.controls))].sort();
  return ids.map((control) => {
    const from = wanted.filter((r) => r.controls.includes(control)).map((r) => done.get(r.id));
    return {
      control, flows: from.map((f) => `${f.flow} ${f.state}`),
      items: from.flatMap((f) => f.items.map((i) => ({ flow: f.flow, ...i }))),
      unmeasured: [...new Set(from.flatMap((f) => f.unmeasured))],
    };
  });
}
