#!/usr/bin/env node
// Fills the region between `<!-- gen:connectors:start -->` and `<!-- gen:connectors:end -->` in
// reference/connectors.md (EN, IT) from plugins/emberdoor-core/data/connectors.json. The catalogue's
// values and notes are data and stay in English. `--check` exits 1 when a page differs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins', 'emberdoor-core', 'data', 'connectors.json'), 'utf8'));
const check = process.argv.includes('--check');

const T = {
  en: {
    h: 'Entries', note: 'Values and notes are quoted from the data file, in English. Tool lists can be partial; each says so.',
    status: { requested: 'requested', proposed: 'proposed' }, verified: ['verified at the source', 'not counted as verified'], expires: 'read again by',
    consumers: 'used by', source: 'source', searched: 'searched', privacy: 'Privacy note', read: 'read', no: 'none listed', observed: 'Local observation, provenance',
    fields: { server: 'Server', auth: 'Sign-in', readTools: 'Read tools', outwardTools: 'Tools that act', irreversible: 'No undo', credentials: 'Credentials', personalData: 'Personal data', terms: 'Terms', licence: 'Licence', price: 'Price' },
  },
  it: {
    h: 'Voci', note: 'Valori e note sono riportati dal file di dati, in inglese. Gli elenchi di strumenti possono essere parziali; ciascuno lo dice.',
    status: { requested: 'richiesto', proposed: 'proposto' }, verified: ['verificato alla fonte', 'non contato come verificato'], expires: 'da rileggere entro il',
    consumers: 'usato da', source: 'fonte', searched: 'cercato in', privacy: 'Nota sulla privacy', read: 'letto il', no: 'nessuno elencato', observed: 'Osservazione locale, provenienza',
    fields: { server: 'Server', auth: 'Accesso', readTools: 'Strumenti di lettura', outwardTools: 'Strumenti che agiscono', irreversible: 'Senza ritorno', credentials: 'Credenziali', personalData: 'Dati personali', terms: 'Condizioni', licence: 'Licenza', price: 'Prezzo' },
  },
};

// `<` would open a tag and `|` a column.
const safe = (s) => String(s).replace(/\|/g, '/').replace(/</g, '&lt;');
const codes = (list) => list.map((t) => `\`${t}\``).join(', ');
const links = (urls) => urls.map((u, i) => `[${i + 1}](${u})`).join(' ');

function cell(name, field, t) {
  const { value } = field;
  if (value === 'unknown') return `\`unknown\`. ${safe(field.question)} (${t.searched}: ${field.searched.map((s) => (s.startsWith('https://') ? `<${s}>` : safe(s))).join(', ')}; ${field.checkedOn})`;
  let shown;
  if (Array.isArray(value)) shown = value.length ? codes(value) : t.no;
  else if (name === 'credentials') shown = [`\`${value.location}\``, value.names.length ? codes(value.names) : '', value.fileShapes.map(safe).join('; ')].filter(Boolean).join(', ');
  else if (name === 'server') shown = [`\`${value}\``, safe(field.name ?? '')].filter(Boolean).join(': ');
  else shown = safe(value);
  return `${shown}${field.note ? `. ${safe(field.note)}` : ''} (${t.source} ${links(field.source)}, ${t.read} ${field.checkedOn})`;
}

function block(locale) {
  const t = T[locale];
  const entries = doc.connectors.map((c) => {
    const head = `### ${c.name}\n\n\`${c.id}\` · ${safe(c.provider)} · ${t.status[c.status]} · ${t.verified[c.verified ? 0 : 1]} · ${t.consumers} ${c.consumers.join(', ')} · ${t.expires} ${c.expires}`;
    const rows = Object.entries(t.fields).map(([name, label]) => `- **${label}:** ${cell(name, c[name], t)}`);
    const note = c.privacyNote ? [`- **${t.privacy}** (\`${c.privacyNote.reviewedBy}\`, ${c.privacyNote.checkedOn}): ${safe(c.privacyNote.note)}`] : [];
    const seen = (c.observations ?? []).map((o) => `- **${t.observed} \`${o.provenance}\`:** ${safe(o.seen)} ${safe(o.note)} (${o.checkedOn})`);
    return `${head}\n\n${[...rows, ...note, ...seen].join('\n')}`;
  });
  return `## ${t.h}\n\n${t.note}\n\n${entries.join('\n\n')}\n`;
}

const START = '<!-- gen:connectors:start -->';
const END = '<!-- gen:connectors:end -->';
let stale = 0;
for (const locale of ['en', 'it']) {
  const file = path.join(ROOT, 'site', 'src', 'content', 'docs', locale, 'reference', 'connectors.md');
  const current = fs.readFileSync(file, 'utf8');
  const a = current.indexOf(START); const b = current.indexOf(END);
  if (a === -1 || b === -1) { console.error(`${file}: markers missing`); process.exit(2); }
  const next = `${current.slice(0, a + START.length)}\n\n${block(locale)}\n${current.slice(b)}`;
  if (next === current) continue;
  stale += 1;
  if (check) console.error(`out of date: ${path.relative(ROOT, file)}`); else fs.writeFileSync(file, next);
}
if (check && stale) process.exit(1);
console.log(check ? 'connector pages are current' : `updated ${stale} page(s)`);
