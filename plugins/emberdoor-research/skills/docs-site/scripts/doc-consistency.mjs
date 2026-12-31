#!/usr/bin/env node
/**
 * doc-consistency — find where a tree of Markdown documents contradicts itself.
 *
 *   node doc-consistency.mjs [<docs dir>] [--config <file>] [--json]
 *
 * <docs dir> defaults to `docs`. The configuration is --config, or the nearest
 * `.emberdoor/doc-consistency.json` at or above <docs dir>; its keys are in
 * ../references/doc-consistency.md. Reads only; writes nothing and uses no network.
 *
 * Checks (the id is what appears in the output and in --json):
 *   broken-link    a relative link names a path that does not exist (case-sensitive everywhere)
 *   broken-anchor  a fragment names no heading or id of its target, with GitHub's heading slugs
 *   orphan         a file no chain of links reaches from an entry index
 *   duplicate-id   one id defined twice in a family        (needs `idFamilies`)
 *   stale-range    an index says R-01…R-23 and R-35 exists (needs `idFamilies`)
 *   retired-term   a term withdrawn by a decision is still used (needs `retiredTerms`)
 *
 * EXIT CODES
 *   0  everything configured was measured and no error-severity finding exists
 *   1  at least one error-severity finding
 *   2  could not measure: no directory, no Markdown, no entry index, an unusable configuration or
 *      argument, or an id family with no definition. 2 wins over 1; findings are still printed.
 *
 * --json prints { root, config, files, checks, findings[], notChecked, unmeasured[], counts, exit }.
 *
 * Node >= 22, standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { printJson, visibleLine } from '../../../lib/printable.mjs';
import { CHECKS, ConfigError, loadConfig } from './lib/consistency-config.mjs';
import * as check from './lib/consistency-checks.mjs';

const USAGE = 'usage: node doc-consistency.mjs [<docs dir>] [--config <file>] [--json]';
const ID_CHECKS = ['duplicate-id', 'stale-range'];

function readArgs(argv) {
  const options = { json: { type: 'boolean' }, config: { type: 'string' }, help: { type: 'boolean', short: 'h' } };
  try {
    const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options });
    if (positionals.length > 1) throw new Error('give one directory');
    return { dir: positionals[0] ?? 'docs', ...values };
  } catch (e) {
    throw new ConfigError(`${e.message}\n${USAGE}`);
  }
}

function loadDocuments(root, config) {
  if (!fs.statSync(root, { throwIfNoEntry: false })?.isDirectory()) throw new ConfigError(`${root} is not a directory`);
  const tree = check.loadTree(root, config);
  if (tree.size === 0) throw new ConfigError(`${root} holds no Markdown file that is not excluded`);
  return tree;
}

/** Runs the two id checks for every family; a family with no definition is unmeasured. */
function checkFamilies(tree, config) {
  const results = config.families.map((family) => ({ family, definitions: check.definitionsOf(tree, family) }));
  const measured = results.filter((r) => r.definitions.length > 0);
  return {
    duplicates: measured.flatMap((r) => check.checkDuplicateIds(r.definitions)),
    ranges: measured.flatMap((r) => check.checkRanges(tree, config, r.family, r.definitions)),
    unmeasured: results.filter((r) => r.definitions.length === 0)
      .map(({ family }) => `id family ${family.name}: no definition found by ${family.definedBy}`),
  };
}

function statusOf(id, config) {
  if (config.severity[id] === 'off') return 'off';
  if (ID_CHECKS.includes(id) && config.families.length === 0) return 'skipped';
  return id === 'retired-term' && config.terms.length === 0 ? 'skipped' : 'measured';
}

/** What was asked for and could not be answered. A check that is off asks for nothing. */
function unmeasuredOf(config, hasEntry, families) {
  const isOff = (id) => config.severity[id] === 'off';
  return [
    ...(hasEntry || isOff('orphan') ? [] : ['orphan: no entry index; set "indexes" in the configuration']),
    ...(ID_CHECKS.every(isOff) ? [] : families.unmeasured),
  ];
}

function measure(root, config) {
  const tree = loadDocuments(root, config);
  const links = check.readLinks(root, tree);
  const families = checkFamilies(tree, config);
  const hasEntry = [...tree.keys()].some(config.isEntry);
  const found = {
    'broken-link': check.checkLinks(links),
    'broken-anchor': check.checkAnchors(tree, links),
    orphan: hasEntry ? check.checkOrphans(tree, links, config) : [],
    'duplicate-id': families.duplicates,
    'stale-range': families.ranges,
    'retired-term': check.checkTerms(tree, config.terms),
  };
  const countKind = (kind) => links.filter((l) => l.kind === kind).length;
  return {
    files: tree.size,
    checks: Object.fromEntries(CHECKS.map((id) => [id, { status: statusOf(id, config), severity: config.severity[id] }])),
    findings: CHECKS.filter((id) => statusOf(id, config) === 'measured')
      .flatMap((id) => found[id].map((f) => ({ check: id, severity: config.severity[id], ...f }))),
    notChecked: { externalLinks: countKind('external'), absoluteLinks: countKind('absolute') },
    unmeasured: unmeasuredOf(config, hasEntry, families),
  };
}

function report(root, config) {
  const result = measure(root, config);
  const count = (severity) => result.findings.filter((f) => f.severity === severity).length;
  const counts = { error: count('error'), warning: count('warning') };
  const exit = result.unmeasured.length > 0 ? 2 : Number(counts.error > 0);
  return { root, config: config.source, ...result, counts, exit };
}

function summaryLine(r, id) {
  const { status } = r.checks[id];
  if (status === 'measured') return `  ${id.padEnd(14)} ${r.findings.filter((f) => f.check === id).length}`;
  return `  ${id.padEnd(14)} ${status === 'skipped' ? 'skipped (not configured)' : status}`;
}

function readable(r) {
  const lines = r.findings.map((f) => visibleLine(`${f.file}:${f.line}  [${f.check}] ${f.severity}: ${f.message}`));
  return [
    ...lines,
    ...(lines.length > 0 ? [''] : []),
    visibleLine(`doc-consistency: ${r.files} files in ${r.root}; configuration: ${r.config ?? 'none'}`),
    ...CHECKS.map((id) => summaryLine(r, id)),
    `  not checked: ${r.notChecked.externalLinks} external links, ${r.notChecked.absoluteLinks} site-absolute links`,
    ...r.unmeasured.map((u) => visibleLine(`  COULD NOT MEASURE ${u}`)),
    `${r.counts.error} errors, ${r.counts.warning} warnings`,
  ].join('\n');
}

function main() {
  const args = readArgs(process.argv.slice(2));
  if (args.help) { console.log(USAGE); return 0; }
  const root = path.resolve(args.dir);
  const result = report(root, loadConfig({ file: args.config, start: root }));
  console.log(args.json ? printJson(result) : readable(result));
  return result.exit;
}

try {
  process.exitCode = main();
} catch (e) {
  console.error(`doc-consistency: ${visibleLine(e instanceof ConfigError ? e.message : e.stack)}`);
  process.exitCode = 2;
}
