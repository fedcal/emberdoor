/**
 * Catalogue quality (ROADMAP M103): what a skill or an agent says it is for, against the others and
 * against what it is allowed to do, and how old a fact that names its date is.
 *
 *   triggers      two skills, or two agents, that share `sharedTriggers` trigger phrases; a
 *                 description whose only "when" fits every request (trigger-phrases.mjs)
 *   lastVerified  a skill, an agent, a runbook of this repository or a plugin's data file whose date is older
 *                 than `lastVerified.maxAgeDays`: `onExpired` is "warn" or "fail"
 *   text          a bidirectional control character, or a path in a person's home folder, in a file
 *                 a plugin ships
 *   description   a YAML block scalar, which Emberdoor's readers take for the text ">" or "|"
 *   read-only     an agent described as read-only that may write files
 *
 * Settings and suppressions: scripts/data/catalogue-gate.json. A suppression is
 * `{ "check": "triggers"|"lastVerified", "files": [..], "reason": "..", "expires": "YYYY-MM-DD" }`.
 * It covers exactly the files it names, and past its day it covers nothing and is reported.
 */
import fs from 'node:fs';
import path from 'node:path';
import { onlyGenericWhen, sharedTriggers } from './trigger-phrases.mjs';

export const SETTINGS = 'scripts/data/catalogue-gate.json';
const SUPPRESSIBLE = ['triggers', 'lastVerified'];
const DAY = 86_400_000;
const TEXT = /\.(?:md|mdx|mjs|cjs|js|json|ya?ml|txt|html|css|sh|py|csv)$/i;
const BIDI = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u;
const HOME = /(?<![\w.:/-])(?:file:\/\/)?(?:\/(?:Users|home)\/|[A-Za-z]:\\{1,2}Users\\{1,2})([A-Za-z0-9._-]+)(?=[\\/])/g;
/** Not a person: made-up names of examples, and the accounts container images ship with. */
const NOBODY = new Set(['alice', 'ann', 'ada', 'bob', 'me', 'you', 'user', 'username', 'name', 'your-name', 'someone', 'example', 'shared',
  'app', 'gradle', 'jenkins', 'node', 'nonroot', 'runner', 'vscode']);
const WRITES = ['Write', 'Edit', 'MultiEdit', 'NotebookEdit'];
/** Refused only when it is granted by name: Claude Code does not ship it any more, so no agent has to deny it. */
const BY_NAME = new Set(['MultiEdit']);
const READ_ONLY = /\bread[- ]?only\b(?!\s+(?:access|replica|database|file|folder|mode|role|token|user))|\b(?:never (?:edits|writes|modifies|changes)|does not (?:edit|write|modify|change)) (?:any |the )?(?:code|file|files|source|anything)\b/i;

const posix = (p) => p.split(path.sep).join('/');
const head = (source) => /^---\r?\n([\s\S]*?)\r?\n---/.exec(source)?.[1] ?? null;
const unquoted = (v) => v.trim().replace(/^(["'])(.*)\1$/, '$2').trim();
const field = (front, name) => { const m = new RegExp(`^${name}:[ \\t]*(.*)$`, 'm').exec(front); return m ? unquoted(m[1]) : null; };

export const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

function walk(dir, skip) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  return entries.flatMap((e) => {
    if (e.isDirectory()) return skip.has(e.name) ? [] : walk(path.join(dir, e.name), skip);
    return e.isFile() ? [path.join(dir, e.name)] : [];
  });
}

/** Problems of the settings file itself. A gate with settings it cannot read has not looked. */
function settingsProblems(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return ['it is not a JSON object'];
  const problems = [];
  if (!Number.isInteger(s.sharedTriggers) || s.sharedTriggers < 1) problems.push('"sharedTriggers" must be a whole number from 1');
  if (!Number.isInteger(s.lastVerified?.maxAgeDays) || s.lastVerified.maxAgeDays < 1) problems.push('"lastVerified.maxAgeDays" must be a whole number of days from 1');
  if (!['warn', 'fail'].includes(s.lastVerified?.onExpired)) problems.push('"lastVerified.onExpired" must be "warn" or "fail"');
  if (!Array.isArray(s.suppressions)) return [...problems, '"suppressions" must be a list'];
  s.suppressions.forEach((x, i) => {
    const ok = SUPPRESSIBLE.includes(x?.check) && Array.isArray(x.files) && x.files.length > 0 && typeof x.reason === 'string' && x.reason.trim() && isDay(x.expires);
    if (!ok) problems.push(`suppression ${i + 1} needs "check" (${SUPPRESSIBLE.join(' or ')}), "files", a "reason" and "expires" (YYYY-MM-DD)`);
  });
  return problems;
}

/** The suppressions in force on `today`, and a line for each one past its day. */
function suppressionsOn(list, today) {
  const live = list.filter((s) => s.expires >= today);
  const covers = (check, files) => live.some((s) => s.check === check && files.length === s.files.length && files.every((f) => s.files.includes(f)));
  return { covers, expired: list.filter((s) => s.expires < today).map((s) => `${SETTINGS}: the suppression of ${s.check} for ${s.files.join(' and ')} ended on ${s.expires} and is ignored`) };
}

const relOf = (root) => (file) => posix(path.relative(root, file));

function definitions(root) {
  const rel = relOf(root);
  const plugins = path.join(root, 'plugins');
  const files = walk(plugins, new Set(['node_modules', 'test']));
  const pick = (kind, re) => files.map((f) => [f, rel(f)]).filter(([, r]) => re.test(r)).map(([f, r]) => {
    const front = head(fs.readFileSync(f, 'utf8')) ?? '';
    return { kind, file: r, front, description: field(front, 'description') ?? '' };
  });
  return { files, skills: pick('skill', /^plugins\/[^/]+\/skills\/[^/]+\/SKILL\.md$/), agents: pick('agent', /^plugins\/[^/]+\/agents\/[^/]+\.md$/) };
}

function triggerErrors({ skills, agents }, settings, covers) {
  const pairs = [skills, agents].flatMap((kind) => sharedTriggers(kind, settings.sharedTriggers));
  return [
    ...pairs.filter((p) => !covers('triggers', [p.a, p.b])).map((p) => `${p.a} and ${p.b} share ${p.shared.length} trigger phrases, so a request that uses them chooses neither: ${p.shared.map((s) => `"${s}"`).join(', ')}`),
    ...[...skills, ...agents].filter((x) => onlyGenericWhen(x.description)).map((x) => `${x.file}: its description says when to use it only in words that fit every request; name the situation or what the person asks for`),
  ];
}

function mayWrite(front) {
  // On one line, or as a YAML list under the name.
  const below = (name) => new RegExp(`^${name}:[ \\t]*\\r?\\n((?:[ \\t]*-[ \\t]+.*(?:\\r?\\n|$))+)`, 'm').exec(front)?.[1].split('\n').map((l) => l.replace(/^[ \t]*-[ \t]+/, '').trim()).join(',');
  const list = (name) => (field(front, name) || below(name) || '').replace(/^\[|\]$/g, '').split(',').map((t) => t.trim().replace(/^["']|["']$/g, '').replace(/\(.*$/, '')).filter(Boolean);
  const granted = list('tools');
  const denied = list('disallowedTools');
  return WRITES.filter((t) => ((granted.length === 0 && !BY_NAME.has(t)) || granted.includes(t) || (granted.includes('*') && !BY_NAME.has(t))) && !denied.includes(t));
}

function descriptionErrors({ skills, agents }) {
  const blocks = [...skills, ...agents].filter((x) => /^[|>][-+0-9]*(?:\s+#.*)?$/.test(x.description))
    .map((x) => `${x.file}: "description" is a YAML block scalar; write it on one line`);
  const contradictions = agents.filter((x) => READ_ONLY.test(x.description)).map((x) => [x, mayWrite(x.front)]).filter(([, w]) => w.length)
    .map(([x, w]) => `${x.file}: the description says read-only, but the agent may use ${w.join(', ')}; name them in "disallowedTools" or change the description`);
  return [...blocks, ...contradictions];
}

function textErrors(root, files) {
  const rel = relOf(root);
  return files.filter((f) => TEXT.test(f)).flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').flatMap((line, i) => {
    const at = `${rel(f)}:${i + 1}`;
    const bidi = BIDI.exec(line);
    const homes = [...line.matchAll(HOME)].filter((m) => !NOBODY.has(m[1].toLowerCase()));
    return [
      // The character by its number: printed as it is, it would hide in the report too.
      ...(bidi ? [`${at}: contains the bidirectional control character U+${bidi[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}, which can make text read differently from what it is; write it as an escape`] : []),
      ...(homes.length ? [`${at}: contains a path in a person's home folder; write \${CLAUDE_PLUGIN_ROOT}, a relative path or an example name such as /home/user/`] : []),
    ];
  }));
}

/** `[file, value]` of every asset that names the day it was last verified. */
function verifiedDates(root, { files, skills, agents }) {
  const rel = relOf(root);
  const inFront = (file, front) => { const m = /^[ \t]*(?:emberdoor\.)?lastVerified:[ \t]*(.*)$/m.exec(front); return m ? [[file, unquoted(m[1])]] : []; };
  const runbooks = ['.emberdoor', '.foundry'].flatMap((d) => walk(path.join(root, d, 'runbooks'), new Set())).filter((f) => f.endsWith('.md'));
  const data = files.filter((f) => /^plugins\/[^/]+\/data\/.+\.json$/.test(rel(f)));
  return [
    ...[...skills, ...agents].flatMap((x) => inFront(x.file, x.front)),
    ...runbooks.flatMap((f) => inFront(rel(f), head(fs.readFileSync(f, 'utf8')) ?? '')),
    ...data.flatMap((f) => { try { const v = JSON.parse(fs.readFileSync(f, 'utf8'))?.lastVerified; return v === undefined ? [] : [[rel(f), v === null ? 'null' : String(v)]]; } catch { return []; } }),
  ];
}

function freshness(dates, settings, today, covers) {
  const problems = { errors: [], warnings: [] };
  for (const [file, value] of dates) {
    if (['null', '~', ''].includes(value)) continue; // never verified, and it says so
    if (!isDay(value)) { problems.errors.push(`${file}: lastVerified is not a day (YYYY-MM-DD)`); continue; }
    if (value > today) { problems.errors.push(`${file}: lastVerified ${value} is in the future`); continue; }
    const age = Math.round((Date.parse(today) - Date.parse(value)) / DAY);
    if (age <= settings.lastVerified.maxAgeDays || covers('lastVerified', [file])) continue;
    problems[settings.lastVerified.onExpired === 'fail' ? 'errors' : 'warnings'].push(`${file}: last verified ${age} days ago, over the ${settings.lastVerified.maxAgeDays} allowed; check it again and set lastVerified`);
  }
  return problems;
}

/** The local day, as a person reads a date. */
const dayOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** `{ status, errors, warnings, unmeasured, assetsChecked, datesChecked }` for the repository at `root`. */
export function checkCatalogue({ root, today = dayOf(new Date()) }) {
  const unmeasured = (why) => ({ status: 'unmeasured', errors: [], warnings: [], unmeasured: [why], assetsChecked: 0, datesChecked: 0 });
  let settings;
  try { settings = JSON.parse(fs.readFileSync(path.join(root, SETTINGS), 'utf8')); } catch { return unmeasured(`${SETTINGS} is missing or is not JSON`); }
  const wrong = settingsProblems(settings);
  if (wrong.length) return unmeasured(`${SETTINGS}: ${wrong.join('; ')}`);
  const found = definitions(root);
  if (!found.skills.length && !found.agents.length) return unmeasured('no skill and no agent was found under plugins/');
  const { covers, expired } = suppressionsOn(settings.suppressions, today);
  const dates = verifiedDates(root, found);
  const fresh = freshness(dates, settings, today, covers);
  const errors = [...triggerErrors(found, settings, covers), ...descriptionErrors(found), ...textErrors(root, found.files), ...fresh.errors];
  return { status: errors.length ? 'drift' : 'clean', errors, warnings: [...fresh.warnings, ...expired], unmeasured: [], assetsChecked: found.skills.length + found.agents.length, datesChecked: dates.length };
}
