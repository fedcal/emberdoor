// Who made each asset, where it came from and under which licence: from the rights register, else
// from the REUSE files. A clean answer says it was declared, never that the declaration is true.
import { reuseFor } from './reuse.mjs';
import { identifiers, isExpression } from './spdx.mjs';
import { defect, note, unmeasured } from './report.mjs';

const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

/** The two ends a permission can have, the row's and the licence's. Only a missing or empty one is absent. */
const endsOf = (row) => [...new Set([row.expires, row.licence?.expires]
  .filter((v) => v !== undefined && v !== null && !(typeof v === 'string' && !v.trim()))
  .map((v) => (typeof v === 'string' ? v.trim() : JSON.stringify(v))))];

const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

// The register's `licence.title` is a free title ("Licence page" in its own example). It is read as a
// licence only when it is an SPDX expression.
function fromRow(row, reuse) {
  const own = row.origin === 'made-here';
  const generated = row.origin === 'generated';
  const title = text(row.licence?.title);
  const licence = title && isExpression(title) ? title : null;
  const source = own ? 'made here' : text(row.licence?.url) ?? text(row.licence?.path);
  return {
    by: 'register',
    author: text(row.holder),
    source,
    licence: licence ?? (reuse.licences.join(' AND ') || (own ? 'the project\'s own work' : null)),
    title,
    // Whether a licence is refused is judged on identifiers only.
    identified: [...(licence ? [licence] : []), ...reuse.licences],
    own,
    notCommercial: row.commercialUse === 'not-allowed',
    attribution: text(row.attribution),
    expires: endsOf(row).filter(isDay).sort()[0] ?? null,
    unreadableEnds: endsOf(row).filter((end) => !isDay(end)),
    conflict: licence && reuse.licences.length && !reuse.licences.some((l) => identifiers(l).includes(licence.toLowerCase()))
      ? `the register says ${licence} and the REUSE files say ${reuse.licences.join(', ')}` : null,
    ai: generated ? 'yes' : reuse.ai ?? 'not stated',
    aiConflict: generated && reuse.ai === 'no',
  };
}

const fromReuse = (reuse) => ({
  by: 'REUSE',
  author: reuse.authors.join('; ') || null,
  source: 'not stated',
  licence: reuse.licences.join(' AND ') || null,
  title: null,
  identified: reuse.licences,
  own: false,
  notCommercial: false,
  attribution: null,
  expires: null,
  unreadableEnds: [],
  conflict: null,
  ai: reuse.ai ?? 'not stated',
  aiConflict: false,
});

function judgeRefused(report, file, d, refused) {
  if (!refused?.length || !d.licence) return;
  if (!d.identified.length && !d.own) {
    unmeasured(report, file, `cannot tell whether it is refused: no licence identifier (the register title is "${d.title}")`);
    return;
  }
  for (const licence of d.identified) {
    const bad = identifiers(licence).find((l) => refused.includes(l));
    if (bad) { defect(report, file, `licence ${licence} is on the refused list (${bad})`); return; }
  }
}

/** One asset: its declaration, with a defect for each thing nobody can account for. */
export function judgeAsset(report, asset, { root, tomls, rows, refused, today }) {
  const reuse = reuseFor(root, tomls, asset.file);
  const mine = rows.filter((r) => r.file === asset.file);
  const say = (message) => defect(report, asset.file, message);
  if (mine.length > 1) say('has two rows in the register');
  if (!mine.length && !reuse.authors.length && !reuse.licences.length) {
    say(`nobody recorded where it came from: add a row to the rights register or a ${asset.file.split('/').pop()}.license file`);
    return { ...asset, ai: reuse.ai ?? 'not stated' };
  }
  const d = mine.length ? fromRow(mine[0], reuse) : fromReuse(reuse);
  if (!d.licence) say(d.title ? `"${d.title}" is not an SPDX identifier: write one in licence.title, or add a .license file` : `no licence in the ${d.by}`);
  for (const found of reuse.licences.filter((l) => !isExpression(l))) say(`"${found}" in the REUSE files is not an SPDX identifier`);
  if (!d.author) say(`no author or rights holder in the ${d.by}`);
  if (!d.source) say('no source in the register: the page or file that gives the permission');
  if (d.conflict) say(d.conflict);
  if (d.aiConflict) say('the register says it was generated and the side file says AI-Made: no');
  for (const end of d.unreadableEnds) unmeasured(report, asset.file, `the end of the permission, "${end}", is not a day written YYYY-MM-DD`);
  if (d.expires && d.expires < today) say(`the permission ended on ${d.expires}`);
  if (d.notCommercial) note(report, `${asset.file}: recorded as not for commercial use`);
  judgeRefused(report, asset.file, d, refused);
  return { ...asset, ...d };
}

/** Rows that name an asset with other capital letters than the file has. */
export function rowCase(report, rows, files) {
  const byLower = new Map(files.map((f) => [f.toLowerCase(), f]));
  const all = new Set(files);
  for (const r of rows) {
    const near = typeof r.file === 'string' && !all.has(r.file) ? byLower.get(r.file.toLowerCase()) : null;
    if (near) defect(report, r.file, `the register writes this path with other capital letters than the file: ${near}`);
  }
}

export const refusedList = (report, value) => {
  if (Array.isArray(value) && value.every((v) => typeof v === 'string')) return value.map((v) => v.toLowerCase());
  unmeasured(report, 'games.assets.refusedLicences', 'which licences do you refuse? Give a list, for example ["CC-BY-NC-4.0"], or [] to refuse none');
  return null;
};

export const credits = (assets) => {
  const cell = (v) => String(v ?? '').replace(/[\\|]/g, '\\$&').replace(/[\r\n]+/g, ' ');
  const rows = assets.map((a) => `| ${[a.file, a.author, a.licence, a.source, a.attribution, a.ai].map(cell).join(' | ')} |`);
  return `<!-- Generated by emberdoor-games from the project's declarations. Do not edit: run the check again. -->
# Credits

| File | Author or holder | Licence | Source | Credit asked for | Made with AI |
|---|---|---|---|---|---|
${rows.join('\n')}
`;
};
