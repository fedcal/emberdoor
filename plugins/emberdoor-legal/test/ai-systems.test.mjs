/** check-ai-systems, run on a project with one model client. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ai-systems-')));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const SCRIPT = fileURLToPath(new URL('../scripts/check-ai-systems.mjs', import.meta.url));
fs.mkdirSync(path.join(dir, 'src'));
fs.writeFileSync(path.join(dir, 'src', 'draft.ts'), "import OpenAI from 'openai';\n");
fs.writeFileSync(path.join(dir, 'src', 'prices.ts'), "// we moved away from openai and others\nexport const note = 'openai';\n");
function check(doc, root = '.') {
  fs.writeFileSync(path.join(dir, 'systems.json'), typeof doc === 'string' ? doc : JSON.stringify(doc));
  const r = spawnSync(process.execPath, [SCRIPT, 'systems.json', '--root', root, '--on', '2026-12-31'], { cwd: dir, encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
}
const EVALUATION = { version: 'model-2026-05-01', suite: 'v3', dataset: 'v2', date: '2026-11-02', metric: 'accuracy', threshold: '0.9', result: 0.93, acceptedBy: 'Ada Example' };
const OVERSIGHT = { canOverride: true, stopControl: 'flag draft.enabled', decisionsPerDay: 40, minutesPerReview: 3, reviewers: 1, minutesPerReviewerPerDay: 240 };
const SYSTEM = { name: 'reply drafts', owner: 'Ada Example', calls: ['src/draft.ts:1'], deployedVersion: 'model-2026-05-01', disclosure: 'src/draft.ts', classification: 'undetermined', decidedBy: 'the lawyer of the company', evaluation: EVALUATION, oversight: OVERSIGHT };
const one = (over) => check({ systems: [{ ...SYSTEM, ...over }] });
const says = (r, words) => { assert.equal(r.code, 1, r.text); assert.match(r.text, words); };

test('a list that says everything: 0, and it claims no compliance', () => {
  const r = one({});
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /Not legal advice/);
  assert.doesNotMatch(r.text, /complian|lawful|high-risk/i);
});

test('a file that calls a model and is in no system: 1; a text that only names a vendor is not one', () => {
  const r = one({ calls: ['src/prices.ts'] });
  says(r, /src\/draft\.ts calls a model, and no system names it/);
  assert.doesNotMatch(r.text, /prices\.ts calls/);
  says(check({ systems: [] }), /draft\.ts calls a model/);
  for (const line of ['import anthropic', 'from openai import OpenAI', 'from google.genai.types import Part', "const c = require('@anthropic-ai/sdk');"]) {
    fs.mkdirSync(path.join(dir, 'py'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'py', 'a.py'), `${line}\n`);
    says(check({ systems: [] }, 'py'), /a\.py calls a model/);
    fs.rmSync(path.join(dir, 'py', 'a.py'));
  }
});

test('a folder named by a system covers its files, and the whole project does not', () => {
  assert.equal(one({ calls: ['src/'] }).code, 0);
  for (const all of ['.', '..']) says(one({ calls: [all] }), /draft\.ts calls a model, and no system names it/);
  says(one({ calls: ['sr'] }), /draft\.ts calls a model/);
});

test('the clients in use today are known, and a type, a screen part or another service of the cloud is not a call', () => {
  const read = (line, name) => {
    fs.mkdirSync(path.join(dir, 'other'), { recursive: true });
    const file = path.join(dir, 'other', name);
    fs.writeFileSync(file, `${line}\n`);
    const r = check({ systems: [] }, 'other');
    fs.rmSync(file);
    return r;
  };
  for (const line of ["import { openai } from '@ai-sdk/openai';", "import { generateText } from 'ai';\nawait generateText({ model });", "import { VertexAI } from '@google-cloud/vertexai';", "import Groq from 'groq-sdk';"]) says(read(line, 'a.ts'), /a\.ts calls a model/);
  for (const line of ['import vertexai', 'from vertexai.generative_models import GenerativeModel', "import boto3\nc = boto3.client('bedrock-runtime')", 'import litellm']) says(read(line, 'a.py'), /a\.py calls a model/);
  for (const line of ["import type { UIMessage } from 'ai';", "import { useChat } from '@ai-sdk/react';", "import type Anthropic from '@anthropic-ai/sdk';"]) assert.equal(read(line, 'a.ts').code, 2, line);
  assert.equal(read("import boto3\ns3 = boto3.client('s3')", 'a.py').code, 2);
});

test('an evaluation of another version, with no day or with a gap is no evidence: 1', () => {
  says(one({ deployedVersion: 'model-2026-09-01' }), /evaluated on another version/);
  says(one({ evaluation: undefined }), /has no evaluation/);
  says(one({ evaluation: { ...EVALUATION, date: '2027-01-02' } }), /day that has not come/);
  says(one({ evaluation: { ...EVALUATION, acceptedBy: '', threshold: undefined } }), /does not say threshold, acceptedBy/);
  says(one({ deployedVersion: 'model-latest', evaluation: { ...EVALUATION, version: 'model-latest' } }), /can change by itself/);
});

test('oversight that has no time, no power or no stop is named: 1; where nobody reviews, a person is told', () => {
  says(one({ oversight: { ...OVERSIGHT, decisionsPerDay: 400 } }), /needs 1200 minutes of review a day, and its reviewers have 240/);
  says(one({ oversight: { ...OVERSIGHT, canOverride: false } }), /cannot change the outcome/);
  says(one({ oversight: { ...OVERSIGHT, stopControl: '' } }), /no way to be stopped/);
  says(one({ oversight: { ...OVERSIGHT, reviewers: undefined } }), /how much time the reviewers have/);
  says(one({ oversight: 'none' }), /how a person oversees it/);
  const none = one({ oversight: 'none: it only sorts a list the user sees' });
  assert.deepEqual([none.code, /for a person: no one reviews reply drafts/.test(none.text)], [0, true]);
});

test('no owner, no place, no disclosure, nobody who decides: 1, each on its line', () => {
  const r = one({ owner: '', calls: ['src/gone.ts'], disclosure: undefined, decidedBy: undefined });
  says(r, /has no owner[\s\S]*src\/gone\.ts, which is not there[\s\S]*told that it is an AI[\s\S]*who decides its classification/);
});

test('nothing in the list and nothing known in the source, or no list: 2', () => {
  fs.mkdirSync(path.join(dir, 'empty'), { recursive: true });
  assert.equal(check({ systems: [] }, 'empty').code, 2);
  assert.equal(check({}).code, 2);
  assert.equal(check('{').code, 2);
  assert.equal(check({ systems: [SYSTEM] }, 'gone').code, 2);
});
