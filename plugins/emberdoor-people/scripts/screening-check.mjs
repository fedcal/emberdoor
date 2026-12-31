#!/usr/bin/env node
/**
 * screening-check — is there a script or a prompt here that ranks, scores or filters job applicants?
 *
 *   node screening-check.mjs <file or folder> [...] [--root <dir>] [--json]
 *
 * A file is named when it speaks of hiring, and a passage of it puts applicants and a word such as rank, score,
 * shortlist or reject together. With --json, `signals` holds one signal.v1 addressed to emberdoor-legal: what was seen
 * and a question. It never says whether the use is allowed. Regulation (EU) 2024/1689, Annex III, point 4(a) names systems
 * used to filter applications and evaluate candidates; what follows from that is for the owner of the question.
 *
 * It finds words, in English and Italian: a file written another way passes unseen.
 * EXIT CODES: 0 nothing found · 1 something found · 2 could not measure: nothing readable to look at, or too much.
 * Node >= 22, standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { args, createCheck, projectText } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';

const LIMIT = 'This finds words. Finding none does not mean that no tool ranks people here, for example a service you buy.';
const TEXT = /\.(md|mdx|txt|prompt|py|js|mjs|cjs|ts|tsx|jsx|java|rb|go|php|sql|json|ya?ml|toml|sh|ipynb)$/i;
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', '.venv', 'vendor']);
const MAX_FILES = 5000;
const NEAR = 160;
const HIRING = /\b(?:hiring|recruit\w*|job (?:ad|posting|application|description|opening)s?|vacanc(?:y|ies)|CVs?|r[ée]sum[ée]s|curricul(?:um|a)|applicants?|assunzion\w+|colloqui\w*|selezione del personale)\b/i;
const PEOPLE = /\b(?:candidates?|applicants?|CVs?|r[ée]sum[ée]s|curricul(?:um|a)|candidat[oiae])\b/gi;
const RANKS = /\b(?:rank(?:s|ed|ing)?|scor(?:e|es|ed|ing)|rat(?:e|es|ed|ing)|shortlist\w*|reject\w*|filter(?:s|ed|ing)?|sort(?:s|ed|ing)?|(?:best|top|strongest|weakest) (?:\d+ )?(?:candidate|applicant|CV)s?|classific\w+|punteggi\w*|graduatori\w+|ordina\w*|scart\w+|preselezion\w+)\b/gi;
const NEGATED = /\b(?:do not|don't|never|must not|cannot|not to|no|non|mai|senza)\s+(?:\w+\s+){0,3}$/i;

/** The lines where applicants and a ranking word stand together. Only the word is kept: the line may name a person. */
export function rankingLines(text) {
  if (!HIRING.test(text)) return [];
  const people = [...text.matchAll(PEOPLE)].map((m) => m.index);
  const hits = [...text.matchAll(RANKS)].filter((m) => people.some((p) => Math.abs(p - m.index) <= NEAR) && !NEGATED.test(text.slice(Math.max(0, m.index - 40), m.index)));
  const words = new Map();
  for (const m of hits) { const n = text.slice(0, m.index).split(/\r?\n/).length; words.set(n, [...(words.get(n) ?? []), m[0].toLowerCase()]); }
  return [...words].map(([line, found]) => ({ line, text: [...new Set(found)].join(', ') }));
}

function* walk(root, rel) {
  const stat = fs.lstatSync(path.join(root, rel));
  if (stat.isFile()) yield rel;
  else if (stat.isDirectory()) for (const name of fs.readdirSync(path.join(root, rel)).sort()) if (!SKIP.has(name)) yield* walk(root, path.join(rel, name));
}

/** One signal for the whole run: the owner gets one question, with every place to look at. */
function signal(places) {
  const files = [...new Set(places.map((p) => p.file))];
  return {
    schema: 'signal.v1', producedBy: 'screening-check.signals', id: 'applicant-ranking', domain: 'legal', suggestedOwner: 'emberdoor-legal',
    claim: `${files.length} file${files.length === 1 ? '' : 's'} put job applicants together with ranking, scoring or filtering.`,
    basis: 'observed', evidence: places.slice(0, 10).map((p) => ({ kind: 'file', ref: `${p.file}:${p.line}`, excerpt: p.text })),
    asksFor: 'Is this a system that selects people (profile fact product.ai-decisions-about-people), and what must exist before anybody uses it?',
    urgency: 'blocking', trigger: 'screening-check.mjs, run over the scripts and prompts used for hiring',
  };
}

function main(argv) {
  const targets = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--root');
  const o = args(argv.filter((a) => !targets.includes(a)), { values: ['root'], flags: ['json'] });
  const check = createCheck();
  const root = path.resolve(o.root ?? process.cwd());
  if (o.error || !targets.length) check.unmeasured(o.error ?? 'name the files or folders to read');
  const files = [];
  for (const t of o.error ? [] : targets) {
    try { for (const f of walk(root, t)) if (TEXT.test(f)) files.push(f); } catch (e) { check.unmeasured(`${t} cannot be read (${e.code ?? 'error'})`); }
  }
  if (!files.length && targets.length) check.unmeasured('there is no text file to read there');
  if (files.length > MAX_FILES) check.unmeasured(`more than ${MAX_FILES} files: name a smaller folder`);
  let withText = 0;
  const places = files.slice(0, MAX_FILES).flatMap((file) => {
    const read = projectText(root, file);
    if (read.error && !/is empty$/.test(read.error)) check.unmeasured(read.error);
    if (read.text) withText += 1;
    return rankingLines(read.text ?? '').map((l) => ({ file: file.split(path.sep).join('/'), ...l }));
  });
  for (const p of places) check.find('ranks-applicants', `${p.file}:${p.line}: ${p.text}`);
  if (files.length && !withText) check.unmeasured('every file there is empty or could not be read');
  check.fact(`${withText} file(s) read`);
  return check.finish({ limit: LIMIT, json: o.json, extra: { signals: places.length ? [signal(places)] : [] } });
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
