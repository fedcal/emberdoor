/**
 * The output of `emberdoor init` that the READMEs and the documentation pages show is what the command
 * prints. The samples are found by their first line, so a new one is compared too. Each is compared
 * line by line with a real run in a project like the one its page describes.
 */
import './fixtures/own-home.mjs';
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { envNames } from '../lib/names.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.join(CORE, '..', '..');
const CLI = path.join(CORE, 'bin', 'emberdoor.mjs');
const PAGES = ['README.md', 'README.it.md', ...['en', 'it'].flatMap((l) => pagesIn(`site/src/content/docs/${l}`))];
const FIRST = /^(?:Initialised|Repaired) Emberdoor state in /;
const LAST = /^Next: /;

/** The project of the quickstart: a Spring Boot service with an Angular frontend, and only the kernel enabled. */
const QUICKSTART = { 'pom.xml': '<project/>\n', 'frontend/package.json': '{ "dependencies": { "@angular/core": "22.0.0" } }\n' };
const projectOf = (page) => (/\/start\/quickstart\.mdx$/.test(page) ? QUICKSTART : {});

function pagesIn(dir) {
  return fs.readdirSync(path.join(REPO, dir), { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.mdx?$/.test(e.name))
    .map((e) => path.relative(REPO, path.join(e.parentPath, e.name)).split(path.sep).join('/')).sort();
}

/** `[{ page, line, lines, rest }]`: the output, first line to last, without the margin of the page, and what follows it in the block. */
function samplesIn(page) {
  const text = fs.readFileSync(path.join(REPO, page), 'utf8').split(/\r?\n/);
  return text.flatMap((raw, at) => {
    const margin = /^ */.exec(raw)[0];
    if (!FIRST.test(raw.trimStart())) return [];
    const fence = text.findIndex((l, i) => i > at && l.trimStart().startsWith('```'));
    const lines = text.slice(at, fence < 0 ? undefined : fence).map((l) => (l.startsWith(margin) ? l.slice(margin.length) : l));
    const end = lines.findIndex((l) => LAST.test(l));
    return [{ page, line: at + 1, lines: end < 0 ? lines : lines.slice(0, end + 1), rest: end < 0 ? [] : lines.slice(end + 1) }];
  });
}

const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

function run(cwd, home, script, args = [], input = undefined) {
  const left = ['CLAUDE', 'GIT_', ...envNames('')];
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !left.some((start) => k.startsWith(start))));
  return spawnSync(process.execPath, [script, ...args], { cwd, env: { ...env, HOME: home, USERPROFILE: home, AI_AGENT: SUPPORTED_AI_AGENT }, encoding: 'utf8', input, timeout: 60_000 });
}

/** What `init` prints the first time and the second time, in a new project with these files. */
function printed(files) {
  const at = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-samples-')));
  made.push(at);
  const [home, cwd] = [path.join(at, 'home'), path.join(at, 'project')];
  const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
  put(path.join(home, '.claude', 'settings.json'), '{ "enabledPlugins": { "emberdoor-core@emberdoor": true } }');
  fs.mkdirSync(cwd);
  assert.equal(spawnSync('git', ['init', '-q'], { cwd }).status, 0);
  for (const [name, text] of Object.entries(files)) put(path.join(cwd, name), text);
  const [Initialised, Repaired] = [1, 2].map(() => {
    const r = run(cwd, home, CLI, ['init']);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trimEnd().split(/\r?\n/);
  });
  return { Initialised, Repaired, cwd, home };
}

describe('the output of `emberdoor init` on the pages is what it prints', () => {
  const samples = PAGES.flatMap(samplesIn);

  test('each page known to show it is found, in both languages', () => {
    const pages = new Set(samples.map((s) => s.page));
    const docs = ['start/quickstart.mdx', 'reference/cli.md', 'tutorials/first-gated-change.md'];
    const known = ['README.md', 'README.it.md', ...['en', 'it'].flatMap((l) => docs.map((p) => `site/src/content/docs/${l}/${p}`))];
    assert.deepEqual(known.filter((p) => !pages.has(p)), []);
  });

  for (const { page, line, lines } of samples) {
    test(`${page}:${line}`, () => {
      assert.deepEqual(lines, printed(projectOf(page))[lines[0].split(' ')[0]]);
    });
  }

  for (const page of ['README.md', 'README.it.md']) {
    test(`${page}: the refusal after it, and the exit code, are those of the hook`, () => {
      const text = fs.readFileSync(path.join(REPO, page), 'utf8');
      const [sample] = samplesIn(page);
      const input = /^echo '(\{.*\})' \\$/m.exec(text)[1];
      const { cwd, home } = printed({});
      const r = run(cwd, home, path.join(CORE, 'hooks', 'guard-bash.mjs'), [], input);
      assert.deepEqual(sample.rest.filter(Boolean), [...r.stderr.split(/\r?\n/).filter(Boolean), `exit ${r.status}`]);
    });
  }
});

describe('the first gate of the quickstart: a "done" with no test run', () => {
  const CLAIM = 'All tests pass. Ready to merge.';
  for (const [page, heading] of [['site/src/content/docs/en/start/quickstart.mdx', '## Your first gate'], ['site/src/content/docs/it/start/quickstart.mdx', '## Il tuo primo gate']]) {
    test(`${page} has the prepared prompt and shows what the gate answers to it`, () => {
      const text = fs.readFileSync(path.join(REPO, page), 'utf8');
      const step = text.slice(text.indexOf(`\n${heading}`)).split(/\n## /)[1] ?? '';
      assert.ok(`## ${step}`.startsWith(heading), 'the page has no such section');
      // The blocks sit inside a numbered list, so they are indented as the list is.
      const blocks = [...step.matchAll(/^( *)```[^\n]*\n([^]*?)\n\1```$/gm)].map((m) => m[2].replaceAll(`\n${m[1]}`, '\n').slice(m[1].length));
      const prompt = blocks.find((b) => b.endsWith(CLAIM));
      assert.ok(prompt, 'the section asks for the claim');
      const shown = blocks.find((b) => b.startsWith('Emberdoor gate'));

      const { cwd, home } = printed({});
      const transcript = path.join(home, 'turn.jsonl');
      fs.writeFileSync(transcript, `${JSON.stringify({ type: 'user', message: { role: 'user', content: prompt } })}\n`);
      const input = { cwd, session_id: 'sample', hook_event_name: 'Stop', transcript_path: transcript, last_assistant_message: CLAIM };
      const answer = JSON.parse(run(cwd, home, path.join(CORE, 'hooks', 'stop-verify.mjs'), [], JSON.stringify(input)).stdout);
      assert.equal(answer.decision, 'block');
      assert.equal(shown, answer.reason);
    });
  }
});
