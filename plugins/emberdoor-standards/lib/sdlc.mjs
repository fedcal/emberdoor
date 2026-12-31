/**
 * What the work on code leaves behind, one function for each trace that the flows F01 to F08 name. Each takes the project
 * and returns one state. What an absent plugin would record is a question, never present. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { artefacts, invalid, recordedOn } from './artefacts.mjs';
import { buildChecks } from './build-checks.mjs';
import { isDay } from './catalogue.mjs';
import { joined, registerState, state } from './flow-state.mjs';
import { mergedIn, releasedIn } from './forge-export.mjs';
import { listFiles, textOf } from './files.mjs';
import { ELEMENTS } from './ims-elements.mjs';
import { readRegister } from './kernel.mjs';
import { context } from './repo-context.mjs';
import { PRACTICES } from './repo-practices.mjs';
import { supportIn } from './support-policy.mjs';

const SHOWN = 10;
const gap = (why, records) => state('gap', { why, records });
const unread = (why) => state('could-not-measure', { why });
const open = (ask, records) => state('undetermined', { ask, records });
const done = (records) => state('evidence-complete', { records });
const nothing = (why, records) => state('no-occurrence', { why, records });
const inPeriod = (project, day) => typeof day === 'string' && day.slice(0, 10) >= project.from && day.slice(0, 10) <= project.on;
const some = (all) => `${all.slice(0, SHOWN).join(', ')}${all.length > SHOWN ? ` and ${all.length - SHOWN} more` : ''}`;
const missing = (read) => (read.absent ? gap(read.why) : unread(read.why));

/** The files git knows, with what could not be read. */
function repository(project) {
  const listed = listFiles(project.root, []);
  const unmeasured = [...listed.problems];
  return { files: listed.files, unmeasured, context: context(project.root, listed.files, unmeasured) };
}

const DECISIONS = ['docs/adr', 'docs/adrs', 'docs/decisions', 'docs/architecture/decisions', 'doc/adr'];
/** { files } with the decisions in the folders where projects keep them, or { why }. */
function decisionFiles(project) {
  const files = [];
  for (const folder of DECISIONS) {
    try { files.push(...fs.readdirSync(path.join(project.root, folder)).filter((f) => /^(?:\d{1,4}|XXXX)-(?!(?:\w+-)?template\.md$).*\.md$/i.test(f)).map((f) => `${folder}/${f}`)); } catch (e) { if (e.code !== 'ENOENT') return { why: `${folder} cannot be read (${e.code})` }; }
  }
  return { files };
}

/** The lines that begin with "Date". One without a digit is a sentence or an empty form, and gives no day. */
const DATE_LINE = /^[\s>*-]*Date(?:(?::\**|\**:)[ \t]*(?=[^\n]*\d)|(?::?\**:?)\s*["']?(?=\d{4}-\d{2}-\d{2}))["']?([^\s"']+)/im;
/** What the first of them gives. Something that is no day comes back too, so that it is named and no later line hides it. */
const dayOf = (text) => { const found = DATE_LINE.exec(text)?.[1]; return found && isDay(found.slice(0, 10)) ? found.slice(0, 10) : found; };
/** F02: a decision is dated and says how somebody will see that it still holds. */
function decisions(project) {
  const { files, why: closed } = decisionFiles(project);
  if (closed) return unread(closed);
  if (!files.length) return gap(`no decision about the design is recorded: ${DECISIONS.join(', ')} hold none`);
  const read = files.map((name) => { const file = path.join(project.root, name); const { text, why } = textOf(file); return { name, file, why, day: dayOf(text ?? ''), test: /^#+[^\n]*fitness function[^\n]*\n(?:\s*<!--[^>]*-->)?\s*[^#\s]/im.test(text ?? '') }; });
  const now = read.filter((d) => isDay(d.day) && inPeriod(project, d.day));
  const parts = [
    ...read.filter((d) => d.why).map((d) => unread(`${d.name} ${d.why}`)),
    ...read.filter((d) => !d.why && !d.day).map((d) => gap(`${d.name} has no date`, d.file)),
    ...read.filter((d) => d.day && !isDay(d.day)).map((d) => unread(`${d.name}: its date is not a day as YYYY-MM-DD`)),
    ...now.map((d) => (d.test ? done(d.file) : gap(`${d.name} does not say what will show that the decision still holds (a part named "Fitness function")`, d.file))),
  ];
  return parts.length ? joined(parts) : nothing(`no decision is dated from ${project.from} to ${project.on}`);
}

/** F03: every change merged in the period was approved by somebody else, and rules ask for it. */
function pullRequests(project) {
  const { files, unmeasured, context: c } = repository(project);
  const { findings } = PRACTICES['owners-and-rules'](c);
  const rules = [...(unmeasured.length ? [unread(unmeasured)] : []), ...findings.map((f) => gap(`${f.file}: ${f.message}`))];
  const kept = files.filter((f) => /(^|\/)CODEOWNERS$/.test(f)).map((f) => path.join(project.root, f));
  const read = mergedIn(project);
  if (read.why) return joined([missing(read), ...rules]);
  const alone = read.merged.filter((p) => !p.approvedOn);
  return joined([
    read.merged.length ? done([read.file, ...kept]) : nothing('no pull request was merged in the period', read.file),
    ...(alone.length ? [gap(`merged without the approval of another person: ${some(alone.map((p) => `#${p.number}`))}`, read.file)] : []),
    ...(read.cut ? [open('The list of pull requests ends at a round number. Is it whole, or did the export stop there?', read.file)] : []),
    ...rules,
  ]);
}

/** A file of a release is known by its name only, so the name must be one that the tools write, with their ending. */
const ABSENT = /(?:^|[._-])(?:no|not|without|missing|absent)(?:[._-]|$)/i;
export const SBOM = (name) => !ABSENT.test(name) && !/licen[cs]e/i.test(name) && /(?:^|[._-])(?:s?bom|bill-of-materials|cyclonedx|cdx|spdx)(?:[._-][\w.-]*)?\.(?:json|xml|ya?ml|rdf|spdx|tag)$|\.spdx$/i.test(name);
export const PROVENANCE = (name) => !ABSENT.test(name) && /(?:^|[._-])(?:provenance|attestations?|in-?toto|sigstore|slsa)(?:[._-][\w.-]*)?\.(?:jsonl?|sigstore|bundle)$|\.sigstore$/i.test(name);
/** F05: each release carries its list of parts, its origin and its notes, and its tag is protected. */
function releases(project) {
  const read = releasedIn(project);
  if (read.why) return missing(read);
  if (!read.released.length) return nothing('nothing was released in the period', read.file);
  const lacks = (label, ok) => { const all = read.released.filter((r) => !ok(r)); return all.length ? [gap(`${label}: ${some(all.map((r) => r.tag))}`, read.file)] : []; };
  const { files, unmeasured, context: c } = repository(project);
  const rulesets = files.filter((f) => /ruleset/i.test(f) && f.endsWith('.json')).flatMap((f) => [c.json(f)].flat());
  const policies = files.filter((f) => /^(?:\.github\/|docs\/)?(?:SECURITY|SUPPORT)\.md$/i.test(f)).map((f) => ({ f, says: supportIn(c.read(f) ?? '') }));
  const unclear = policies.filter((p) => p.says === 'unclear').map((p) => p.f);
  const noPolicy = unclear.length
    ? open(`Does ${unclear.join(' or ')} say for how long a version is supported? A sentence is not read as an answer: put it under the heading "Supported versions", without the words of an empty template.`, unclear.map((f) => path.join(project.root, f)))
    : gap('neither SECURITY.md nor SUPPORT.md says for how long a version is supported');
  return joined([done(read.file),
    ...lacks('released without a software bill of materials', (r) => r.assets.some((a) => SBOM(a))),
    ...lacks('released without a record of where it was built', (r) => r.assets.some((a) => PROVENANCE(a))),
    ...lacks('released without notes', (r) => r.notes),
    ...(rulesets.some((r) => r?.target === 'tag' && r.enforcement === 'active') ? [] : [gap('no exported ruleset protects the tags of the releases')]),
    ...(policies.some((p) => p.says === 'said') ? [] : [noPolicy]),
    ...(unmeasured.length ? [unread([...new Set(unmeasured)])] : []),
  ]);
}

/** The outward and irreversible actions of the period in the ledger that a hook of emberdoor-business writes. */
function ledgerState(project) {
  const file = path.join(project.base, 'audit', 'actions.jsonl');
  if (!fs.existsSync(file)) return open('Who let the change into production, and where is that written? There is no ledger of actions (the hook of emberdoor-business writes audit/actions.jsonl).');
  const { text, why } = textOf(file);
  if (why) return unread(`audit/actions.jsonl ${why}`);
  let rows;
  try { rows = text.split(/\r?\n/).flatMap((l, i) => (l.trim() ? [{ ...JSON.parse(l), line: i + 1 }] : [])); } catch { return unread('audit/actions.jsonl holds a line that is not JSON'); }
  const outward = rows.filter((r) => ['outward', 'irreversible'].includes(r.class));
  const undated = outward.filter((r) => !isDay(String(r.ts ?? '').slice(0, 10)));
  if (undated.length) return unread(`audit/actions.jsonl does not say when: line ${some(undated.map((r) => r.line))}`);
  const now = outward.filter((r) => inPeriod(project, r.ts));
  if (!now.length) return open('The ledger of actions has no line for this period. Did a change reach production by a way it does not see?', file);
  const alone = now.filter((r) => !r.authorisedBy && !r.approvedBy);
  return alone.length ? open(`Who allowed ${alone.length} of the ${now.length} actions in the ledger? Their lines name no authorisation.`, file) : done(file);
}

/** F06: a plan says how to go back, and each action in the ledger names what allowed it. */
function wayBack(project) {
  const plans = artefacts(project, ['plan.v1', 'plan.v2']);
  const back = plans.filter((a) => typeof a.value?.rollback === 'string' && a.value.rollback.trim());
  return joined([
    ...plans.filter((a) => a.why).map((a) => unread(a.why)),
    back.length ? done(back.map((a) => a.file)) : gap('no plan says how to go back ("rollback" of a plan.v1)'),
    ledgerState(project),
  ]);
}

/** F07: an incident leaves its clocks, its postmortem and the corrections that followed. */
function incidents(project) {
  const read = readRegister(project, 'incidents');
  if (read.undescribed) return open('Was there an incident in the period, and when did the clock of each law start? No enabled plugin records incidents (emberdoor-security does).');
  const own = registerState(project, read, { name: 'registers/incidents', date: 'detectedAt' });
  if (own.state !== 'evidence-complete') return own;
  const now = read.rows.filter((r) => inPeriod(project, r.detectedAt));
  const notices = readRegister(project, 'incident-notices');
  const clocks = notices.undescribed ? open('When did the clock of each law start? No enabled plugin records it.') : registerState(project, notices, { name: 'registers/incident-notices' });
  const silent = now.filter((r) => !notices.rows.some((n) => n.incident === r.id)).map((r) => gap(`${r.id}: nobody wrote whether a law asks to report it, or by when`, notices.file ?? []));
  const written = (id) => [`${id}.md`, path.join(id, 'postmortem.md')].map((f) => path.join(project.root, 'docs', 'postmortems', f)).find((f) => fs.existsSync(f));
  const learnt = now.filter((r) => r.state === 'closed').map((r) => (written(r.id) ? done(written(r.id)) : gap(`${r.id} is closed and has no docs/postmortems/${r.id}.md`)));
  const running = now.filter((r) => r.state !== 'closed').map((r) => open(`${r.id} is still open. When it is closed, what was learnt?`));
  return joined([own, clocks, ...(notices.undescribed ? [] : silent), ...learnt, ...running, ELEMENTS.I9.run(project)]);
}

const LISTS = /(^|\/)(?:package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|poetry\.lock|uv\.lock|Pipfile\.lock|requirements[\w.-]*\.txt|Cargo\.lock|go\.sum|Gemfile\.lock|composer\.lock|packages\.lock\.json|gradle\.lockfile|pom\.xml)$/;
const SBOM_FILE = /(?:bom|bill-of-materials|cyclonedx|\.cdx|spdx)[^/]*\.(?:json|xml|spdx)$/i;
/** What the two formats write near their start. A list of licences with "spdx" in its name is not a list of parts. */
const SBOM_TEXT = /"bomFormat"\s*:\s*"CycloneDX"|"spdxVersion"\s*:|^SPDXVersion:|cyclonedx\.org\/schema\/bom|spdx\.org\/rdf\/3/m;
/** Somebody looked at the licences since the dependencies changed, and did not stop the change. */
function licencesWereRead(project, changed) {
  const all = artefacts(project, ['review.v1', 'review.v2']).filter((a) => /licen[cs]e/i.test(a.value?.dimension ?? ''));
  if (!all.length) return gap('no review.v1 of the dimension "licence": nobody looked at the licences');
  const broken = all.flatMap((a) => invalid(project, a).map((w) => gap(w, a.file)));
  if (broken.length) return joined(broken);
  const dated = all.map((a) => ({ ...a, day: recordedOn(project.root, a.file) })).sort((a, b) => String(a.day).localeCompare(String(b.day)));
  const undated = dated.find((a) => !a.day);
  if (undated) return open(`When was ${path.relative(project.root, undated.file)} written? Git does not keep it, so nothing dates it.`, undated.file);
  const last = dated.at(-1);
  if (last.day < changed) return gap(`the dependencies changed on ${changed}, and the last look at the licences is of ${last.day}`, last.file);
  if (last.value.verdict === 'block') return gap('the last look at the licences ended with "block"', last.file);
  return done(last.file);
}

/** F08: after the dependencies changed there is a new list of parts, a look at the licences, and a row for the supplier. */
function dependencies(project) {
  const { files, unmeasured } = repository(project);
  if (unmeasured.length) return unread(unmeasured);
  const dated = (all) => all.map((f) => ({ f, file: path.join(project.root, f), day: recordedOn(project.root, f) }));
  const lists = dated(files.filter((f) => LISTS.test(f)));
  if (!lists.length) return nothing('no file of the project lists dependencies in a form this knows');
  const undated = lists.filter((l) => !l.day).map((l) => open(`When did ${l.f} last change? Git has not recorded it.`));
  const last = lists.map((l) => l.day).filter((d) => inPeriod(project, d)).sort().at(-1);
  if (!last) return undated.length ? joined(undated) : nothing(`no list of dependencies changed from ${project.from} to ${project.on}`);
  const parts = dated(files.filter((f) => SBOM_FILE.test(f) && SBOM_TEXT.test(textOf(path.join(project.root, f)).text ?? ''))).filter((s) => s.day);
  const fresh = parts.filter((s) => s.day >= last);
  const vendors = readRegister(project, 'vendors');
  return joined([...undated,
    fresh.length ? done(fresh.map((s) => s.file)) : gap(parts.length ? `the dependencies changed on ${last}, and ${parts[0].f} is older` : `the dependencies changed on ${last}, and no software bill of materials is kept`),
    licencesWereRead(project, last),
    vendors.undescribed ? open('Which supplier stands behind each new component? No enabled plugin records vendors (emberdoor-procurement does).') : registerState(project, vendors, { name: 'registers/vendors' }),
  ]);
}

export const TRACES = Object.freeze({
  decisions, 'pull-requests': pullRequests, 'build-checks': buildChecks, releases, 'way-back': wayBack, incidents, dependencies,
});

