// Turns a parsed roadmap into the state GitHub should hold, and diffs it against what GitHub holds.
//
// Pure functions only: the existing state arrives as plain data (see `normaliseExisting` in
// scripts/github-roadmap-sync.mjs), so the diff is testable against a fake issue list.
// The roadmap is the source of truth. Anything the sync would not change by itself, because changing
// it would overwrite a human decision, is reported as *drift* instead (the dry run then exits 1).

export const FOOTER =
  'Generated from ROADMAP.md — edit the roadmap, not this issue; checkbox changes here are overwritten.';

const MANAGED_PREFIXES = ['phase:', 'track:', 'type:'];
const MANAGED_EXACT = new Set(['roadmap', 'status:proposed']);
const ID_PREFIX = /^([MEV]\d+)\b/;

/** `app/github-actions`, `github-actions[bot]` and `GitHub-Actions` are one identity. */
export function normaliseAuthor(login) {
  return String(login ?? '').toLowerCase().replace(/^app\//, '').replace(/\[bot\]$/, '');
}

/** The identities whose issues the sync may adopt, rewrite or count: the repository owner, the Actions bot, and explicit extras. */
export function trustedAuthors(ownerLogin, extra = []) {
  return [...new Set([normaliseAuthor(ownerLogin), 'github-actions', ...extra.map(normaliseAuthor)].filter(Boolean))];
}

export function isTrustedAuthor(login, trusted) {
  const who = normaliseAuthor(login);
  return who !== '' && trusted.includes(who);
}

const COLOURS = { phase: '1D76DB', track: 'FBCA04', type: 'C5DEF5', sev: 'B60205', status: 'D4C5F9', roadmap: '5319E7' };

const marker = (id) => `<!-- roadmap-sync:${id} -->`;

/**
 * Whether the issue is the sync's own item `id`. A title that starts with an id is not an identity:
 * a bug about M94 is titled that way too. The sync writes both the `roadmap` label and the body
 * marker on every issue, so either one survives a hand edit of the other.
 */
function isSyncIssue(issue, id) {
  return issue.labels.includes('roadmap') || issue.body.includes(marker(id));
}

/* ------------------------------------------------------------------ desired state */

export function issueTitle(item) {
  return `${item.id} · ${item.name}`;
}

export function sectionLink(file, repo, branch, anchor) {
  return `https://github.com/${repo}/blob/${branch}/${file}#${anchor}`;
}

export function renderBody(item, link) {
  const parts = [];
  if (item.kind === 'test') {
    parts.push('## Pre-registered thresholds (verbatim)', '', ...item.fields.map((f) => `- **${f.label}:** ${f.value}`));
  } else {
    parts.push('## Outcome', '', item.outcome ?? '_No outcome paragraph in the roadmap section._', '');
    parts.push('## Exit criteria', '');
    parts.push(item.boxes.length ? item.boxes.map((b) => b.text).join('\n') : '_The roadmap states no exit-criteria checkboxes for this item._');
    if (item.kind === 'milestone') parts.push('', '## Dependencies', '', item.dependsOn ? `Depends on: ${item.dependsOn}` : 'Depends on: none stated in the roadmap.');
    if (item.target) parts.push('', `Target: ${item.target} (targets, not identities; see "How to read this roadmap")`);
  }
  parts.push('', `Roadmap section: ${link}`, '', '---', FOOTER, marker(item.id));
  return `${parts.join('\n')}\n`;
}

function labelsFor(item, extra) {
  const base = ['roadmap', item.kind === 'milestone' ? 'type:milestone' : item.kind === 'test' ? 'type:validation-test' : 'type:evidence'];
  const group = item.group ? [item.group.key] : [];
  const proposed = item.proposed ? ['status:proposed'] : [];
  return [...new Set([...base, ...group, ...proposed, ...extra])];
}

function labelSpec(name, groups, extraNames) {
  const ns = name.includes(':') ? name.split(':')[0] : name;
  const group = groups.find((g) => g.key === name);
  const known = {
    roadmap: 'Tracked in ROADMAP.md (generated; do not edit by hand)',
    'type:milestone': 'A roadmap milestone (M01 and later)',
    'type:validation-test': 'A pre-registered Track V test (V1-V12)',
    'type:evidence': 'A Track E real-world evidence item (E1-E9)',
    'status:proposed': 'Proposed in the roadmap, not decided',
  };
  const sev = /^sev:(\d)$/.exec(name);
  const named = extraNames.has(name) ? (sev ? `Severity ${sev[1]}, named in ROADMAP.md section 5.12 (a gate bypass for M82)` : `Named in ROADMAP.md section 5.12: ${name}`) : null;
  const description = group?.name ?? known[name] ?? named ?? 'Roadmap label';
  return { name, color: COLOURS[ns] ?? COLOURS.roadmap, description: description.slice(0, 100) };
}

/** What GitHub should hold: milestones from the §5.12 table, labels, one issue per roadmap item. */
export function desiredState(parsed, { file = 'ROADMAP.md', repo, branch }) {
  const { table, items, groups } = parsed;
  const byId = new Map();
  table.forEach((row) => row.ids.forEach((id) => { if (!byId.has(id)) byId.set(id, row); }));
  const sevOf = new Map(table.flatMap((r) => r.labelled.map((l) => [l.id, l.label])));
  const hints = table.flatMap((r) => r.existingIssues);
  const listed = items.filter((item) => byId.has(item.id));
  const skipped = items.filter((item) => !byId.has(item.id));
  const issues = listed.map((item) => {
    const row = byId.get(item.id);
    const extra = sevOf.has(item.id) ? [sevOf.get(item.id)] : [];
    const boxes = item.boxes;
    return {
      id: item.id,
      kind: item.kind,
      group: item.group?.key ?? null,
      title: issueTitle(item),
      body: renderBody(item, sectionLink(file, repo, branch, item.anchor)),
      labels: labelsFor(item, extra),
      milestone: row.title,
      state: boxes.length === 0 ? null : boxes.every((b) => b.checked) ? 'closed' : 'open',
      hint: hints.find((h) => h.id === item.id)?.number ?? null,
    };
  });
  const extraNames = new Set([...sevOf.values()]);
  const names = [...new Set(issues.flatMap((i) => i.labels))].sort();
  const labels = [...new Set(['roadmap', ...groups.map((g) => g.key), ...names])].map((n) => labelSpec(n, groups, extraNames));
  const unmapped = [
    ...skipped.map((i) => `${i.id}: has a roadmap section but is not listed in any row of the section 5.12 table, so no issue is created`),
    ...table.flatMap((r) => r.ids.filter((id) => !items.some((i) => i.id === id)).map((id) => `${id}: listed in section 5.12 (${r.title}) but the roadmap has no section for it`)),
    ...issues.filter((i) => i.kind === 'milestone' && !i.group).map((i) => `${i.id}: no Phase or Track heading above it, so it gets no phase:/track: label`),
    ...parsed.unmappedHeadings.map((h) => `${h}: a gate, not an issue (its criteria are not materialised)`),
  ];
  issues.filter((i) => i.body.length > 60000).forEach((i) => unmapped.push(`${i.id}: body is ${i.body.length} characters, near GitHub's 65536 limit`));
  if (table.some((r) => /call-for-testers/i.test(r.note))) {
    unmapped.push('call-for-testers issue (D6, section 5.12 Track E row): no stable id in the roadmap, so it is not created');
  }
  return { milestones: table, labels, issues, unmapped };
}

/* ------------------------------------------------------------------ the diff */

const norm = (s) => (s ?? '').replace(/\r\n/g, '\n').trim();
const sameLabelSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
const key = (title) => title.split(' — ')[0];

function planMilestones(rows, existing) {
  return rows.map((row) => {
    const exact = existing.find((m) => m.title === row.title);
    const old = row.oldTitle ? existing.find((m) => m.title === row.oldTitle) : null;
    const prefixed = existing.filter((m) => key(m.title) === key(row.title));
    const found = exact ?? old ?? (prefixed.length === 1 ? prefixed[0] : null);
    if (!found) {
      return { title: row.title, action: row.close ? 'absent-closed-milestone' : 'create', number: null, from: null, close: row.close };
    }
    const wantClosed = row.close && found.state === 'open';
    const action = found.title !== row.title ? 'retitle' : wantClosed ? 'close' : 'unchanged';
    return { title: row.title, action, number: found.number, from: found.title !== row.title ? found.title : null, close: wantClosed };
  });
}

function matchIssue(desired, existing, claimed) {
  const byTitle = existing.filter((e) => ID_PREFIX.exec(e.title)?.[1] === desired.id && isSyncIssue(e, desired.id));
  if (byTitle.length > 1) return { duplicates: byTitle };
  if (byTitle.length === 1) return { found: byTitle[0] };
  const hinted = desired.hint === null ? null : existing.find((e) => e.number === desired.hint);
  if (hinted && !claimed.has(hinted.number)) {
    const other = ID_PREFIX.exec(hinted.title)?.[1];
    if (other && other !== desired.id) return { conflict: hinted };
    return { found: hinted };
  }
  return { found: null };
}

/** Diff desired against existing. `existing` = { milestones, labels, issues } in the normalised shape. */
export function planSync(desired, existingAll) {
  // Only issues created by a trusted identity take part. A title, a label or the marker comment proves nothing:
  // anyone can type them. `trusted` absent means "every author" (offline previews without author data).
  const isTrusted = (e) => !existingAll.trusted || isTrustedAuthor(e.author, existingAll.trusted);
  const existing = { ...existingAll, issues: existingAll.issues.filter(isTrusted) };
  const foreign = existingAll.issues.filter((e) => !isTrusted(e) && ID_PREFIX.test(e.title))
    .map((e) => ({ number: e.number, title: e.title, author: e.author ?? null }));
  const milestones = planMilestones(desired.milestones, existing.milestones);
  const milestoneByTitle = new Map(milestones.map((m) => [m.title, m]));
  const haveLabels = new Map(existing.labels.map((l) => [l.name.toLowerCase(), l]));
  const labels = desired.labels.map((l) => {
    const have = haveLabels.get(l.name.toLowerCase());
    if (!have) return { ...l, action: 'create' };
    const same = (have.color ?? '').toLowerCase() === l.color.toLowerCase() && (have.description ?? '') === l.description;
    return { ...l, action: same ? 'unchanged' : 'update' };
  });
  const drift = [];
  const claimed = new Set();
  const issues = desired.issues.map((d) => {
    const m = matchIssue(d, existing.issues, claimed);
    if (m.duplicates) {
      drift.push({ kind: 'duplicate-id', id: d.id, issues: m.duplicates.map((x) => x.number), detail: `${d.id} appears in ${m.duplicates.map((x) => `#${x.number}`).join(', ')}; close the extras by hand` });
      return { id: d.id, kind: d.kind, group: d.group, title: d.title, action: 'skip', number: null, changes: ['duplicate ids on GitHub'], desired: d };
    }
    if (m.conflict) {
      drift.push({ kind: 'id-conflict', id: d.id, issues: [m.conflict.number], detail: `#${m.conflict.number} is named for ${d.id} in section 5.12 but its title carries ${ID_PREFIX.exec(m.conflict.title)[1]}` });
      return { id: d.id, kind: d.kind, group: d.group, title: d.title, action: 'skip', number: null, changes: ['id conflict'], desired: d };
    }
    if (!m.found) return { id: d.id, kind: d.kind, group: d.group, title: d.title, action: 'create', number: null, changes: ['new'], desired: d };
    claimed.add(m.found.number);
    const e = m.found;
    const changes = [];
    if (e.title !== d.title) changes.push('title');
    if (norm(e.body) !== norm(d.body)) changes.push('body');
    const want = d.labels;
    const stale = e.labels.filter((l) => (MANAGED_PREFIXES.some((p) => l.startsWith(p)) || MANAGED_EXACT.has(l)) && !want.includes(l));
    const missing = want.filter((l) => !e.labels.includes(l));
    if (missing.length || stale.length) changes.push('labels');
    const wantMilestone = d.milestone === null ? null : milestoneByTitle.get(d.milestone);
    const sameMilestone = wantMilestone ? wantMilestone.number !== null && e.milestone?.number === wantMilestone.number : e.milestone === null || d.milestone === null;
    if (d.milestone !== null && !sameMilestone) changes.push('milestone');
    let action = changes.length ? 'update' : 'unchanged';
    if (d.state === 'closed' && e.state === 'open') { changes.push('close'); action = 'close'; if (changes.length > 1) action = 'update'; }
    if (d.state === 'open' && e.state === 'closed') {
      drift.push({ kind: 'closed-unticked', id: d.id, issues: [e.number], detail: `#${e.number} (${d.id}) is closed on GitHub but the roadmap still has unticked boxes; reopen it, or tick the boxes in ROADMAP.md` });
    }
    return { id: d.id, kind: d.kind, group: d.group, title: d.title, action, number: e.number, changes, labelsAdd: missing, labelsRemove: stale, desired: d };
  });
  const known = new Set(desired.issues.map((i) => i.id));
  const unmarked = [];
  existing.issues.forEach((e) => {
    const id = ID_PREFIX.exec(e.title)?.[1];
    if (!id) return;
    if (!isSyncIssue(e, id)) {
      // An issue §5.12 names by number is matched by that number, not by its title.
      if (!claimed.has(e.number)) unmarked.push({ number: e.number, title: e.title });
      return;
    }
    if (!known.has(id)) drift.push({ kind: 'orphan', id, issues: [e.number], detail: `#${e.number} "${e.title}" carries roadmap id ${id}, which the roadmap no longer has` });
  });
  const closeIssues = desired.milestones.flatMap((r) => r.closeIssues)
    .map((n) => existing.issues.find((e) => e.number === n))
    .filter((e) => e && e.state === 'open')
    .map((e) => ({ number: e.number, title: e.title }));
  return { milestones, labels, issues, closeIssues, drift, foreign, unmarked, unmapped: desired.unmapped, totals: totals(issues, labels, milestones, closeIssues) };
}

function count(list, pick) {
  return list.reduce((acc, x) => ({ ...acc, [pick(x)]: (acc[pick(x)] ?? 0) + 1 }), {});
}

function totals(issues, labels, milestones, closeIssues) {
  const groups = [...new Set(issues.map((i) => i.group ?? 'none'))];
  return {
    milestones: count(milestones, (m) => m.action),
    labels: count(labels, (l) => l.action),
    issues: count(issues, (i) => i.action),
    byGroup: Object.fromEntries(groups.map((g) => [g, count(issues.filter((i) => (i.group ?? 'none') === g), (i) => i.action)])),
    closeExisting: closeIssues.length,
  };
}

/** True when the plan would change nothing on GitHub. */
export function isNoop(plan) {
  const t = plan.totals;
  const changed = (o) => Object.entries(o).filter(([k]) => k !== 'unchanged' && k !== 'skip' && k !== 'absent-closed-milestone').reduce((n, [, v]) => n + v, 0);
  return changed(t.milestones) + changed(t.labels) + changed(t.issues) + t.closeExisting === 0;
}

/** Planned writes: label, milestone and issue changes plus section 5.12 close rows (a skip is not a write). */
export function writeCount(plan) {
  const t = plan.totals;
  const n = (o) => Object.entries(o).filter(([k]) => !['unchanged', 'skip', 'absent-closed-milestone'].includes(k)).reduce((a, [, v]) => a + v, 0);
  return n(t.milestones) + n(t.labels) + n(t.issues) + t.closeExisting;
}
