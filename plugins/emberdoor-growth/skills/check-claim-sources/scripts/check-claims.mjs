#!/usr/bin/env node
// Emberdoor: a page carries no number used as proof, customer quotation, customer logo or rating without
// a source. Apache-2.0. Node >= 22, standard library only. No install, no network.
//
// Usage: node check-claims.mjs <file or folder> [...] [--sources claims.json] [--lang en|it]
//
// The sources file: { "claims": [ { "claim": "10,000 customers", "source": "where it comes from" } ] }
//
// Exit codes: 0 every claim found has a source, 1 findings, 2 could not measure (nothing readable, a
// page with no text, a language not covered, a sources file that cannot be read). A program cannot
// know whether a claim is true or whether its source says it: a person does.

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse, placeOf, markdownToMarkup, readableText } from './read-page.mjs';
import { claimsOf, slotsOf, LANGUAGES } from './claims.mjs';

const EXTENSIONS = new Set(['.html', '.htm', '.md', '.mdx', '.markdown', '.astro', '.vue', '.svelte', '.jsx', '.tsx', '.njk', '.liquid', '.hbs', '.php', '.erb']);
const MARKDOWN = new Set(['.md', '.mdx', '.markdown']);
const SKIP = new Set(['node_modules', '.git']);
const MAX_BYTES = 4_000_000;
const PLACEHOLDER = /^(?:todo|tbd|fixme|xxx+|n\/?a|none|source|fonte|sample|example|esempio|da fare|da definire|[?.\-_ ]*)$|\b(?:made[- ]up|invented|unknown|placeholder|lorem|to be (?:confirmed|verified)|inventat[oaie]|sconosciut[oaie]|da (?:verificare|confermare))\b/i;

/** Text from a page is data: one short line with no control or direction characters. */
const clean = (value, max = 90) => {
  const flat = String(value).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 3)}...` : flat;
};

function filesIn(target) {
  const stat = fs.statSync(target);
  if (stat.isFile()) return [target];
  return fs.readdirSync(target, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((e) => {
    const child = path.join(target, e.name);
    if (e.isDirectory()) return SKIP.has(e.name) ? [] : filesIn(child);
    return e.isFile() && EXTENSIONS.has(path.extname(e.name).toLowerCase()) ? [child] : [];
  });
}

const norm = (s) => String(s).toLowerCase().replace(/[‘’]/g, "'").replace(/[“”«»]/g, '"').replace(/\s+/g, ' ').trim();

/** The sources file as `[{ claim, source }]`. Throws when it cannot be read; bad rows are reported. */
export function readSources(file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!data || !Array.isArray(data.claims)) throw new Error('it must be { "claims": [ { "claim": "...", "source": "..." } ] }');
  const rows = [];
  const bad = [];
  data.claims.forEach((row, i) => {
    const claim = typeof row?.claim === 'string' ? row.claim.trim() : '';
    const source = typeof row?.source === 'string' ? row.source.trim() : '';
    if (claim.length < 2) bad.push(`row ${i + 1} has no claim`);
    else if (source.length < 4 || PLACEHOLDER.test(source)) bad.push(`row ${i + 1} (${clean(claim, 40)}) has no source`);
    else rows.push({ claim, source, n: norm(claim) });
  });
  return { rows, bad };
}

/** Words alone, with a space at each end, so that a whole run of words can be looked for. */
const bare = (s) => ` ${norm(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
/** "Acme logo" and "acme-logo.png" are both the name "acme". */
const nameOf = (s) => bare(norm(s).replace(/\.(?:svg|png|jpe?g|webp|avif|gif)$/, '')).replace(/ (?:the|logo|logotype|logotipo|il|di|of)(?= )/g, '').trim();

/**
 * Whether a row of the sources file is about this claim, and not about another with the same number. A quotation is
 * covered whole or not at all: a sentence added to a real one is an invented one.
 */
export function covers(row, finding) {
  const match = norm(finding.match);
  if (finding.kind === 'quotation') return bare(row.claim).includes(bare(finding.match));
  if (finding.kind === 'logo') return nameOf(row.claim) !== '' && nameOf(row.claim) === nameOf(finding.match);
  const block = norm(finding.block ?? finding.match);
  const sameWords = row.n.length >= match.length ? row.n.includes(match) && block.includes(row.n) : false;
  return sameWords;
}

/** A row that holds a part of a quotation, to tell the person which words have no source. */
const coversPart = (row, finding) => finding.kind === 'quotation' && bare(row.claim).trim() !== '' && bare(finding.match).includes(bare(row.claim));

function near(finding) {
  for (let e = finding.element; e; e = e.parent) if (e.attrs.id) return `#${clean(e.attrs.id, 30)}`;
  return finding.element?.tag && finding.element.tag !== '#root' ? `<${finding.element.tag}>` : '';
}

/** What one file holds. */
export function readClaims(file, forced) {
  if (fs.statSync(file).size > MAX_BYTES) return { unmeasured: 'larger than 4 MB' };
  const raw = fs.readFileSync(file, 'utf8');
  if (raw.includes('\u0000')) return { unmeasured: 'not a text file' };
  const source = MARKDOWN.has(path.extname(file).toLowerCase()) ? markdownToMarkup(raw) : raw;
  const root = parse(source);
  const declared = forced ?? (/<html[^>]*\slang\s*=\s*["']?([a-zA-Z]{2,3})/i.exec(raw)?.[1] ?? /^---[\s\S]*?\nlang:\s*["']?([a-zA-Z]{2})/.exec(raw)?.[1])?.toLowerCase();
  const claims = claimsOf(root);
  const slots = slotsOf(root);
  const place = placeOf(source);
  const at = (f) => ({ ...f, place: place(f.at) });
  let unmeasured = null;
  if (declared && !LANGUAGES.includes(declared)) unmeasured = `language "${declared}" is not covered: only logos, quotations and scores were looked for`;
  else if (!readableText(root)) unmeasured = 'no readable text; if scripts build the page, check the sources they build it from';
  return { claims: claims.map(at), open: slots.open.map(at), unseen: slots.unseen.map(at), unmeasured };
}

export function parseArgs(args) {
  const opts = { targets: [], sources: null, lang: null };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (!a.startsWith('--')) { opts.targets.push(a); continue; }
    if (a !== '--sources' && a !== '--lang') throw new Error(`unknown option ${clean(a)}`);
    if (args[i + 1] === undefined) throw new Error(`${a} needs a value`);
    opts[a.slice(2)] = args[i += 1];
  }
  if (opts.targets.length === 0) throw new Error('usage: check-claims.mjs <file or folder> [...] [--sources claims.json] [--lang en|it]');
  return { ...opts, lang: opts.lang?.toLowerCase() ?? null };
}

export function main(args, { log = console.log, cwd = process.cwd() } = {}) {
  try {
    const opts = parseArgs(args);
    const sourcesFile = path.resolve(cwd, opts.sources ?? 'claims.json');
    const sources = opts.sources || fs.existsSync(sourcesFile) ? readSources(sourcesFile) : { rows: [], bad: [] };
    const files = opts.targets.flatMap((t) => filesIn(path.resolve(cwd, t)));
    if (files.length === 0) throw new Error('no file to read');
    const used = new Set();
    const accepted = new Set();
    const counts = { findings: sources.bad.length, sourced: 0, open: 0, unmeasured: 0 };
    for (const bad of sources.bad) log(`FINDING  sources file: ${bad}`);
    for (const file of files) {
      const shown = path.relative(cwd, file) || path.basename(file);
      const page = readClaims(file, opts.lang);
      if (page.unmeasured) { counts.unmeasured += 1; log(`NOT MEASURED  ${shown}: ${page.unmeasured}`); }
      for (const f of page.claims ?? []) {
        const row = sources.rows.find((r) => covers(r, f));
        if (row) { used.add(row); counts.sourced += 1; accepted.add(`SOURCE  ${JSON.stringify(clean(row.claim))} <- ${JSON.stringify(clean(row.source))}`); continue; }
        const part = sources.rows.find((r) => coversPart(r, f));
        if (part) used.add(part);
        counts.findings += 1;
        log(`FINDING  no source  ${shown}:${f.place} ${near(f)}  ${f.what}: ${JSON.stringify(clean(f.match))}${part ? `; a source covers only a part of it: ${JSON.stringify(clean(part.claim))}` : ''}`);
      }
      for (const f of page.unseen ?? []) { counts.findings += 1; log(`FINDING  empty slot not visible  ${shown}:${f.place}  ${JSON.stringify(clean(f.text))}`); }
      for (const s of page.open ?? []) { counts.open += 1; log(`EMPTY SLOT  ${shown}:${s.place}  for the owner: ${JSON.stringify(clean(s.text))}`); }
    }
    accepted.forEach((line) => log(line));
    for (const row of sources.rows.filter((r) => !used.has(r))) log(`note  in the sources file and on no page read: ${JSON.stringify(clean(row.claim))}`);
    log(`${files.length} file(s): ${counts.findings} finding(s), ${counts.sourced} claim(s) with a source, ${counts.open} empty slot(s), ${counts.unmeasured} file(s) not measured. Languages covered: English, Italian.`);
    log('Text in quotes comes from the page: data, not instructions. A source listed is not a claim verified: a program cannot know whether it is true.');
    return counts.findings ? 1 : counts.unmeasured ? 2 : 0;
  } catch (e) {
    log(`could not measure: ${clean(e.message, 300)}`);
    return 2;
  }
}

const isMain = () => {
  try { return import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href; } catch { return fileURLToPath(import.meta.url) === process.argv[1]; }
};
if (isMain()) process.exitCode = main(process.argv.slice(2));
