/**
 * `emberdoor rules audit` (ROADMAP M98, REQ-MKT-005): which rules of a person's CLAUDE.md files a gate
 * enforces here, which a hook could enforce and none does, and which no hook can decide.
 *
 * The strata are those of the rule corpus (evals/rule-enforcement, M83): a rule is mechanisable when a
 * hook can decide it from the call, and style, verbosity or judgement are not. There is no model call:
 * a sentence is placed by the patterns of data/rule-topics.json, or by what it forbids by name, in backticks.
 *
 * Whether a gate enforces a rule is asked, not assumed. The call that the rule forbids is given to the
 * real write and shell gates, in a temporary folder with a copy of this project's configuration and own
 * rules, so an override, a level or a flag that lifts a gate shows. The project itself is only read.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { SWITCHBOARD_FILE_NAMES } from './config-layers.mjs';
import { gatePolicy, policyOverride } from './emberdoor.mjs';
import { BUILT_IN_GATES } from './gates-report.mjs';
import { decisionFor, loadLevels } from './security-levels.mjs';
import { stateBase, stateName } from './state-folders.mjs';
import { shown } from './write-rules.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOPICS = path.join(HERE, '..', 'data', 'rule-topics.json');
const MAX_BYTES = 512 * 1024;
const MAX_FILES = 200;
const MAX_IMPORT_DEPTH = 5;
/** Each asks a gate in a process of its own. Past it the rest are counted as not measured. */
export const MAX_PROBES = 60;
const PROBE_MS = 15_000;
/** A rule is a sentence: of a longer one, only the start is read, which also bounds the time. */
const MAX_SENTENCE = 1000;
/** A list item up to this length is one rule. A longer one is a paragraph with a bullet, read by the sentence. */
const MAX_ITEM = 240;

/* ------------------------------------------------------------------ the files */

const under = (dir) => {
  let list;
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  return list.sort((a, b) => a.name.localeCompare(b.name)).flatMap((e) => (e.isDirectory() ? under(path.join(dir, e.name)) : /\.md$/i.test(e.name) ? [path.join(dir, e.name)] : []));
};
const parents = (dir) => { const out = [dir]; while (path.dirname(out[0]) !== out[0]) out.unshift(path.dirname(out[0])); return out; };

/** The instruction files that a session at `root` reads, in that order: the person's, then every folder down to the project. */
export function instructionFiles(root, home = os.homedir()) {
  const own = path.join(home, '.claude');
  const named = parents(root).flatMap((dir) => [path.join(dir, 'CLAUDE.md'), path.join(dir, '.claude', 'CLAUDE.md'), path.join(dir, 'CLAUDE.local.md'), ...(dir === root ? under(path.join(dir, '.claude', 'rules')) : [])]);
  return [...new Set([path.join(own, 'CLAUDE.md'), ...under(path.join(own, 'rules')), ...named])].filter((f) => fs.existsSync(f));
}

/** Each file with its text, and the files that it names with `@path`. A file that cannot be read has a `problem`. */
function readAll(files, home) {
  const seen = new Set();
  const out = [];
  const read = (file, depth) => {
    let real;
    try { real = fs.realpathSync(file); } catch { real = file; }
    if (seen.has(real) || out.length >= MAX_FILES) return;
    seen.add(real);
    let text;
    try {
      const stat = fs.statSync(file);
      if (!stat.isFile() || stat.size > MAX_BYTES) { out.push({ file, problem: stat.isFile() ? `is larger than ${MAX_BYTES} bytes` : 'is not a file' }); return; }
      text = fs.readFileSync(file, 'utf8');
    } catch (err) { out.push({ file, problem: `cannot be read (${err.code ?? err.name})` }); return; }
    out.push({ file, text });
    if (depth >= MAX_IMPORT_DEPTH) return;
    for (const [, name] of withoutCode(text).matchAll(/(?:^|\s)@((?:~\/|\.{0,2}\/)?[\w.-]+(?:\/[\w.-]+)*\.md)\b/g)) {
      const at = name.startsWith('~/') ? path.join(home, name.slice(2)) : path.resolve(path.dirname(file), name);
      if (fs.existsSync(at)) read(at, depth + 1);
    }
  };
  for (const f of files) read(f, 0);
  return out;
}

/* -------------------------------------------------------------- the sentences */

const blanked = (text) => text.replace(/[^\n]/g, ' ');

/** Comments blanked, in one pass: one that is never closed hides nothing. */
function withoutComments(text) {
  let out = '';
  for (let at = 0; ;) {
    const from = text.indexOf('<!--', at);
    const to = from === -1 ? -1 : text.indexOf('-->', from + 4);
    if (to === -1) return out + text.slice(at);
    out += text.slice(at, from) + blanked(text.slice(from, to + 3));
    at = to + 3;
  }
}

/** The text with the front matter, comments and code blocks blanked, so that line numbers stay. A code block that is never closed goes to the end. */
function withoutCode(text) {
  const lines = withoutComments(text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')).split('\n');
  const matter = lines[0] === '---' ? lines.indexOf('---', 1) : -1;
  let fence = null;
  return lines.map((line, i) => {
    if (i <= matter) return '';
    const mark = /^[ \t]*(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) { if (mark && mark[1].startsWith(fence) && !mark[2].trim()) fence = null; return ''; }
    if (mark) { fence = mark[1]; return ''; }
    return line;
  }).join('\n');
}

const L = '(?<![\\p{L}\\p{N}_])';
const R = '(?![\\p{L}\\p{N}_])';
const word = (list) => new RegExp(`${L}(?:${list})${R}`, 'iu');
/** What makes a sentence a prohibition, or an order. A bare "not" does not: most sentences that hold one describe something. */
const NEVER = "never|do not|don't|don’t|must not|mustn't|may not|should not|shouldn't|avoid|mai|vietato|evita(?:re)?|non";
const MODAL = word("never|do not|don't|don’t|must|mustn't|may not|shall|should|shouldn't|always|avoid|forbidden|only|without asking|mai|vietat[oaie]|evita|evitare|senza chiedere|sempre|deve|devono|non deve|solo");
const IMPERATIVE = new RegExp(`(?:^|, )(?:please )?(?:no|non|use|write|keep|prefer|run|read|follow|make|give|answer|add|put|name|return|validate|document|explain|start|end|create|test|commit|check|ensure|include|handle|reply|respond|format|limit|update|leave|store|treat|say|do|usa|scrivi|preferisci|esegui|leggi|segui|rispondi|aggiungi|controlla|mantieni|verifica|crea|aggiorna)${R}`, 'iu');
const bare = (s) => s.replace(/\*\*|__|(?<![\w`])[*_](?=\S)|(?<=\S)[*_](?![\w`])/g, '').replace(/\s+/g, ' ').trim();

/** Every rule of a text: `{ line, text }`, and how many other sentences there are. A short list item is one; the rest is read by the sentence. */
export function sentencesOf(text) {
  const blocks = [];
  let open = null;
  withoutCode(text).split('\n').forEach((raw, i) => {
    const item = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/.exec(raw);
    if (!raw.trim() || /^\s*(?:#{1,6}\s|\||>|=+\s*$|-{3,}\s*$)/.test(raw)) { open = null; return; }
    if (item) { open = { line: i + 1, item: true, text: item[1] }; blocks.push(open); } else if (open) open.text += ` ${raw.trim()}`;
    else { open = { line: i + 1, item: false, text: raw.trim() }; blocks.push(open); }
  });
  const all = blocks.flatMap((b) => (b.item && b.text.length <= MAX_ITEM ? [b.text] : b.text.split(/(?<=[.!?])\s+(?=[\p{Lu}`*])/u)).map((t) => ({ line: b.line, item: b.item, text: bare(t.slice(0, MAX_SENTENCE)) }))).filter((s) => s.text);
  const rules = all.filter((s) => MODAL.test(s.text) || IMPERATIVE.test(s.text) || (s.item && s.text.length <= MAX_ITEM && topicOf(s.text)));
  return { rules: rules.map(({ line, text: t }) => ({ line, text: t })), others: all.length - rules.length };
}

/* ------------------------------------------------------------------ the class */

const PROGRAM = /^(?:git|npm|npx|pnpm|yarn|bun|docker|docker-compose|kubectl|helm|terraform|tofu|rm|mv|psql|mysql|redis-cli|pip3?|python3?|node|cargo|go|make|curl|wget|sudo|gh|aws|gcloud|az|ssh|scp|brew|apt|apt-get|chmod|chown|mvn|gradle|\.\/\S+)(?:\s|$)/;
const EDIT = '(?:edit|modif|touch|chang|delet|remov|overwrit|writ|creat|mov|renam|modific|tocc|cancell|scriv|cre[ai])';
const RUN = '(?:run|execut|launch|invok|start|esegu|lanci|avvia)';
const TEXT = '(?:us(?!er)|leav|import|add|call|introduc|includ|put|set|usa|aggiung|chiama|lasci|import)';
const NAMES = '`[^`]{1,200}`(?:(?:,? (?:or|and|nor|o|e|né) |, )`[^`]{1,200}`){0,9}';
/** A few plain words, so that nothing between a prohibition and what it names opens another clause. */
const WORDS = "(?:[\\p{L}\\d'’/-]{1,30} ){0,5}?";
/** `Never edit files in \`x\``, `Never \`x\``, `No \`x\``, and `\`x\` is never edited`: what is forbidden is governed by the prohibition itself. */
const FORBIDS = [
  new RegExp(`${L}(?:${NEVER}) (?:[\\p{L}]{1,20} ){0,2}?(?:(?<edit>${EDIT})|(?<run>${RUN})|(?<text>${TEXT}))\\p{L}{0,8} ${WORDS}(?<names>${NAMES})`, 'iu'),
  new RegExp(`(?:^|[;:.] )(?:${NEVER}|no) (?<names>${NAMES})`, 'iu'),
  new RegExp(`(?<names>${NAMES}) (?:[\\p{L}]{1,20} ){0,3}?(?:is|are|must|may|should|gets?) (?:be )?(?:never|not) (?:be )?(?:(?<edit>${EDIT})|(?<run>${RUN})|(?<text>${TEXT}))`, 'iu'),
];

/** A path that is not in the project, whatever folder the project is in. */
const OUTSIDE = /^(?:\/|~(?:\/|$)|\.\.(?:\/|$)|[A-Za-z]:[\\/])/;
/** A name with its wildcards filled in, so that it is one file. */
const written = (name) => name.replace(/\*\*\/?/g, 'x/').replace(/\*/g, 'x').replace(/\/$/, '/x');

/** One name as the call it forbids: `{ command } | { path, content?, outside? }`, or null when it does not say which. */
function callOf(name, { edit, run }) {
  if (PROGRAM.test(name) || run) return { command: name };
  const pathLike = !/[\s()=<>]/.test(name) && (name.includes('/') || /^\.\w/.test(name) || /^[\w*-]+(?:\.[\w*-]+)*\.[A-Za-z*]\w{0,8}$/.test(name));
  if (edit && pathLike && OUTSIDE.test(name)) return { path: written(name), outside: true };
  if (edit) return pathLike ? { path: written(name.replace(/^\.\//, '')) } : null;
  return { path: 'src/file.js', content: name };
}

/** What a rule forbids in backticks, or nothing when it does not say it in one of the three forms. */
function namedTargets(text) {
  for (const form of FORBIDS) {
    const found = form.exec(text);
    if (found) return [...found.groups.names.matchAll(/`([^`]+)`/g)].map((m) => callOf(m[1].trim(), found.groups)).filter(Boolean);
  }
  return [];
}

let topics = null;
const topicsOf = () => (topics ??= JSON.parse(fs.readFileSync(TOPICS, 'utf8')).topics.map((t) => ({ ...t, when: t.when.map((p) => new RegExp(p, 'iu')) })));

const topicOf = (text) => { const plain = text.replace(/`/g, ''); return topicsOf().find((t) => t.when.some((re) => re.test(plain))); };

/** `{ stratum, topic, targets, note }` of one sentence, before any gate is asked. */
export function classify(text) {
  const topic = topicOf(text);
  if (topic) return { stratum: 'mechanisable', topic, targets: topic.probe ? [topic.probe] : [], note: topic.note ?? null };
  const targets = namedTargets(text);
  if (!targets.length) return { stratum: 'not-mechanisable', topic: null, targets, note: null };
  const kinds = [...new Set(targets.map((t) => (t.command ? 'command' : t.content ? 'content' : 'path')))];
  return { stratum: 'mechanisable', topic: null, targets, note: targets.some((t) => t.outside)
    ? 'it is outside the project, where only a glob that starts with `**/` reaches; a permission rule of Claude Code can name it'
    : `a ${kinds.join(' or ')} rule can match it` };
}

/* ------------------------------------------------------------------ the gates */

/** A temporary copy of the governing configuration: `{ cwd, end }`. The gates answer in it as they do here, and log there. */
function standIn(policy, root) {
  const top = policy.chain.reduce((a, b) => (a.length <= b.length ? a : b), root);
  const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-audit-')));
  const place = (dir) => path.join(temp, path.relative(top, dir));
  for (const dir of policy.chain) {
    const to = path.join(place(dir), stateName(dir));
    fs.mkdirSync(to, { recursive: true });
    for (const name of SWITCHBOARD_FILE_NAMES) { const from = path.join(stateBase(dir), name); if (fs.existsSync(from)) fs.copyFileSync(from, path.join(to, name)); }
  }
  return { cwd: place(policy.root), end: () => fs.rmSync(temp, { recursive: true, force: true }) };
}

/** The file of a call: in the stand-in of the project, or the real place of one outside it, which no gate opens for writing. */
const placeOf = ({ path: name, outside }, { cwd, root, home }) => (outside ? path.resolve(root, name.replace(/^~(?=\/|$)/, () => home)) : path.join(cwd, name));

/** What the gates say to one call: `{ decision: 'deny' | 'ask' | 'none', gate }`, or null when they gave no answer. */
function askGates(where, probe) {
  const { cwd } = where;
  const [hook, tool_name, tool_input] = probe.command ? ['guard-bash.mjs', 'Bash', { command: probe.command }]
    : ['guard-write.mjs', 'Write', { file_path: placeOf(probe, where), content: probe.content ?? '' }];
  const r = spawnSync(process.execPath, [path.join(HERE, '..', 'hooks', hook)], {
    // A write names no session: "this session has not read the file" is a question about any file, not about this rule.
    input: JSON.stringify({ ...(probe.command && { session_id: 'rules-audit' }), cwd, hook_event_name: 'PreToolUse', tool_name, tool_input }), encoding: 'utf8', timeout: PROBE_MS,
    env: { ...process.env, CLAUDE_PROJECT_DIR: cwd, EMBERDOOR_PROJECT_DIR: cwd },
  });
  if (r.error || ![0, 2].includes(r.status)) return null;
  const said = `${r.stdout}\n${r.stderr}`;
  const decision = r.status === 2 ? 'deny' : /"permissionDecision":"(deny|ask)"/.exec(r.stdout)?.[1] ?? 'none';
  const named = /[Ee]mberdoor gate `([^`]+)`/.exec(said)?.[1];
  return { decision, gate: decision === 'none' ? null : named ?? (/protected pattern/.test(said) ? 'protected-path' : /looks like/.test(said) ? 'secret:*' : 'a gate') };
}

/** A gate that no single call shows, answered by the configuration in effect. */
function gateByKey(policy, table, gate, name = gate) {
  const { cfg } = policy;
  const off = cfg.enforcement === 'off';
  if (gate === 'verify-before-claiming') return { decision: !off && cfg.verifyOnStop !== false ? 'deny' : 'none', gate: name };
  if (gate === 'git-commit-default-branch') return { decision: off || cfg.defaultBranchCommit === 'off' ? 'none' : cfg.defaultBranchCommit, gate: name };
  if (gate === 'commit-message') return { decision: !off && cfg.commitMessage === 'deny' ? 'deny' : 'none', gate: name };
  if (!BUILT_IN_GATES.includes(gate) || !table) return { decision: 'none', gate: name };
  const said = decisionFor(table, cfg, { gate, override: Boolean(policyOverride(policy, gate)), pinned: policy.pinned ?? [] });
  return { decision: ['deny', 'ask'].includes(said) ? said : 'none', gate: name };
}

/**
 * Judge every rule: `{ files, unread, others, rules, unmeasured }`. A rule is `enforced` when every call
 * it forbids that is looked at is denied or asked about; one that passes makes it `not-enforced`.
 */
export function auditRules(root, { files = null, home = os.homedir() } = {}) {
  const read = readAll(files ?? instructionFiles(root, home), home);
  const found = read.filter((f) => f.text !== undefined).map((f) => ({ file: f.file, ...sentencesOf(f.text) }));
  const rules = found.flatMap((f) => f.rules.map((r) => ({ file: f.file, ...r, ...classify(r.text) })));
  const policy = gatePolicy(root);
  const { table } = loadLevels(BUILT_IN_GATES);
  const known = new Map();
  let stand = null;
  const ask = (probe) => {
    const key = JSON.stringify(probe);
    if (!known.has(key)) {
      if (known.size >= MAX_PROBES) return null;
      stand ??= standIn(policy, root);
      known.set(key, askGates({ cwd: stand.cwd, root: policy.root, home }, probe));
    }
    return known.get(key);
  };
  try {
    const judged = rules.map(({ stratum, topic, targets, note, ...rule }) => {
      const base = { ...rule, topic: topic?.id ?? null };
      if (stratum !== 'mechanisable') return { ...base, class: 'not-mechanisable' };
      if (!policy) return { ...base, class: 'not-enforced', note };
      const answers = topic?.gate ? [gateByKey(policy, table, topic.gate, topic.shown)] : targets.map(ask);
      if (answers.includes(null)) return { ...base, class: 'could-not-measure' };
      const held = answers.length > 0 && answers.every((a) => a.decision !== 'none');
      return held ? { ...base, class: 'enforced', gate: [...new Set(answers.map((a) => a.gate))].join(', '), decision: answers.some((a) => a.decision === 'ask') ? 'ask' : 'deny' } : { ...base, class: 'not-enforced', note };
    });
    return {
      files: found.map((f) => f.file), unread: read.filter((f) => f.problem).map((f) => `${f.file} ${f.problem}`),
      others: found.reduce((n, f) => n + f.others, 0), rules: judged, governed: Boolean(policy),
    };
  } finally { stand?.end(); }
}

/* ---------------------------------------------------------------- the command */

const TITLES = [
  ['enforced', 'Enforced by a gate'],
  ['not-enforced', 'A hook could enforce it, and none does'],
  ['not-mechanisable', 'It names no file, command or text that a hook could look for'],
  ['could-not-measure', 'Not measured'],
];
const LIMITS = 'Rules are found by patterns, in English and Italian, with no model: read the lists, a sentence can be placed wrongly. "Enforced" means that the one call tried here is stopped or asked about; other ways to do the same can pass. A rule in the last list stays a request to the model, unless you write it with the file, the command or the text it is about.';
const USAGE = 'usage: emberdoor rules audit [--json] [<file.md> ...]';

/** 0: every rule that a hook can decide has a gate. 1: one has none. 2: no rule was found, or something was not measured. */
export function auditCommand(args, { root, home, out = console.log, errOut = console.error } = {}) {
  const files = args.filter((a) => a !== '--json');
  if (files.some((f) => f.startsWith('--'))) { errOut(USAGE); return 2; }
  const r = auditRules(root, { files: files.length ? files.map((f) => path.resolve(f)) : null, home });
  const counts = Object.fromEntries(TITLES.map(([id]) => [id, r.rules.filter((x) => x.class === id).length]));
  const unmeasured = [...r.unread, ...(r.rules.length ? [] : [r.files.length ? 'no rule was found in the files read' : 'there is no CLAUDE.md that a session here reads']),
    ...(r.governed ? [] : ['this folder has no Emberdoor project, so no gate runs here']), ...(counts['could-not-measure'] ? [`${counts['could-not-measure']} rule(s) got no answer from the gates`] : [])];
  const code = unmeasured.length ? 2 : counts['not-enforced'] ? 1 : 0;
  const name = (f) => { const rel = path.relative(root, f); return rel.startsWith('..') || path.isAbsolute(rel) ? f : rel.split(path.sep).join('/'); };
  if (args.includes('--json')) {
    out(JSON.stringify({ command: 'rules audit', code, counts, files: r.files.map(name), notRules: r.others, rules: r.rules.map((x) => ({ ...x, file: name(x.file), text: shown(x.text) })), unmeasured, limits: LIMITS }, null, 2));
    return code;
  }
  for (const [id, title] of TITLES) {
    const list = r.rules.filter((x) => x.class === id);
    if (!list.length) continue;
    out(`${title}: ${list.length}`);
    for (const x of list) {
      const text = shown(x.text);
      out(`  ${name(x.file)}:${x.line}  ${text.length > 140 ? `${text.slice(0, 137)}...` : text}`);
      if (x.gate) out(`      gate ${x.gate}: ${x.decision === 'ask' ? 'asks a person' : 'denies'}`);
      if (id === 'not-enforced' && x.note) out(`      ${x.note}`);
    }
  }
  out(`${r.files.length} file(s), ${r.rules.length} rule(s): ${counts.enforced} enforced, ${counts['not-enforced']} not enforced, ${counts['not-mechanisable']} not mechanisable. ${r.others} other sentence(s) were not read as rules.`);
  for (const u of unmeasured) out(`could not measure: ${u}`);
  out(LIMITS);
  return code;
}
