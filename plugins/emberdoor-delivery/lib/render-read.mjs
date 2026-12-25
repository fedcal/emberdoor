/** The text form of `read`: a pure function of the object that --json prints. */
import { clean } from './text.mjs';

const mark = { known: '', none: 'none', 'not-known': 'not known' };

function factLine(f) {
  const said = [f.value ?? mark[f.status], f.at, f.reason && `(${f.reason})`, f.link].filter(Boolean).map((x) => clean(x, 300)).join('  ');
  return `      ${f.fact.padEnd(13)}${said}`;
}

const named = (x) => (x.stateLabel ? `${clean(x.stateLabel)} (${x.state})` : x.state ?? 'state not known');

function subject(x) {
  const out = [`  ${clean(x.id)}  ${named(x)}${x.since ? `  since ${x.since}` : ''}${x.title ? `  "${clean(x.title, 80)}"` : ''}`];
  if (x.reason) out.push(`      because ${clean(x.reason, 400)}${x.reached ? `. The facts reach ${x.reached}` : ''}`);
  if (x.waitsFor) out.push(`      next: ${x.waitsFor.actor}. Waits for ${x.waitsFor.needs}`);
  return [...out, ...x.facts.map(factLine)];
}

function environment(e) {
  const d = e.deployment;
  const last = d ? `last deployment ${d.status} ${d.at}, commit ${d.commit.slice(0, 12)}${d.release ? `, release ${clean(d.release)}` : ''}` : e.reason ?? 'never deployed to';
  const approval = !e.approval ? 'approval not known' : e.approval.enforced ? 'the platform holds a deployment until a person approves' : 'no approval enforced by the platform';
  return [`  ${clean(e.label ?? e.id ?? e.name)}  [${e.role ?? 'role not known'}]  ${last}`, `      ${approval}. What runs there now is not known`];
}

export function renderRead(r) {
  const s = r.source;
  const out = [s ? `${clean(s.repository)}, read ${s.readAt} through ${s.through}. Nothing was written` : 'Nothing was read', ''];
  for (const [title, list, line] of [['Tasks', r.tasks, subject], ['Releases', r.releases, subject], ['Environments', r.environments, environment]]) {
    if (list.length) out.push(title, ...list.flatMap(line), '');
  }
  if (r.gaps.length) out.push('What this does not show', ...r.gaps.map((g) => `  ${g.failed ? 'not given  ' : 'limit      '}${clean(g.what)}: ${clean(g.reason, 300)}`), '');
  if (r.tasks.length) out.push('Titles are the words of whoever wrote the item.');
  const words = { shown: 'This is what the platform shows now. Not known is not done', unknown: 'Not found', unsupported: 'Not supported', 'could-not-measure': 'Could not measure' };
  out.push(`${words[r.verdict]}${r.reason ? `: ${clean(r.reason, 400)}` : ''} (exit ${r.exitCode})`);
  return out.join('\n');
}
