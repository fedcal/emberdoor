#!/usr/bin/env node
/**
 * Does a contract ask only for what its consumer reads? It compares a Pact file with the source of the consumer.
 *
 *   node check-pact.mjs <pact file> --consumer <source folder>
 *
 * Exit 0: every interaction has a provider state under 80 characters, and each field its response asserts is named in the
 * source. 1: one of these is not so. 2: could not measure: no interaction, or a source folder with no source that can be read.
 * It finds a name as a whole word, so a field with a common name can be found where it is not read. It does not run the
 * provider, and does not count the calls that no interaction covers.
 */
import fs from 'node:fs';
import path from 'node:path';

import { isObject, json, oneLine, runCheck, text, unread } from '../lib/check-frame.mjs';

const LONGEST_STATE = 80;
const MAX_FILES = 5000;
const SOURCE = /\.(?:[cm]?[jt]sx?|vue|svelte|java|kt|kts|py|go|rb|cs|php|swift|dart|scala|rs)$/;
const SKIPPED = new Set(['.git', 'node_modules', 'dist', 'build', 'out', 'target', 'vendor', 'coverage', '.venv', 'pacts', 'pact']);
/** The tests of a contract name every field of it, so they say nothing about what the consumer reads. */
const TEST_FILE = /(?:^|[._-])(?:test|tests|spec|pact)\.|(?:Test|Tests|IT|Pact)\.(?:java|kt|cs|scala)$|_test\.(?:go|py|rb|dart)$|^test_/;
const TEST_FOLDER = new Set(['test', 'tests', '__tests__', 'spec', 'e2e']);

function sourceFiles(root) {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(root, e.name);
    if (e.isDirectory()) return SKIPPED.has(e.name) || TEST_FOLDER.has(e.name) ? [] : sourceFiles(full);
    return e.isFile() && SOURCE.test(e.name) && !TEST_FILE.test(e.name) ? [full] : [];
  });
}

/** The names of the fields of a body, at every depth. */
const fieldsOf = (v) => (Array.isArray(v) ? v.flatMap(fieldsOf) : isObject(v) ? Object.entries(v).flatMap(([k, inner]) => [k, ...fieldsOf(inner)]) : []);

/** The body of a response: as it is up to version 3, under `content` in version 4. */
function bodyOf(response) {
  const body = response?.body;
  if (!isObject(body) || !Object.hasOwn(body, 'content')) return body;
  if (body.encoded) return undefined;
  if (typeof body.content !== 'string') return body.content;
  try { return JSON.parse(body.content); } catch { return undefined; }
}

function problems(i, words) {
  const states = (Array.isArray(i.providerStates) ? i.providerStates.map((s) => s?.name) : [i.providerState ?? i.provider_state]).filter(text);
  const unknown = [...new Set(fieldsOf(bodyOf(i.response)))].filter((f) => !words.has(f));
  return [
    ...(states.length ? [] : ['has no provider state']),
    ...states.filter((s) => s.length >= LONGEST_STATE).map(() => `has a provider state of ${LONGEST_STATE} characters or more`),
    ...(unknown.length ? [`asserts what the consumer never names: ${unknown.join(', ')}`] : []),
  ];
}

runCheck(([file, flag, folder, ...more]) => {
  if (!text(file) || flag !== '--consumer' || !text(folder) || more.length) return unread('usage: check-pact.mjs <pact file> --consumer <source folder>');
  const interactions = json(file)?.interactions;
  if (!Array.isArray(interactions) || !interactions.length || !interactions.every(isObject)) return unread('the file has no interaction: it is no Pact file, or an empty one');
  const http = interactions.filter((i) => isObject(i.response));
  const files = sourceFiles(folder);
  if (!files.length || files.length > MAX_FILES) return unread(files.length ? `more than ${MAX_FILES} source files: give a smaller folder` : 'the consumer folder has no source file this check knows, tests left out');
  const words = new Set(files.flatMap((f) => fs.readFileSync(f, 'utf8').match(/[\p{L}\p{N}_$-]+|[\p{L}\p{N}_$]+/gu) ?? []).flatMap((w) => [w, ...w.split('-')]));
  const found = http.flatMap((i, n) => problems(i, words).map((p) => `${i.description ?? `interaction ${n + 1}`}: ${p}`));
  found.forEach((f) => console.log(oneLine(f)));
  console.log(`${http.length} interaction(s) compared with ${files.length} source file(s), ${found.length} to correct`);
  if (http.length < interactions.length) unread(`${interactions.length - http.length} interaction(s) with no response, such as messages`);
  return found.length ? 1 : http.length < interactions.length ? 2 : 0;
}, { unreadable: 'the contract or a source file cannot be read', notJson: 'the contract is not JSON' });
