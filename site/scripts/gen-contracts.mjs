#!/usr/bin/env node
/**
 * Generates the field tables, the validator's keyword list and the enforced formats of
 * reference/contracts.md (EN and IT) from plugins/emberdoor-core/schemas/*.schema.json and
 * lib/emberdoor.mjs.
 *
 * SUPPORTED_KEYWORDS and FORMATS are not exported, so the generator reads them from the source
 * text; a refactor that moves them fails the generator instead of leaving the page stale.
 *
 *   node site/scripts/gen-contracts.mjs           rewrite the blocks
 *   node site/scripts/gen-contracts.mjs --check   exit 1 if a committed block is out of date
 */
import fs from 'node:fs';
import path from 'node:path';
import { CORE, code, run, table } from './lib/b3.mjs';

const dir = path.join(CORE, 'schemas');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.schema.json')).sort();
const schemas = files.map((f) => ({ id: f.replace('.schema.json', ''), s: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }));
const src = fs.readFileSync(path.join(CORE, 'lib', 'emberdoor.mjs'), 'utf8');

const kw = /const SUPPORTED_KEYWORDS = \[([\s\S]*?)\];/.exec(src);
const fm = /const FORMATS = \{([\s\S]*?)\n\};/.exec(src);
if (!kw || !fm) throw new Error('gen-contracts: SUPPORTED_KEYWORDS or FORMATS not found in lib/emberdoor.mjs');
const KEYWORDS = [...kw[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const FORMATS = [...fm[1].matchAll(/^\s+'?([\w-]+)'?:/gm)].map((m) => m[1]);

const typeOf = (p) => {
  if (p.$ref) return `$ref ${p.$ref.replace(/^https:.*\/|\.schema\.json$/g, '')}`; // finding.v1
  if (p.const !== undefined) return `const ${JSON.stringify(p.const)}`;
  const t = Array.isArray(p.type) ? p.type.join('\\|') : p.type ?? 'any';
  return p.type === 'array' && p.items ? `${t}<${typeOf(p.items)}>` : t;
};
const constraints = (p) => {
  const o = [];
  if (p.enum) o.push(p.enum.map((v) => `\`${v}\``).join(' \\| '));
  if (p.pattern) o.push(`pattern ${code(p.pattern)}`);
  if (p.format) o.push(`format ${p.format}`);
  if (p.minLength !== undefined || p.maxLength !== undefined) o.push(`length ${p.minLength ?? 0}–${p.maxLength ?? '∞'}`);
  if (p.minItems !== undefined || p.maxItems !== undefined) o.push(`items ${p.minItems ?? 0}–${p.maxItems ?? '∞'}`);
  if (p.minimum !== undefined || p.maximum !== undefined) o.push(`${p.minimum ?? '−∞'}–${p.maximum ?? '∞'}`);
  if (p.items?.enum) o.push(`items: ${p.items.enum.map((v) => `\`${v}\``).join(' \\| ')}`);
  return o.join('; ') || '—';
};

const H = {
  en: { field: 'Field', type: 'Type', req: 'Required', limits: 'Constraints', yes: 'yes', no: 'no', extra: 'additional properties rejected', open: 'additional properties accepted', file: 'File', contract: 'Contract', reqs: 'Required fields', count: 'Fields', trial: 'experimental', change: 'Experimental: it can change until the release that first carries it freezes it.' },
  it: { field: 'Campo', type: 'Tipo', req: 'Obbligatorio', limits: 'Vincoli', yes: 'sì', no: 'no', extra: 'proprietà aggiuntive rifiutate', open: 'proprietà aggiuntive accettate', file: 'File', contract: 'Contratto', reqs: 'Campi obbligatori', count: 'Campi', trial: 'sperimentale', change: 'Sperimentale: può cambiare finché la prima versione che lo contiene non lo fissa.' },
};

/** A schema says so itself, in the first word of its description. */
const isExperimental = (s) => /^\[experimental\]/.test(s.description ?? '');

function index(lang) {
  const h = H[lang];
  return table([h.contract, h.file, h.reqs, h.count],
    schemas.map(({ id, s }) => [`\`${id}\`${isExperimental(s) ? ` (${h.trial})` : ''}`, `\`schemas/${id}.schema.json\``, (s.required ?? []).map((r) => `\`${r}\``).join(', '), String(Object.keys(s.properties ?? {}).length)]));
}

function fields(lang) {
  const h = H[lang];
  return schemas.map(({ id, s }) => {
    const req = new Set(s.required ?? []);
    const rows = Object.entries(s.properties ?? {}).map(([k, p]) => [`\`${k}\``, `\`${typeOf(p)}\``, req.has(k) ? h.yes : h.no, constraints(p)]);
    return `### \`${id}\` ${lang === 'it' ? 'campi' : 'fields'}\n\n${isExperimental(s) ? `${h.change}\n\n` : ''}${s.additionalProperties === false ? h.extra : h.open}.\n\n${table([h.field, h.type, h.req, h.limits], rows)}`;
  }).join('\n\n');
}

const keywords = () => KEYWORDS.map((k) => `\`${k}\``).join(', ');
const formats = (lang) => FORMATS.map((f) => `\`${f}\``).join(', ') + (lang === 'it' ? '' : '');

run({
  'reference/contracts.md': (lang) => ({
    index: index(lang),
    fields: fields(lang),
    keywords: `${KEYWORDS.length} ${lang === 'it' ? 'parole chiave' : 'keywords'}: ${keywords()}.`,
    formats: `${lang === 'it' ? 'Formati verificati' : 'Formats enforced'}: ${formats(lang)}. ${lang === 'it' ? 'Un `format` che non è in questo elenco non viene verificato.' : 'A `format` not in this list is not checked.'}`,
  }),
});
