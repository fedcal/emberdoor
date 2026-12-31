/** The report of the states, as text, as JSON, and as check-result.v1 records. Node standard library only. */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { profileNote } from './adopted.mjs';
import { exitOf } from './flow-state.mjs';
import { clean, cut } from './printable.mjs';
import { siblingPlugin } from './siblings.mjs';
import { PLUGIN_ROOT, readJson } from './standards-catalogue.mjs';

const SHOWN = 6;
const PLUGIN = 'emberdoor-standards';

function lines(r) {
  const more = r.why.length > SHOWN ? [`   and ${r.why.length - SHOWN} more, --json shows them`] : [];
  return [`${r.id} ${r.title}: ${r.state}`, ...r.why.slice(0, SHOWN).map((w) => `   ${w}`), ...more, ...r.ask.map((a) => `   ask: ${a}`), ...r.records.slice(0, SHOWN).map((f) => `   record: ${f}`)];
}

/** Prints the results, each { id, title, state, why, records, ask }, and returns the exit code. */
export function print(results, { json, project, boundary, extra = [], more = {} }) {
  const code = exitOf(results);
  const profile = profileNote(project.root);
  const measured = results.some((r) => !['undetermined', 'could-not-measure'].includes(r.state));
  const relative = results.map((r) => ({ ...r, records: r.records.map((f) => path.relative(project.root, f).split(path.sep).join('/')) }));
  if (json) { console.log(JSON.stringify({ ...(profile ? { profile } : {}), code, measured, from: project.from, on: project.on, results: relative, ...more, boundary }, null, 2)); return code; }
  const count = Object.entries(Object.groupBy(results, (r) => r.state)).map(([s, all]) => `${all.length} ${s}`).join(', ');
  const text = [...(profile ? [profile] : []), ...(measured ? [] : ['NOTHING MEASURED: no record was found to look at. The questions below are for a person, and the exit code is not a pass.']), `Period: ${project.from} to ${project.on}`, ...relative.flatMap(lines), ...extra, `Boundary: ${boundary}`, count];
  console.log(text.map((l) => (l.startsWith('   ') ? `   ${clean(l.slice(3))}` : clean(l))).join('\n'));
  return code;
}

/**
 * Writes one check-result.v1 per result, through the kernel, which refuses an invalid one. Only "evidence-complete" is a
 * pass: every other state that ends with 0 is for a person to read. The state stands in reasonDetail.
 */
export async function write(results, { project, script, wave, option = '--only' }) {
  const core = siblingPlugin('emberdoor-core');
  const checks = await import(pathToFileURL(path.join(core, 'lib', 'checks.mjs')).href);
  const { value: manifest } = readJson(path.join(PLUGIN_ROOT, '.claude-plugin', 'plugin.json'));
  const note = profileNote(project.root);
  const now = new Date().toISOString();
  return results.map((r) => {
    const code = exitOf([r]);
    const review = code === 0 && r.state !== 'evidence-complete';
    return checks.writeCheckResult(project.root, {
      schema: 'check-result.v1', producedBy: PLUGIN, checkId: r.id.toLowerCase(), plugin: PLUGIN, kind: 'script', target: script, args: [option, r.id], heuristic: review,
      status: ['pass', 'fail', 'could-not-measure'][code] === 'pass' && review ? 'review' : ['pass', 'fail', 'could-not-measure'][code],
      exitCode: code, signal: null, reason: code === 2 ? 'exit-2' : review ? 'heuristic' : null,
      reasonDetail: cut(clean([...(note ? [note] : []), r.state, ...r.why, ...r.ask.map((a) => `ask: ${a}`)].join('. ')), 600),
      evidence: r.records.slice(0, 50).map((f) => ({ kind: 'file', ref: cut(path.relative(project.root, f).split(path.sep).join('/'), 600) })),
      startedAt: now, finishedAt: now, durationMs: 0, tool: { name: PLUGIN, version: manifest.version },
    }, { wave });
  });
}
