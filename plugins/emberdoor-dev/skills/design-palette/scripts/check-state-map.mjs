#!/usr/bin/env node
// Emberdoor: one colour, one meaning. Checks the map from the states of a product ("paid", "draft") to the five
// message states, and lists where the source says something else. Apache-2.0. Node >= 22, standard library only.
//
// Usage: node check-state-map.mjs <states.json> [--source <folder>] [--exclude <path>]... [--json report.json]
//
// states.json: { "states": {
//   "paid":    { "message": "success", "icon": "check", "label": "Paid" },
//   "shipped": { "own": "why it needs a colour of its own", "token": "--color-state-shipped", "icon": "truck", "label": "Shipped" } } }
//
// The scan reads names. It sees a state and a token in one CSS rule, one object entry or one condition; it does not
// run the program, so a token chosen in another file is not seen, and the last line says so. A file in a language that it
// has no reader for is NOT READ; folders with no interface are named in architecture.foldersWithoutInterface of the settings.
//
// Exit codes: 0 clean, 1 findings, 2 the map or the source could not be read, or a rule could not be judged.

import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { isMain, parseCssColor } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { isTest, leftOut, listFiles, parseOptions, pathMatcher, rootProblem, strangeEntry } from '../../find-existing-code/scripts/sources.mjs';
import { DATA, NUL, strangers, unnoticedLine } from './file-kinds.mjs';
import { projectFolders } from './project-folders.mjs';
import { blank, FUNCTION, HEX, lineCounter } from './extract-colours.mjs';
import { toHex } from './palette-color.mjs';
import { STATE_TOKENS } from './palette-output.mjs';
import { flat } from '../../../lib/printable.mjs';

const STYLE = /\.(css|scss|sass|less|pcss|postcss)$/i;
const MARKUP = /\.(html?|vue|svelte|astro|[jt]sx|php|erb|jinja2?|twig|hbs|cshtml|blade\.php)$/i;
const CODE = /\.([cm]?[jt]sx?|html?|vue|svelte|astro|php|erb|jinja2?|twig|hbs|cshtml|dart)$/i;
const MAX_BYTES = 1024 * 1024;
const FAMILY = { success: 'success', positive: 'success', warning: 'warning', warn: 'warning', danger: 'danger', error: 'danger', destructive: 'danger', critical: 'danger', info: 'info', information: 'info', neutral: 'neutral' };
const HUE = /(red|orange|amber|yellow|lime|green|emerald|teal|cyan|blue|indigo|violet|purple|fuchsia|pink|rose|gr[ae]y)(-\d+)?/i;
const filled = (v) => typeof v === 'string' && v.trim() !== '';

/** The meaning a token name carries: 'danger' for --color-text-error, 'red-500' for bg-red-500, null for a token that names no state. */
export function meaningOf(token, own = new Map()) {
  const name = token.replace(/^(--|[$@])/, '').toLowerCase();
  if (own.has(name)) return own.get(name);
  const family = name.split(/[-_.]/).map((p) => FAMILY[p]).find(Boolean);
  return family ?? HUE.exec(name)?.[0].toLowerCase() ?? null;
}

const ownTokens = (states) => new Map(Object.entries(states).filter(([, s]) => filled(s.token)).map(([, s]) => [s.token.replace(/^(--|[$@])/, '').toLowerCase(), s.token.replace(/^(--|[$@])/, '')]));
const expected = (s, own) => (filled(s.message) ? STATE_TOKENS[s.message] : filled(s.token) ? meaningOf(s.token, own) : null);

/** What is wrong with the map itself. */
export function checkMap(states) {
  const own = ownTokens(states);
  const out = [];
  const list = Object.entries(states);
  for (const [name, s] of list) {
    if (filled(s.message)) { if (!STATE_TOKENS[s.message]) out.push(`${name}: "${s.message}" is not a message state (${Object.keys(STATE_TOKENS).join(', ')})`); }
    else if (!filled(s.own)) out.push(`${name}: names neither the message state it belongs to nor the reason for a colour of its own`);
    else if (!filled(s.token)) out.push(`${name}: has a colour of its own and names no token`);
    for (const cue of ['icon', 'label']) if (!filled(s[cue])) out.push(`${name}: has no ${cue}`);
  }
  const cue = (s) => [s.icon, s.label].map((v) => String(v ?? '').trim().toLowerCase()).join('|');
  list.forEach(([a, x], i) => list.slice(i + 1).forEach(([b, y]) => { if (expected(x, own) && expected(x, own) === expected(y, own) && cue(x) === cue(y)) out.push(`${a} and ${b} have the same colour and the same icon and label: nobody can tell them apart`); }));
  return out;
}

const word = (state) => state.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[\s_-]+/g, '[\\s_-]?');
/** `S.PAID`, `Status.Paid` and `PAID`: a name with a capital before the dot is a list of constants, `styles.paid` is not. */
const constant = (state) => { const w = word(state); const loud = state.toUpperCase().replace(/[\s-]+/g, '_').replace(/[^\w]/g, ''); return `(?<![\\w$])(?:[A-Z][\\w$]*\\.)+(?:[${state[0].toUpperCase().replace(/[^\w]/g, '_')}]${word(state).slice(1)}|${loud})(?![\\w$(])|(?<![\\w$."'-])${loud}(?![\\w$("'-])`; };
const inSelector = (state) => new RegExp(`(^|[^a-z0-9])${word(state)}($|[^a-z0-9])`, 'i');

/** Every rule whose selector names a state: its tokens and whether it adds something besides colour. */
function fromStyles(text, at, states, own) {
  const uses = []; const rules = [];
  for (const m of text.matchAll(/([^{};]*)\{([^{}]*)\}/g)) {
    const named = states.filter((s) => inSelector(s).test(m[1]));
    if (!named.length) continue;
    const line = at(m.index + /^\s*/.exec(m[1])[0].length);
    const cue = /(^|[;\s])(content\s*:\s*(?!none|normal|""|'')|background-image|mask(-image)?\s*:|list-style-image|text-decoration(-line)?\s*:\s*(?!none))/i.test(m[2]);
    const tokens = [...m[2].matchAll(/var\(\s*(--[\w-]+)|(?<![\w-])([$@][\w-]+)|@apply\s+([^;]+)/g)].flatMap((t) => (t[3] ? t[3].split(/\s+/) : [t[1] ?? t[2]])).map((t) => meaningOf(t, own)).filter(Boolean);
    const literals = [...m[2].matchAll(HEX), ...m[2].matchAll(FUNCTION)].map((l) => parseCssColor(l[0])).filter(Boolean).map((c) => toHex(c.rgb));
    const all = [...new Set([...tokens, ...literals])];
    for (const state of named) { rules.push({ state, line, coloured: all.length > 0, cue }); for (const token of all) uses.push({ state, token, line }); }
  }
  return { uses, rules };
}

const TOKEN = /var\(\s*(--[\w-]+)|\b(?:text|bg|border|badge|alert|btn|tag|chip|fill|ring|label|status)-((?:[a-z]+-)?[a-z]+(?:-\d{2,3})?)\b|["'](success|positive|warning|warn|danger|error|destructive|critical|info|information|neutral)["']/gi;
const REACH = { lines: 10, characters: 800 };
const CONDITION = /(?:v-if|v-else-if|v-show|\*ngIf|\[ngIf\]|\*ngSwitchCase|ngSwitchCase|x-if|x-show)\s*=\s*["'][^"']*$/;
/** Where the statement, the object or the tag that a state stands in ends: what comes later belongs to another. */
const keyOf = (text, p) => /^\]?\s*:/.test(text.slice(p.to, p.to + 40)) && !/\bcase\s+$/.test(text.slice(Math.max(0, p.from - 12), p.from));
function endOf(text, p) {
  const isKey = keyOf(text, p);
  const before = text.slice(Math.max(0, p.from - 200), p.from);
  const inTag = /<[\w-]+\b[^<>]*$/.test(before.replace(/=>|\{[^{}]*\}/g, ' ')) && /=\s*(["'{][^<>]*)?$/.test(before);
  const conditional = inTag && CONDITION.test(before);
  const open = { '{': 0, '(': 0 };
  let lines = 0;
  for (let i = p.to; i < Math.min(text.length, p.to + REACH.characters); i += 1) {
    const c = text[i];
    if (c === '\n' && (lines += 1) > REACH.lines) return i;
    if (c === '{' || c === '(') open[c] += 1;
    if (c === ')') { open['('] -= 1; if (open['('] < 0 && /^\)\s*\./.test(text.slice(i, i + 40))) return i; }
    if (c === '}') { open['{'] -= 1; if (open['{'] <= 0) return i; }
    if (c === ';' && open['{'] === 0) return i;
    if (c === ',' && isKey && open['{'] === 0 && open['('] <= 0) return i;
    if (inTag && c === '>' && text[i - 1] !== '=' && !conditional) return i;
    if (conditional && text.startsWith('</', i)) return i;
  }
  return Math.min(text.length, p.to + REACH.characters);
}

/** A state in quotes or as a key, with the tokens after it on the line, or the one just before when none follows, or those further down in the same statement, object or tag. */
function fromCode(text, at, states, own) {
  const uses = []; const written = [];
  const all = states.flatMap((state) => [...text.matchAll(new RegExp(`(["'\`])${word(state)}\\1|(?<![\\w.$-])${word(state)}(?=\\s*:(?!:))`, 'gi')), ...text.matchAll(new RegExp(constant(state), 'g'))].map((m) => ({ state, from: m.index, to: m.index + m[0].length }))).sort((a, b) => a.from - b.from);
  if (!all.length) return { uses, written };
  const tokens = [...text.matchAll(TOKEN)].map((m) => ({ at: m.index, token: meaningOf(m[1] ?? m[2] ?? m[3], own) })).filter((t) => t.token && !all.some((p) => t.at >= p.from && t.at < p.to));
  const lineOf = (i) => { const from = text.lastIndexOf('\n', i - 1) + 1; const to = text.indexOf('\n', i); return [from, to < 0 ? text.length : to]; };
  const mine = all.map((p, i) => {
    const [start, end] = lineOf(p.from);
    if (end - start >= 2000) return [];
    const next = all[i + 1]?.from ?? Infinity;
    const pick = (list) => (list.length && /\?/.test(text.slice(p.to, list[0].at)) ? list.slice(0, 1) : list); // in `s === 'draft' ? 'text-danger' : 'text-info'` only the first belongs to the state
    const after = tokens.filter((t) => t.at >= p.to && t.at < Math.min(next, end, keyOf(text, p) ? endOf(text, p) : end));
    if (after.length) return pick(after);
    const before = tokens.filter((t) => t.at < p.from && t.at >= Math.max(start, all[i - 1]?.to ?? 0));
    if (before.length) return before.slice(-1);
    const stop = Math.min(next, endOf(text, p));
    return pick(tokens.filter((t) => t.at >= end && t.at < stop)).slice(0, 1);
  });
  // `case 'paid': case 'settled': return ...` and `s === 'paid' || s === 'settled'`: the answer of the last is that of all.
  for (let i = all.length - 2; i >= 0; i -= 1) if (!mine[i].length && /^["'`]?\s*(:\s*(\w+:)?\s*case\s*["'`]?|\|\|[^;{}\n]*)$/.test(text.slice(all[i].to, all[i + 1].from))) mine[i] = mine[i + 1];
  all.forEach((p, i) => { const line = at(p.from); if (!mine[i].length) written.push({ state: p.state, line }); for (const t of mine[i]) uses.push({ state: p.state, token: t.token, line }); });
  return { uses, written };
}

/** Elements that carry a state in a class or an attribute, and whether a person sees anything in them but a colour. */
function marks(text, at, states) {
  const out = [];
  for (const m of text.matchAll(/<(span|i|b|em|strong|div|p|td|li|small|mark)\b((?:"[^"]*"|'[^']*'|\{[^{}]*\}|[^'"{}>])*)>([^<]*)(<?\/?)/gi)) {
    const [, , attributes, inside, next] = m;
    for (const state of states) if (inSelector(state).test([...attributes.matchAll(/(?:class(?:Name)?|data-[\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((a) => a[1] ?? a[2]).join(' '))) out.push({ state, line: at(m.index), empty: inside.trim() === '' && next === '</' });
  }
  return out;
}

export function scan(root, states, { exclude = [] } = {}) {
  const drop = exclude.map(pathMatcher);
  const project = projectFolders(root);
  const own = ownTokens(states);
  const names = Object.keys(states);
  const uses = []; const written = []; const rules = []; const seen = []; const unread = []; const left = {};
  const { files, closed } = listFiles(root);
  unread.push(...closed);
  const strange = strangers();
  let read = 0;
  for (const file of files.sort()) {
    const known = STYLE.test(file) || CODE.test(file);
    if (project.excluded(file)) continue;
    const skip = leftOut(file, { drop }) ?? (isTest(file) ? 'test' : null);
    if (skip) { left[skip] = (left[skip] ?? 0) + 1; continue; }
    let text;
    try {
      const stat = lstatSync(path.join(root, file));
      const odd = strangeEntry(root, file, stat, files);
      if (odd) unread.push(`${file} (${odd})`);
      if (!stat.isFile()) continue;
      if (!known) { strange.meet(root, file, stat.size, DATA); continue; }
      if (stat.size > MAX_BYTES) { unread.push(`${file} (over 1 MB)`); continue; }
      text = readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
    } catch (e) { if (e.code !== 'ENOENT') unread.push(file); continue; }
    if (text.includes('\0')) { unread.push(`${file} (${NUL})`); continue; }
    read += 1;
    const at = lineCounter(text);
    const put = (list, into) => into.push(...list.map((x) => ({ ...x, file })));
    const styles = STYLE.test(file) ? [[text, 0]] : [...text.matchAll(/(<style\b[^>]*>)([\s\S]*?)<\/style>/gi)].map((m) => [m[2], m.index + m[1].length]);
    for (const [css, from] of styles) { const r = fromStyles(blank(css, { line: !file.endsWith('.css') }), (i) => at(from + i), names, own); put(r.uses, uses); put(r.rules, rules); }
    if (CODE.test(file)) {
      const code = text.replace(/<!--[\s\S]*?-->|<style\b[\s\S]*?<\/style>/gi, (m) => m.replace(/[^\n]/g, ' '));
      const found = fromCode(/\.[cm]?[jt]sx?$/.test(file) ? blank(code, { line: true }) : code, at, names, own);
      put(found.uses, uses); put(found.written, written);
      if (MARKUP.test(file)) put(marks(code, at, names), seen);
    }
  }
  unread.push(...strange.unread().flatMap(([kind, list]) => list.map((f) => (f.endsWith(')') ? `${f.slice(0, -1)}, ${kind})` : `${f} (${kind})`))));
  return { read, left, unread, unnoticed: strange.unnoticed(), excluded: project.line(), uses, written, rules, seen, own };
}

/** Findings and doubts from a scan. */
export function judge(states, r) {
  const place = (u) => `${u.file}:${u.line}`;
  const by = (list, key) => list.reduce((m, u) => m.set(u[key], [...(m.get(u[key]) ?? []), u]), new Map());
  const findings = []; const doubts = [];
  const uses = r.uses.toSorted((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line));
  const where = (list) => [...new Set(list.map(place))].slice(0, 5).join(', ');
  for (const [state, list] of by(uses, 'state')) {
    const tokens = by(list, 'token');
    if (tokens.size > 1) findings.push(`TWO TOKENS  ${state}: ${[...tokens].map(([t, l]) => `${t} at ${where(l)}`).join('; ')}`);
    const wanted = expected(states[state], r.own);
    for (const [t, l] of tokens) if (wanted && t !== wanted) findings.push(`NOT THE MAP  ${state}: ${t} at ${where(l)}, the map says ${wanted}`);
  }
  for (const [token, list] of by(uses, 'token')) {
    const users = by(list, 'state');
    if (users.size < 2 || [...users.keys()].every((s) => expected(states[s], r.own) === token)) continue; // the map gives these one meaning
    findings.push(`TWO STATES  ${token}: ${Object.keys(states).filter((s) => users.has(s)).map((s) => `${s} at ${where(users.get(s))}`).join('; ')}`);
  }
  for (const state of Object.keys(states)) {
    const rules = r.rules.filter((x) => x.state === state && x.coloured);
    if (!rules.length || r.rules.some((x) => x.state === state && x.cue)) continue;
    const marksOf = r.seen.filter((x) => x.state === state);
    for (const m of marksOf.filter((x) => x.empty)) findings.push(`COLOUR ALONE  ${place(m)}: the mark for ${state} has no text and no picture, and its rule at ${place(rules[0])} changes only a colour  [WCAG 2.2 SC 1.4.1 Use of Color (A)]`);
    if (!marksOf.length) doubts.push(`CANNOT TELL  ${place(rules[0])}: the rule for ${state} changes only a colour, and no markup with that name was found. Look whether its text or icon is there (SC 1.4.1)`);
  }
  if (uses.length) for (const [state, list] of by(r.written, 'state')) if (!uses.some((u) => u.state === state)) doubts.push(`CANNOT TELL  ${state}: written at ${where(list)}, and no colour was seen beside it. Look where its colour is chosen`);
  return { findings, doubts };
}

function main(argv) {
  try {
    const o = parseOptions(argv.slice(2), { values: { source: '', json: '' }, lists: ['exclude'] });
    if (o.rest.length !== 1) throw new Error('usage: check-state-map.mjs <states.json> [--source <folder>] [--exclude <path>] [--json report.json]');
    const { states } = JSON.parse(readFileSync(o.rest[0], 'utf8'));
    if (!states || typeof states !== 'object' || !Object.keys(states).length) throw new Error('"states" in the map names no state');
    const wrong = o.source && rootProblem(o.source);
    if (wrong) throw new Error(wrong);
    const findings = checkMap(states).map((f) => `MAP  ${f}`);
    let doubts = [];
    if (o.source) {
      const r = scan(path.resolve(o.source), states, o);
      const j = judge(states, r);
      findings.push(...j.findings);
      doubts = [...j.doubts, ...(r.uses.length ? [] : ['NOT MEASURED  no state of the map was found beside a colour in this folder']), ...(r.unread.length ? [`NOT READ  ${r.unread.slice(0, 8).join(', ')}${r.unread.length > 8 ? ` and ${r.unread.length - 8} more` : ''}. Folders with no interface: name them in architecture.foldersWithoutInterface of .emberdoor/config.json, or use --exclude`] : [])];
      console.log(flat(`Read ${r.read} files, ${r.uses.length} places where a state meets a colour.${Object.keys(r.left).length ? ` Left out: ${Object.entries(r.left).map(([k, n]) => `${n} ${k}`).join(', ')}.` : ''}`));
      if (r.excluded) console.log(flat(`${r.excluded}.`));
      if (r.unnoticed.length) console.log(flat(unnoticedLine(r.unnoticed)));
      console.log('Names are read, the program is not run: a colour chosen in another place than the state is not seen.');
    }
    findings.forEach((f) => console.error(flat(f)));
    doubts.forEach((d) => console.error(flat(d)));
    if (o.json) writeFileSync(o.json, `${JSON.stringify({ findings, doubts }, null, 2)}\n`);
    if (!findings.length && !doubts.length) console.log(flat(`clean: ${Object.keys(states).length} states, one meaning for each colour`));
    return findings.length ? 1 : doubts.length ? 2 : 0;
  } catch (e) {
    console.error(flat(`could not measure: ${e.message}`));
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv);
