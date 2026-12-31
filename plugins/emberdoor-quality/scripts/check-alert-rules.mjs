#!/usr/bin/env node
/**
 * Has every alert a runbook and an owner? It reads files of Prometheus alerting rules, as text.
 *
 *   node check-alert-rules.mjs <rules file>... [--root <project folder>]
 *
 * An alert passes with a label or an annotation `owner`, and one `runbook_url` or `runbook` that is an address or a file of
 * the project. Exit 0: each has both. 1: one lacks an owner, a runbook, or the file it points at. 2: could not measure: no
 * alert in a file, or a way of writing it that this reader does not follow (a map on one line, an anchor, the template of a
 * chart: render it first, for example with `helm template`, and check the result).
 * It opens no address, and does not say whether an alert is worth waking somebody.
 */
import fs from 'node:fs';
import path from 'node:path';

import { oneLine, runCheck, unread } from '../lib/check-frame.mjs';

const indent = (line) => /^ */.exec(line)[0].length;
const value = (s) => s.trim().replace(/^(["'])(.*)\1(?:\s+#.*)?$/, '$2').replace(/^#.*$|\s+#.*$/, '').trim();
const TEMPLATE_LINE = /^\s*(?:-\s*)?\{\{/;

/** The lines of a rule: from its dash to the next line that stands no deeper than the dash. A line of a template ends nothing. */
function blockAt(lines, start) {
  const dash = indent(lines[start]);
  const next = lines.findIndex((l, i) => i > start && l.trim() && !/^\s*#/.test(l) && !TEMPLATE_LINE.test(l) && indent(l) <= dash);
  return lines.slice(start, next < 0 ? undefined : next).map((l, i) => (i ? l : l.replace('-', ' ')));
}

/** { labels, annotations } of a rule, or null when one is written in a way this reader does not follow. */
function marksOf(block) {
  const depth = indent(block[0]);
  // Prometheus has templates of its own, inside a value. One that stands among the keys belongs to a chart.
  if (block.some((l) => TEMPLATE_LINE.test(l) && indent(l) <= depth)) return null;
  const read = (name) => {
    const at = block.findIndex((l) => indent(l) === depth && l.trim().startsWith(`${name}:`));
    if (at < 0) return {};
    if (value(block[at].trim().slice(name.length + 1))) return null;
    const inside = block.slice(at + 1);
    const end = inside.findIndex((l) => l.trim() && !/^\s*#/.test(l) && indent(l) <= depth);
    const own = (end < 0 ? inside : inside.slice(0, end)).filter((l) => l.trim() && !/^\s*#/.test(l));
    if (own.some((l) => (TEMPLATE_LINE.test(l) && indent(l) <= indent(own[0])) || /^\s*<<:/.test(l))) return null;
    return Object.fromEntries(own.filter((l) => indent(l) === indent(own[0])).map((l) => /^\s*["']?([\w.-]+)["']?\s*:(.*)$/.exec(l)).filter(Boolean).map((m) => [m[1], value(m[2])]));
  };
  const [labels, annotations] = [read('labels'), read('annotations')];
  return labels && annotations ? { ...labels, ...annotations } : null;
}

function runbookProblem(ref, root) {
  if (!ref) return 'has no runbook';
  if (/^https?:\/\/\S/.test(ref)) return null;
  const file = path.resolve(root, ref.replace(/#.*$/, ''));
  if (path.relative(root, file).startsWith('..')) return 'has a runbook outside the project';
  return fs.statSync(file, { throwIfNoEntry: false })?.isFile() ? null : 'points at a runbook that is not there';
}

function readFile(file, root) {
  const lines = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
  const unseen = [];
  const found = [];
  const starts = lines.flatMap((l, i) => (/^\s*-\s+(?:["']?alert["']?)\s*:/.test(l) ? [i] : []));
  const mentions = lines.filter((l) => /(?:^|[\s{,-])["']?alert["']?\s*:/.test(l) && !/^\s*#/.test(l)).length;
  if (mentions > starts.length) unseen.push(`${file}: ${mentions - starts.length} alert(s) that do not open with "- alert:"`);
  if (!mentions) unseen.push(`${file}: no alert`);
  for (const at of starts) {
    const name = `${file}:${at + 1} ${value(lines[at].replace(/^[^:]*:/, ''))}`;
    const marks = marksOf(blockAt(lines, at));
    const runbookRef = marks?.runbook_url || marks?.runbook;
    if (!marks || (runbookRef?.includes('{{') && !/^https?:/.test(runbookRef))) { unseen.push(`${name}: labels or annotations written in a way this check does not follow`); continue; }
    if (!marks.owner) found.push(`${name} has no owner`);
    const runbook = runbookProblem(runbookRef, root);
    if (runbook) found.push(`${name} ${runbook}`);
  }
  return { found, unseen, alerts: starts.length };
}

runCheck((argv) => {
  const at = argv.indexOf('--root');
  const files = at < 0 ? argv : argv.toSpliced(at, 2);
  if (!files.length || files.some((f) => f.startsWith('--')) || (at >= 0 && !argv[at + 1])) return unread('usage: check-alert-rules.mjs <rules file>... [--root <project folder>]');
  const read = files.map((f) => readFile(f, path.resolve(at < 0 ? '.' : argv[at + 1])));
  const found = read.flatMap((r) => r.found);
  const unseen = read.flatMap((r) => r.unseen);
  found.forEach((f) => console.log(oneLine(f)));
  console.log(`${read.reduce((n, r) => n + r.alerts, 0)} alert(s) read, ${found.length} thing(s) missing`);
  if (unseen.length) unread(unseen);
  return found.length ? 1 : unseen.length ? 2 : 0;
}, { unreadable: 'a rules file cannot be read' });
