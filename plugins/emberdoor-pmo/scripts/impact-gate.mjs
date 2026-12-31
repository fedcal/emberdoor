#!/usr/bin/env node
/**
 * impact-gate — does every requirement that touches a price, personal data, a market or a policy name the
 * departments that must act?
 *
 *   node impact-gate.mjs <file.json> [--changes <folder>] [--root <dir>] [--json]
 *
 * The file holds requirement.v1 artifacts, or a backlog as `gh issue list --json number,title,body` writes it. An
 * item that touches one of the four cites a change-impact.v1 manifest of the folder (`changes` when you name none)
 * as `impact:<id>`: a requirement in `tracesTo`, an issue in its text. An item that only mentions the subject says
 * `impact:none: <why>`, and that is printed for a person to read.
 *
 * EXIT CODES: 0 nothing found · 1 an item is rejected · 2 could not measure: no file, no item in it, or a manifest
 * that cannot be read. The words are in data/impact-terms.json. Node >= 22, standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { args, createCheck, projectText } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel } from '../lib/kernel.mjs';

const LIMIT = 'It finds subjects by their words, so an item in other words is not seen. A valid manifest is not a complete one.';
const { subjects } = JSON.parse(fs.readFileSync(new URL('../data/impact-terms.json', import.meta.url), 'utf8'));
const CITED = /impact:\s?(none\s*:\s*[^\n]+|[A-Za-z0-9][A-Za-z0-9._-]*)/gi;
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');

/** Every country and region the runtime names, in English and Italian, and the wider areas people sell to. */
const COUNTRIES = (() => {
  const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const codes = letters.flatMap((a) => letters.map((b) => a + b));
  const names = ['en', 'it'].flatMap((l) => { const of = new Intl.DisplayNames([l], { type: 'region', fallback: 'none' }); return codes.map((c) => of.of(c)); });
  return [...new Set([...names.filter(Boolean), 'Europe', 'Europa', 'the EU', 'EU', 'UE', 'UK', 'USA', 'US', 'Asia', 'Africa', 'Latin America', 'America', 'Middle East', 'Medio Oriente'])].sort((a, b) => b.length - a.length);
})();
/** Without regard to case, except the name of a country: "us" and "it" are words. */
const patternsOf = (s) => (s.patterns ?? []).map((p) => (p.includes('<country>') ? new RegExp(p.replace(/launch|open|expand|sell|shipping|ship|enter|available|roll|deliver|lanci|apri|vend|espand|spedi|entra|disponibil/g, (w) => `[${w[0].toUpperCase()}${w[0]}]${w.slice(1)}`).replace('<country>', `(${COUNTRIES.map(escape).join('|')})`), 'u') : new RegExp(p, 'iu')));

/** The subjects a text touches, each with the word that says so. */
export function touched(text) {
  return subjects.flatMap((s) => {
    const m = new RegExp(`(?<!\\p{L})(${s.terms.map(escape).join('|')})(?!\\p{L})`, 'iu').exec(text);
    if (m) return [{ ...s, word: m[1].toLowerCase() }];
    const other = patternsOf(s).map((re) => re.exec(text)).find(Boolean);
    return other ? [{ ...s, word: other[0].replace(/\s+/g, ' ') }] : [];
  });
}

/** An item as { name, text, cites[] }, or null when it is neither a requirement nor an issue. */
function itemOf(x) {
  if (x?.schema === 'requirement.v1') {
    const text = [x.title, x.userStory, ...(x.acceptanceCriteria ?? []).flatMap((c) => [c?.given, c?.when, c?.then])].join('\n');
    return { name: String(x.id), text, cites: (x.tracesTo ?? []).join('\n') };
  }
  if (typeof x?.title !== 'string' || x.number === undefined) return null;
  const body = String(x.body ?? '');
  return { name: `#${x.number}`, text: `${x.title}\n${body.replace(CITED, '')}`, cites: body };
}

function manifests(check, kernel, root, folder) {
  const dir = path.join(root, folder);
  const known = new Map();
  for (const file of fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []) {
    const rel = `${folder}/${file}`;
    const read = projectText(root, rel);
    let doc;
    try { doc = JSON.parse(read.text); } catch { check.unmeasured(read.error ?? `${rel} is not JSON`); known.unread = true; continue; }
    if (doc?.schema !== 'change-impact.v1') continue;
    const wrong = kernel.contractProblems('change-impact.v1', doc);
    known.set(doc.id, { file: rel, event: doc.change?.event, departments: (doc.departments ?? []).map((d) => d?.department), wrong, links: kernel.data('change-links') });
  }
  return known;
}

/** A project may name a department of its own, so this is for a person to read: it never changes the exit code. */
function checkDepartments(check, id, { departments, event, links }) {
  for (const d of departments) if (!links.departments.some((x) => x.id === d)) check.fact(`to look at  impact:${id}: ${d} is not a department of the change table. Is it one of yours, or a mistake?`);
  const absent = (links.events.find((e) => e.id === event)?.act ?? []).filter((d) => !departments.includes(d));
  if (absent.length) check.fact(`to look at  impact:${id} leaves out ${absent.join(', ')}, which usually must act on ${event}`);
}

function checkItem(check, item, known, folder) {
  const subjectsHere = touched(item.text);
  if (!subjectsHere.length) return;
  const cites = [...item.cites.matchAll(CITED)].map((m) => m[1].trim());
  const none = cites.find((c) => /^none\s*:/i.test(c));
  if (none) { check.fact(`${item.name} says ${none.replace(/^none\s*:\s*/i, 'no department must act: ')}`); return; }
  const cited = cites.map((id) => [id, known.get(id)]);
  for (const [id, m] of cited) {
    if (!m) (known.unread ? check.doubt : check.find)('manifest-missing', `${item.name} cites impact:${id}, and ${folder}/ has no manifest with that id`);
    else if (m.wrong.length) check.find('manifest-not-valid', `${m.file}: ${m.wrong.slice(0, 3).join('; ')}`);
  }
  for (const [id, m] of cited) if (m && !m.wrong.length) checkDepartments(check, id, m);
  for (const s of subjectsHere) {
    if (!cites.length) check.find('no-manifest', `${item.name} touches ${s.id} ("${s.word}") and names no manifest: write the departments that must act in ${folder}/, and cite impact:<id>`);
    else if (s.events && cited.every(([, m]) => m && !s.events.includes(m.event))) check.find('another-change', `${item.name} touches ${s.id} ("${s.word}") and no manifest it cites is about ${s.events.join(' or ')}`);
  }
}

async function main([file, ...argv]) {
  const o = args(argv, { values: ['changes', 'root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error || !file || file.startsWith('--')) { check.unmeasured(o.error ?? 'name the file of requirements or of backlog items first'); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  const read = projectText(root, file);
  let data;
  try { data = JSON.parse(read.text); } catch { check.unmeasured(read.error ?? `${file} is not JSON`); return done(); }
  const items = [].concat(data).map(itemOf);
  if (!items.length || items.includes(null)) { check.unmeasured(`${file} has ${items.length ? 'an entry that is neither a requirement.v1 nor an issue with number and title' : 'no item'}`); return done(); }
  const folder = (o.changes ?? 'changes').replace(/\/+$/, '');
  const known = manifests(check, kernel, root, folder);
  for (const item of items) checkItem(check, item, known, folder);
  check.fact(`${items.length} item(s) read, ${items.filter((i) => touched(i.text).length).length} touch a price, personal data, a market or a policy`);
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
