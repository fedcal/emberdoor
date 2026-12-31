/**
 * Sentences in public text that say what only a person or a body may say (REQ-CONS-IND-009, -034): the phrases of the
 * reserved acts and those of the chosen packs. A phrase is found, its truth is not judged.
 */
import { EXIT } from './project.mjs';

const DEFAULT_PATHS = ['README*.md', 'docs/**/*.{md,mdx}', 'site/src/content/**/*.{md,mdx}', '*.html', 'public/**/*.html'];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const NOT = /\b(?:not|never|no|cannot|can't|doesn't|does not|isn't|without|non|mai|nessun[ao]?|senza)\b[^.!?;:]{0,60}$/i;
const SOURCE = /^\s*>?\s*(?:[—–-]{1,2}\s*\S|(?:source|fonte|from)\s*:)/i;

/** Lines inside a quotation that names its source within the next lines are quoted, not claimed. */
function quoted(lines, i) {
  if (!/^\s*>/.test(lines[i])) return false;
  let j = i;
  while (j + 1 < lines.length && /^\s*>/.test(lines[j + 1])) j += 1;
  return [lines[j], lines[j + 1] ?? '', lines[j + 2] ?? ''].some((l) => SOURCE.test(l.replace(/^\s*>\s?/, '')));
}

export function claimsIn(text, rules, kit) {
  const lines = text.split(/\r?\n/);
  const own = rules.flatMap((r) => r.phrases.map((p) => ({ rule: r, phrase: p, re: new RegExp(`(?<![\\p{L}\\p{N}])${esc(p).replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, 'giu') })));
  const hits = [];
  for (const { rule, phrase, re } of own) for (const m of text.matchAll(re)) {
    const line = text.slice(0, m.index).split('\n').length;
    const before = text.slice(Math.max(0, m.index - 80), m.index).replace(/\s+/g, ' ');
    hits.push({ line, rule: rule.id, phrase, why: rule.why, kind: quoted(lines, line - 1) ? 'quoted' : NOT.test(before) ? 'denied' : 'claim' });
  }
  for (const c of kit.findClaims(text)) if (!hits.some((h) => h.line === c.line)) hits.push({ line: c.line, rule: c.act, phrase: c.phrase, why: 'It is a reserved act: a person or a body says it.', kind: quoted(lines, c.line - 1) ? 'quoted' : 'claim' });
  return hits.sort((a, b) => a.line - b.line);
}

/** { files, hits, missing }: `missing` are configured paths that match no file. */
export function scanClaims(project, kernel, paths = null) {
  const configured = paths?.length ? paths : project.cfg.industry?.claimScanPaths;
  const globs = configured ?? DEFAULT_PATHS;
  const missing = (configured ?? []).filter((g) => !project.kit.files(project.root, [g]).files.length);
  const { files } = project.kit.files(project.root, globs);
  const rules = project.packs.flatMap((p) => p.doc.forbiddenClaims ?? []);
  const unread = [];
  const hits = files.flatMap((f) => {
    const text = kernel.readInside(project.root, `${project.root}/${f}`);
    if (text === null) { unread.push(f); return []; }
    return claimsIn(text, rules, project.kit).map((h) => ({ file: f, ...h }));
  });
  return { files, hits, missing: [...missing, ...unread], configured: Boolean(configured) };
}

export function claimsCommand(project, kernel, paths, { json }, out, errOut) {
  const r = scanClaims(project, kernel, paths);
  const claims = r.hits.filter((h) => h.kind === 'claim');
  const purpose = project.decisions.find((d) => d.settles?.fact === 'product.medical-purpose' && d.state === 'recorded');
  const against = purpose?.record.answer === 'no-medical-purpose' ? claims.filter((h) => h.rule === 'medical-purpose') : [];
  if (json) out(JSON.stringify({ files: r.files.length, notFound: r.missing, claims, others: r.hits.filter((h) => h.kind !== 'claim') }, null, 2));
  else {
    for (const h of claims) out(`${h.file}:${h.line}  ${h.rule}: "${h.phrase}". ${h.why}`);
    for (const h of r.hits.filter((x) => x.kind !== 'claim')) out(`${h.file}:${h.line}  ${h.kind}, not counted: "${h.phrase}"`);
    if (against.length) out(`The text and the decision disagree: ${purpose.record.decidedBy} recorded "no medical purpose" on ${purpose.record.decidedOn}, and ${against.length} lines state one.`);
    out(`${r.files.length} files read, ${claims.length} claims.`);
  }
  if (r.missing.length) { errOut(`could-not-measure: nothing readable at ${r.missing.join(', ')}`); return EXIT.notMeasured; }
  if (!r.files.length) { errOut('could-not-measure: no public text was found. Name it in industry.claimScanPaths.'); return EXIT.notMeasured; }
  return claims.length ? EXIT.found : EXIT.clean;
}
