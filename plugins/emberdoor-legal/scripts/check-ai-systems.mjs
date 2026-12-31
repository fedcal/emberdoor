#!/usr/bin/env node
/**
 * Is the list of AI systems complete enough to answer a question about them? It reads the list, and looks in the source for
 * the model clients it knows. It never says which duties apply, nor which risk class a system has. Not legal advice.
 *
 *   node check-ai-systems.mjs <systems.json> [--root <project folder>] [--on YYYY-MM-DD]
 *
 *   { "systems": [{ "name": "reply drafts", "owner": "Ada Example", "calls": ["src/draft.ts"], "deployedVersion": "model-2026-05-01",
 *       "disclosure": "src/banner.tsx", "classification": "undetermined", "decidedBy": "the lawyer of the company",
 *       "evaluation": { "version": "model-2026-05-01", "suite": "v3", "dataset": "v2", "date": "2026-11-02", "metric": "accuracy",
 *         "threshold": "0.9", "result": "0.93", "acceptedBy": "Ada Example" },
 *       "oversight": { "canOverride": true, "stopControl": "flag draft.enabled", "decisionsPerDay": 40, "minutesPerReview": 3,
 *         "reviewers": 1, "minutesPerReviewerPerDay": 240 } }] }
 *
 * `calls` names files, or a folder for all that it holds; the folder of the whole project names nothing.
 * `oversight` can be "none: <why>" where no person reviews the output: that is printed, and is for a person to judge.
 * Exit 0: nothing is missing. 1: a client that no system names, or something the list does not say, or an evaluation of
 * another version, or more reviews than the reviewers have time for. 2: could not measure.
 */
import fs from 'node:fs';
import path from 'node:path';

import { day, isObject, json, oneLine, runCheck, text, unread } from '../lib/check-frame.mjs';

const NAMES = String.raw`(?:openai|anthropic|@anthropic-ai\/[\w-]+|@google\/genai|@google\/generative-ai|google\.generativeai|google\.genai|vertexai|@google-cloud\/vertexai|mistralai|@mistralai\/mistralai|cohere|cohere-ai|@aws-sdk\/client-bedrock-runtime|@azure-rest\/ai-inference|groq|groq-sdk|ollama|litellm|@ai-sdk\/(?!(?:react|vue|svelte|angular|rsc|ui-utils|provider|provider-utils)["'/])[\w-]+|langchain|langchain_\w+|@langchain\/[\w-]+)`;
/** An import as JavaScript writes it, with quotes, or as Python does, at the start of a line. A sentence is neither. */
const CLIENT = new RegExp(String.raw`(?:from|import|import\(|require\()\s*(["'])${NAMES}(?:\/[^"'\n]*)?\1|^[ \t]*(?:from[ \t]+${NAMES}[\w.]*[ \t]+import\b|import[ \t]+${NAMES}(?=[\s.,;]|$))`, 'm');
/** Libraries that do more than call a model: the call itself has to be there too. */
const WITH_A_CALL = [
  [/\bfrom\s*(["'])ai\1/, /\b(?:generateText|streamText|generateObject|streamObject|embed|embedMany|ToolLoopAgent)\s*\(/],
  [/^[ \t]*(?:import|from)[ \t]+boto3\b/m, /(["'])bedrock(?:-agent)?-runtime\1/],
];
const TYPES_ONLY = /\bimport\s+type\b[^;'"]*from\s*(["'])[^"'\n]*\1/g;
function callsModel(source) {
  const s = source.replace(TYPES_ONLY, '');
  return CLIENT.test(s) || WITH_A_CALL.some(([library, call]) => library.test(s) && call.test(s));
}
const SOURCE = /\.(?:[cm]?[jt]sx?|vue|svelte|py)$/;
const SKIPPED = new Set(['.git', 'node_modules', 'dist', 'build', 'out', 'vendor', '.venv', 'venv', 'coverage', 'test', 'tests', '__tests__']);
const CHAIN = ['suite', 'dataset', 'metric', 'threshold', 'result', 'acceptedBy'];
const NUMBERS = ['decisionsPerDay', 'minutesPerReview', 'reviewers', 'minutesPerReviewerPerDay'];
const said = (v) => text(v) || typeof v === 'number';

const sourceFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const full = path.join(dir, e.name);
  if (e.isDirectory()) return SKIPPED.has(e.name) ? [] : sourceFiles(full);
  return e.isFile() && SOURCE.test(e.name) && !/\.(?:test|spec)\./.test(e.name) ? [full] : [];
});

function evaluationProblems(e, version, on) {
  if (!isObject(e)) return ['has no evaluation'];
  const missing = CHAIN.filter((k) => !said(e[k]));
  const read = day(e.date);
  return [
    ...(e.version === version ? [] : ['was evaluated on another version than the one in use, so the evaluation is no evidence']),
    ...(missing.length ? [`has an evaluation that does not say ${missing.join(', ')}`] : []),
    ...(Number.isNaN(read) ? ['has an evaluation with no day'] : read > on ? ['has an evaluation on a day that has not come'] : []),
  ];
}

function oversightProblems(o) {
  if (typeof o === 'string' && /^none:\s*\S/.test(o)) return [];
  if (!isObject(o)) return ['does not say how a person oversees it'];
  const known = NUMBERS.every((k) => Number.isFinite(o[k]) && o[k] >= 0);
  const [needed, there] = [o.decisionsPerDay * o.minutesPerReview, o.reviewers * o.minutesPerReviewerPerDay];
  return [
    ...(o.canOverride === true ? [] : ['has reviewers who cannot change the outcome']),
    ...(text(o.stopControl) ? [] : ['has no way to be stopped']),
    ...(known ? (needed > there ? [`needs ${needed} minutes of review a day, and its reviewers have ${there}`] : []) : ['does not say how many decisions, how long a review takes, or how much time the reviewers have']),
  ];
}

function systemProblems(s, root, on) {
  const calls = Array.isArray(s.calls) ? s.calls.filter(text) : [];
  const gone = calls.filter((c) => !fs.existsSync(path.resolve(root, c.replace(/:\d+$/, ''))));
  return [
    ...(text(s.owner) ? [] : ['has no owner']),
    ...(calls.length ? gone.map((c) => `names ${c}, which is not there`) : ['does not say where the model is called']),
    ...(text(s.deployedVersion) ? (/\blatest\b/i.test(s.deployedVersion) ? ['uses a version that can change by itself'] : []) : ['does not say which version is in use']),
    ...(text(s.disclosure) ? [] : ['does not say where people are told that it is an AI']),
    ...(text(s.classification) && text(s.decidedBy) ? [] : ['does not say who decides its classification']),
    ...evaluationProblems(s.evaluation, s.deployedVersion, on), ...oversightProblems(s.oversight),
  ];
}

runCheck(([file, ...rest]) => {
  const opts = Object.fromEntries(rest.flatMap((v, i) => (i % 2 ? [] : [[v, rest[i + 1]]])));
  const on = day(opts['--on'] ?? new Date().toISOString().slice(0, 10));
  if (!text(file) || file.startsWith('--') || Object.entries(opts).some(([k, v]) => !['--root', '--on'].includes(k) || !v) || Number.isNaN(on)) return unread('usage: check-ai-systems.mjs <systems.json> [--root <project folder>] [--on YYYY-MM-DD]');
  const root = path.resolve(opts['--root'] ?? '.');
  const systems = json(file)?.systems;
  if (!Array.isArray(systems) || !systems.every(isObject)) return unread('the file has no list of systems');
  const named = systems.flatMap((s) => (Array.isArray(s.calls) ? s.calls : [])).filter(text).map((c) => path.resolve(root, c.replace(/:\d+$/, '')));
  const isNamed = (f) => named.some((n) => f === n || (n.startsWith(root + path.sep) && f.startsWith(n + path.sep)));
  const clients = sourceFiles(root).filter((f) => callsModel(fs.readFileSync(f, 'utf8')));
  if (!systems.length && !clients.length) return unread('no system in the list, and no client this check knows in the source: a call over plain HTTP is not seen');
  const found = [
    ...clients.filter((f) => !isNamed(f)).map((f) => `${path.relative(root, f).split(path.sep).join('/')} calls a model, and no system names it`),
    ...systems.flatMap((s, i) => systemProblems(s, root, on).map((p) => `${text(s.name) ? s.name : `system ${i + 1}`} ${p}`)),
  ];
  found.forEach((f) => console.log(oneLine(f)));
  systems.filter((s) => typeof s.oversight === 'string').forEach((s) => console.log(oneLine(`for a person: no one reviews ${s.name}: ${s.oversight}`)));
  console.log(`${systems.length} system(s), ${clients.length} file(s) with a client this check knows, ${found.length} to complete. Not legal advice.`);
  return found.length ? 1 : 0;
}, { unreadable: 'the list or a source file cannot be read', notJson: 'the list is not JSON' });
