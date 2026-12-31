#!/usr/bin/env node
/**
 * screening-check — is there a script or a prompt here that ranks, scores or filters job applicants?
 *
 *   node screening-check.mjs <file or folder> [...] [--root <dir>] [--json]
 *
 * A file is named when a passage of it puts applicants and a word such as rank, score, compare, best or reject together. A
 * file name that may be an applicant's ("CV Name Surname.txt") is not printed: its place in the list is. With --json, `signals` holds one signal.v1 addressed to emberdoor-legal: what was seen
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
/** Words that are about applicants wherever they stand. `candidate` and a lower-case `cv` also belong to search, builds, votes and statistics. */
const HIRING = /\b(?:hiring|hire|recruit\w*|job (?:ad|posting|application|description|opening)s?|vacanc(?:y|ies)|r[ée]sum[ée]s|r[ée]sumé|curricul(?:um|a)|applicants?|interviews?|role|assun\w+|assum\w+|colloqui\w*|selezione del personale)\b/i;
const HIRING_CV = /\bCVs?\b/;
const ELSEWHERE = /retriev|re-?rank|embedding|\bquer(?:y|ies)\b|release candidate|build date|vector|cross.?val|sklearn|open ?cv\b|\bcv2\b|election|elector|\bvot(?:es?|ed|ing|ers?)\b|president|elezion|elettor/i;
const PEOPLE = /(?:\b(?:candidates?|applicants?|CVs?|r[ée]sum[ée]s|curricul(?:um|a)|candidat[oiae]|candidatur[ae])\b|\br[ée]sumé(?!\p{L}))/giu;
const RANKS = /\b(?:rank(?:s|ed|ing|ings)?|scor(?:e|es|ed|ing)|rat(?:e|es|ed|ing)|grad(?:e|es|ed|ing)|marks? (?:from|out of|between|of) \d+|compar(?:e|es|ed|ing|ison)|evaluat\w+|assess\w*|shortlist\w*|reject\w*|filter(?:s|ed|ing)?|sort(?:s|ed|ing)?|best(?! practices?)|worst|strongest|weakest|top (?:\d+|two|three|four|five|ten|few)|prim[ie] (?:\d+|due|tre|quattro|cinque|dieci)|top (?:candidate|applicant|CV)s?|who to hire|(?:who|which (?:candidates?|applicants?|one|CVs?)) (?:to|should (?:we|I)|do (?:we|I)) hire|order (?:the |all )?(?:candidates|applicants|CVs) by|order by|percentage match|match (?:score|percentage)|classific\w+|punteggi\w*|graduatori\w+|ordina\w*|in ordine|scart\w+|preselezion\w+|valut\w+|confront\w+|vot[oi] da|miglior\w*|peggior\w*|chi assumere|qual[ei] candidat\w+ assumere|(?:elimina\w*|esclud\w+) (?:i |gli |ogni )?candidat[oi]|percentuale di (?:corrispondenza|compatibilità))\b/gi;
const NEGATED = /\b(?:do not|don['\u2019]t|never|must not|cannot|not to|no|non|mai|senza)\s+(?:\p{L}+\s+){0,4}$/iu;
/** candidateScore and score_candidate are two words each. Lines stay where they are. */
const words = (text) => text.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').replace(/_/g, ' ');

/** The lines where applicants and a ranking word stand together. Only the word is kept: the line may name a person. */
export function rankingLines(source) {
  const text = words(source);
  if (ELSEWHERE.test(text) && !HIRING.test(text) && !HIRING_CV.test(text)) return [];
  const people = [...text.matchAll(PEOPLE)].map((m) => m.index);
  const hits = [...text.matchAll(RANKS)].filter((m) => people.some((p) => Math.abs(p - m.index) <= NEAR) && !NEGATED.test(text.slice(Math.max(0, m.index - 60), m.index)));
  const byLine = new Map();
  for (const m of hits) { const n = text.slice(0, m.index).split(/\r?\n/).length; byLine.set(n, [...(byLine.get(n) ?? []), m[0].toLowerCase()]); }
  return [...byLine].map(([line, found]) => ({ line, text: [...new Set(found)].join(', ') }));
}

/** A part of a path that may be an applicant's name: a CV, two capitalised words, or words with spaces between. */
const TWO_NAMES = /\p{Lu}\p{Ll}+[-_.]?\p{Lu}\p{Ll}+/u;
const CODE = /\.(?:py|js|mjs|cjs|ts|tsx|jsx|java|rb|go|php|sql|sh)$/i;
function place(file, i, total) {
  const parts = file.split(path.sep);
  const own = (s) => /\s/.test(s) || /(?<!\p{L})(?:cv|curriculum|r[ée]sum[ée])[-_ .]+\p{L}|\p{L}[-_ .]+(?:cv|curriculum|r[ée]sum[ée])(?!\p{L})/iu.test(s) || TWO_NAMES.test(s);
  return parts.map((s, n) => {
    if (CODE.test(s) || !own(s.replace(/\.\w+$/, ''))) return s;
    return n === parts.length - 1 ? `(name not printed, file ${i + 1} of ${total} in name order)` : '(name not printed)';
  }).join('/');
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
  const places = files.slice(0, MAX_FILES).flatMap((file, i) => {
    const read = projectText(root, file);
    const shown = place(file, i, files.length);
    if (read.error && !/is empty$/.test(read.error)) check.unmeasured(read.error.replace(file, shown));
    if (read.text) withText += 1;
    return rankingLines(read.text ?? '').map((l) => ({ file: shown, ...l }));
  });
  for (const p of places) check.find('ranks-applicants', `${p.file}:${p.line}: ${p.text}`);
  if (files.length && !withText) check.unmeasured('every file there is empty or could not be read');
  check.fact(`${withText} file(s) read`);
  return check.finish({ limit: LIMIT, json: o.json, extra: { signals: places.length ? [signal(places)] : [] } });
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
