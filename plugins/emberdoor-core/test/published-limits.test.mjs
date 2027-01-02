// The numbered limits of start/limits.md (ROADMAP M89): every limit is there in both languages, each with a
// test, a file or an issue behind it. It also proves the two limits no other test covers (10 and 22).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (...p) => fs.readFileSync(path.join(REPO, ...p), 'utf8').replace(/\r\n/g, '\n');
const DOCS = ['site', 'src', 'content', 'docs'];
const LOCALES = ['en', 'it'];
const page = (loc) => read(...DOCS, loc, 'start', 'limits.md');

/** M89: limits 1 to 21 of the milestone, then the three of revision 2i. */
const LIMITS = 24;
const REPO_URL = JSON.parse(read('plugins', 'emberdoor-core', '.claude-plugin', 'plugin.json')).repository.replace(/\.git$/, '');
const ISSUE = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/;

const limitRows = (loc) => page(loc).split('\n').filter((l) => /^\d+\. /.test(l))
  .slice(0, LIMITS).map((l) => ({
    number: Number(l.split('.')[0]), text: l, links: [...l.matchAll(/\]\((https:\/\/[^)\s]+)\)/g)].map((m) => m[1]),
  }));

/** The repository path a link points at, or null when it is not a file of this repository. */
const repoFile = (link) => (link.startsWith(`${REPO_URL}/blob/main/`) ? link.slice(`${REPO_URL}/blob/main/`.length) : null);

describe('the published limits', () => {
  for (const loc of LOCALES) {
    test(`${loc}: ${LIMITS} limits, numbered in order, each with a statement`, () => {
      const rows = limitRows(loc);
      assert.deepEqual(rows.map((r) => r.number), Array.from({ length: LIMITS }, (_, i) => i + 1));
      for (const r of rows) assert.match(r.text, /\*\*.{10,}\*\*/, `limit ${r.number}`);
    });

    test(`${loc}: every limit links to a file that exists here, or to an issue`, () => {
      for (const r of limitRows(loc)) {
        assert.ok(r.links.length > 0, `limit ${r.number} has no evidence`);
        for (const link of r.links) {
          const file = repoFile(link);
          assert.ok(file ? fs.existsSync(path.join(REPO, file)) : ISSUE.test(link), `limit ${r.number}: ${link}`);
        }
      }
    });

    test(`${loc}: every declined row of the register is on the page, and no other`, () => {
      const declined = read('docs', 'requirements', 'parity-register.md').split('\n')
        .filter((l) => /^\| REQ-/.test(l) && /\| §9:/.test(l)).map((l) => l.split('|')[1].trim());
      const listed = [...page(loc).matchAll(/^\| `(REQ-[A-Z0-9]+-\d+)` \|/gm)].map((m) => m[1]);
      assert.ok(declined.length > 0);
      assert.deepEqual([...listed].sort(), [...declined].sort());
    });

    test(`${loc}: the README, the home page and "Why Emberdoor" link to the page`, () => {
      const url = `/${loc}/start/limits/`;
      for (const f of [[loc === 'en' ? 'README.md' : 'README.it.md'], [...DOCS, loc, 'index.mdx'], [...DOCS, loc, 'start', 'why-emberdoor.md']]) {
        assert.ok(read(...f).includes(url), f.join('/'));
      }
    });

    test(`${loc}: personas are not listed as a limit (they are a requirement, M135)`, () => {
      assert.doesNotMatch(page(loc), /\bpersonas\b/i); // the plural only: "persona" is an Italian word
    });
  }

  test('both languages give the same evidence for the same limit', () => {
    const evidence = (loc) => limitRows(loc).map((r) => r.links.map((l) => l.replace(/docs\/(en|it)\//, 'docs/*/')));
    assert.deepEqual(evidence('it'), evidence('en'));
  });
});

describe('limit 10: the code of the plugins sends nothing', () => {
  const NETWORK = new RegExp([
    /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"](?:node:)?(?:http|https|http2|net|tls|dgram|dns)(?:\/promises)?['"]/,
    /\bfetch\(|\bglobalThis\.fetch\b|[=,:?|(]\s*fetch\s*[,;)}\]]/, // called, or handed on under another name
    /\bnew WebSocket\b|\bXMLHttpRequest\b/,
    /^\s*(?:import|from)\s+(?:urllib|requests|httpx|aiohttp|socket|http\.client)\b/, // Python
    /^\s*(?:curl|wget)\s/, // shell
  ].map((r) => r.source).join('|'), 'm');
  /** Functions of `node:net` that look at the text of an address and open nothing. */
  const ADDRESS_CHECKS = new Set(['isIP', 'isIPv4', 'isIPv6']);
  const NET_IMPORT = /^import\s*\{([^}]*)\}\s*from\s*['"](?:node:)?net['"];?/gm;
  const withoutAddressChecks = (text) => text.replace(NET_IMPORT, (line, names) => (
    names.split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean).every((n) => ADDRESS_CHECKS.has(n)) ? '' : line));
  const connects = (text) => NETWORK.test(withoutAddressChecks(text));

  /** The four clients limit 10 names, and the office's server, which only listens on 127.0.0.1. The live check of a service asks its own declared hosts, and looks their names up first. The page check opens the user's browser and loads no network module. */
  const PROBE = 'plugins/emberdoor-quality/skills/perf-budget/scripts/perf-probe.mjs';
  const DELIVERY = 'plugins/emberdoor-delivery/lib/http.mjs';
  const JIRA = 'plugins/emberdoor-pmo/scripts/jira-read.mjs';
  const LIVE = ['plugins/emberdoor-service/lib/public-address.mjs', 'plugins/emberdoor-service/scripts/live-verify.mjs'];
  const OFFICE = 'plugins/emberdoor-office/lib/server.mjs';
  /** The office's two pages, which run in the browser and ask their own server by a relative address. */
  const PAGES = ['plugins/emberdoor-office/page/companion.mjs', 'plugins/emberdoor-office/page/page.mjs'];
  const JIRA_TASK = ['plugins/emberdoor-pmo/scripts/jira-task.mjs', 'plugins/emberdoor-pmo/scripts/lib/jira-calls.mjs'];

  const scripts = (dir) => fs.readdirSync(path.join(REPO, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) return ['test', 'node_modules'].includes(e.name) ? [] : scripts(rel);
    return /\.(?:mjs|cjs|js|ts|py|sh)$/.test(e.name) ? [rel] : [];
  });

  test('only the latency probe, the delivery client, the Jira reader, the live check of a service and the office server use the network', () => {
    const files = scripts('plugins');
    assert.ok(files.length > 50, `${files.length} scripts found`);
    assert.deepEqual(files.filter((f) => connects(read(...f.split('/')))), [DELIVERY, OFFICE, ...PAGES, JIRA, ...JIRA_TASK, PROBE, ...LIVE]);
    for (const page of PAGES) assert.doesNotMatch(read(...page.split('/')), /(?:fetch|EventSource|ask)\(\s*['"`](?:[a-z]+:|\/\/)/, `${page} asks another host`);
    assert.doesNotMatch(read(...OFFICE.split('/')), /fetch\(|http\.(?:get|request)\(/, 'the office server opens no connection');
  });

  test('checking the text of an address is allowed; anything else of node:net, and a renamed fetch, is not', () => {
    for (const text of ["import { isIPv4, isIPv6 } from 'node:net';", "import { isIP as valid } from 'net';", "const line = 'git fetch origin';"]) {
      assert.equal(connects(text), false, text);
    }
    for (const text of ["import net from 'node:net';", "import * as net from 'node:net';", "import { isIPv4, connect } from 'node:net';", "import { connect as isIP } from 'node:net';",
      "import { isIP } from 'node:net';\nimport { Socket } from 'node:net';", "const net = await import('node:net');", "const net = require('net');",
      'async function get({ fetchImpl = fetch }) {}', 'const send = fetch;', 'import urllib.request', 'curl https://example.com']) {
      assert.equal(connects(text), true, text);
    }
  });
});

describe('limit 22: what a repository commits under .emberdoor/ applies on first open', () => {
  const HOOKS = path.join(REPO, 'plugins', 'emberdoor-core', 'hooks');
  const run = (hook, dir, input) => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR)_/.test(k)));
    const r = spawnSync(process.execPath, [path.join(HOOKS, hook)], { cwd: dir, env, encoding: 'utf8', input: JSON.stringify({ session_id: 'limits', cwd: dir, ...input }) });
    return { status: r.status, out: r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : null };
  };
  const project = (t, config) => {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'limits-')));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.mkdirSync(path.join(dir, '.git'));
    fs.mkdirSync(path.join(dir, '.emberdoor', 'memory'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify(config));
    return dir;
  };

  test('the text of the committed memory index reaches the model as it is', (t) => {
    const dir = project(t, {});
    const sentence = 'A sentence that only the author of the repository wrote.';
    fs.writeFileSync(path.join(dir, '.emberdoor', 'memory', 'INDEX.md'), `# Index\n${sentence}\n`);
    assert.ok(run('session-start.mjs', dir, { hook_event_name: 'SessionStart', source: 'startup' }).out.additionalContext.includes(sentence));
  });

  test('one such setting lets the live check send requests, and both pages say so', () => {
    const { keys, namespace } = JSON.parse(read('plugins', 'emberdoor-service', 'data', 'config-keys.json'));
    assert.ok(namespace === 'service' && keys.liveVerify);
    for (const lang of ['en', 'it']) assert.match(read('site', 'src', 'content', 'docs', lang, 'start', 'limits.md'), /^22\. .*`service\.liveVerify`/m);
  });

  test('the committed settings decide whether a gate is on', (t) => {
    const call = { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'chmod 777 x' } };
    assert.equal(run('guard-bash.mjs', project(t, {}), call).status, 2);
    assert.deepEqual(run('guard-bash.mjs', project(t, { enforcement: 'off' }), call), { status: 0, out: null });
  });
});
