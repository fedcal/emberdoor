/**
 * M100 re-review N1, N3, N4 and F1d: the shapes SKILL.md lists do not print, ordinary text stays
 * readable, the output audit is a second rule of its own, and nothing is slow on hostile input.
 *
 * Each case goes through the real command code (`transcriptCommand`): `slice` of a tool input, a
 * failing result and an assistant text, then `diagnose --excerpts`, as text and as JSON. The default
 * output holds no text at all and has its own suite (test/diagnose-default.test.mjs).
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { REVIEW_CASES, FORMAT_CASES, LANGUAGE_CASES } from './diagnose-leak-cases.mjs';
import { redactString, redactText, redactBlocks, redactTree, printableName, flatten } from '../lib/diagnose-redact.mjs';
import { auditOutput, withheldIfUnsafe, WITHHELD } from '../lib/diagnose-audit.mjs';
import { transcriptCommand } from '../lib/diagnose-session.mjs';
import { isCredentialName } from '../lib/redact-names.mjs';
import { SECRETS, secretMatches } from '../lib/secrets.mjs';
import { findSecret } from '../lib/write-rules.mjs';

const LIB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'lib');
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-leaks-')));
fs.mkdirSync(path.join(root, '.git'));
after(() => fs.rmSync(root, { recursive: true, force: true }));

const j = (...p) => p.join('');
const VAL = j('Zebra9', 'Quokka7', 'Lemur');
const pw = j('pass', 'word');
let files = 0;

function transcript(records) {
  files += 1;
  const f = path.join(root, `t${files}.jsonl`);
  fs.writeFileSync(f, `${records.map((r) => JSON.stringify(r)).join('\n')}\n`);
  return f;
}
function run(args, redactor) {
  const out = [];
  const code = transcriptCommand(args, { root, out: (s) => out.push(s), errOut: (s) => out.push(s), ...(redactor ? { redactor } : {}) });
  return { code, out: out.join('\n') };
}
/** What all five printing commands show for one content (a string, or an array of text blocks). */
function printed(content, redactor) {
  const isText = typeof content === 'string';
  const f = transcript([
    { type: 'assistant', sessionId: 's1', message: { content: [{ type: 'tool_use', id: 't1', name: 'Bash', input: isText ? { command: content } : { a: 1 } }] } },
    { type: 'user', sessionId: 's1', message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content }] } },
    { type: 'assistant', sessionId: 's1', message: { content: isText ? [{ type: 'text', text: content }] : content } },
  ]);
  return [['slice', f, '1', '3'], ['diagnose', f, '--excerpts'], ['diagnose', f, '--excerpts', '--json']].map((a) => run(a, redactor));
}

const CASES = {
  ...Object.fromEntries(Object.entries(REVIEW_CASES).map(([k, [, content, canary]]) => [`review: ${k}`, [content, canary]])),
  ...Object.fromEntries(Object.entries(FORMAT_CASES).map(([k, v]) => [`format: ${k}`, v])),
  ...Object.fromEntries(Object.entries(LANGUAGE_CASES).map(([k, v]) => [`language: ${k}`, v])),
};

describe('N1: no listed shape reaches slice or diagnose --excerpts', () => {
  for (const [name, [content, canary]] of Object.entries(CASES)) {
    test(name, () => {
      for (const r of printed(content)) {
        assert.equal(r.code, 0, r.out);
        assert.ok(!r.out.includes(canary), r.out);
      }
    });
  }

  test('the redactor alone holds every case: none of them needs the audit', () => {
    const leaks = Object.entries(CASES).filter(([, [content, canary]]) => {
      const red = typeof content === 'string' ? redactString(content) : redactBlocks(content.map((b) => b.text));
      return flatten(red).includes(canary);
    }).map(([k]) => k);
    assert.deepEqual(leaks, []);
  });
});

describe('N1: how far a value goes', () => {
  const cases = [
    ['a quoted value ends at its closing quote', `{"${pw}": "${VAL}", "path": "a.txt"`, `{"${pw}": "[REDACTED]", "path": "a.txt"`],
    ['an escaped quote does not end it', `x="${pw}=1" ${pw}="a\\"${VAL}" ok`, `x="${pw}=[REDACTED]" ${pw}="[REDACTED]" ok`],
    ['a line break inside quotes does not end it', `${pw}="a\n${VAL}"\nnext`, `${pw}="[REDACTED]"\nnext`],
    ['a YAML block ends where the indentation does', `${pw}: |\n  a\n\n  ${VAL}\nport: 80`, `${pw}: [REDACTED]\nport: 80`],
    ['a YAML list under its key, items not indented', `${pw}s:\n- a\n- ${VAL}\nport: 80`, `${pw}s:\n[REDACTED]\nport: 80`],
    ['a block under a list item stops at the next key', `- ${pw}: |\n    ${VAL}\n  user: ann`, `- ${pw}: [REDACTED]\n  user: ann`],
    ['an unquoted value takes the rest of the line only', `${pw}=${VAL} rest\nnext`, `${pw}=[REDACTED]\nnext`],
    ['a quoted header ends at the quote around it', `curl -H "Authorization: Bearer ${VAL}" https://x.test`, 'curl -H "Authorization: [REDACTED]" https://x.test'],
    ['a value already redacted in part is taken whole', `${pw}=[REDACTED]:${VAL}`, `${pw}=[REDACTED]`],
  ];
  for (const [name, input, want] of cases) test(name, () => assert.equal(redactText(input), want));

  test('redacting twice changes nothing', () => {
    for (const [name, [content]] of Object.entries(CASES)) {
      if (typeof content !== 'string') continue;
      const once = redactText(content);
      assert.equal(redactText(once), once, name);
    }
  });

  test('a list of strings is read as a command line, in a parsed input too', () => {
    for (const list of [['tool', `--${pw}`, VAL], ['mysql', '-u', 'r', `-p${VAL}`], ['curl', '-u', `a:${VAL}`], ['X-Api-Key', VAL]]) {
      assert.ok(!JSON.stringify(redactTree({ argv: list })).includes(VAL), list.join(' ').replace(VAL, '<v>'));
    }
    assert.deepEqual(redactTree({ argv: ['npm', 'test', '--', '--watch=false'] }), { argv: ['npm', 'test', '--', '--watch=false'] });
  });
});

describe('N1: every name SKILL.md lists, in every place it lists', () => {
  const NAMES = [pw, 'passwd', 'passphrase', 'passcode', 'pwd', 'secret', 'token', 'api_key', 'private_key', 'access_key', 'account_key', 'encryption_key', 'signing_key', 'auth', 'credential', 'cookie', 'DB_PASS', 'STRIPE_KEY', `MY_${pw.toUpperCase()}_2`];
  const word = 'plainlowercase'; // no digit: only the name can give it away
  const PLACES = {
    'JSON after a prefix': (n) => `log {"${n}": "${word}"}`, YAML: (n) => `${n}: ${word}`, 'YAML block': (n) => `${n}: |\n  ${word}`, 'YAML list': (n) => `${n}:\n  - ${word}`,
    env: (n) => `export ${n}=${word}`, INI: (n) => `${n} = ${word}`, TOML: (n) => `${n} = "${word}"`, XML: (n) => `<${n}>${word}</${n}>`,
    call: (n) => `define("${n}", "${word}")`, 'dictionary entry': (n) => `cfg["${n}"] = '${word}'`, flag: (n) => `tool --${n} ${word}`, 'name and value pair': (n) => `x {"name":"${n}","value":"${word}"}`,
    'value before name': (n) => `x {"value":"${word}","name":"${n}"}`,
  };
  for (const [place, make] of Object.entries(PLACES)) {
    test(place, () => {
      for (const n of NAMES) assert.ok(!redactString(make(n)).includes(word), `${place}: ${n}: ${redactString(make(n))}`);
    });
  }
  test('the name rules are linear on 256 KiB', () => {
    const t = performance.now();
    for (const u of ['A_', '.A_', 'A', '-', '.sig0', 'max_', 'author', '.pass', 'a.']) isCredentialName(u.repeat(Math.ceil(262144 / u.length)));
    assert.ok(performance.now() - t < 1000);
  });

  test('a parsed tool input: the key names the value', () => {
    for (const n of NAMES) assert.ok(!JSON.stringify(redactTree({ [n]: { a: [word] } })).includes(word), n);
  });
});

describe('N1 twin: what a failing run prints stays readable', () => {
  const KEEP = [
    '# pass 3197\n# fail 0', 'Tests: 5 passed, 5 total', '{"key": "value", "name": "x"}', "SyntaxError: Unexpected token '}' in JSON at position 4",
    'src/auth.test.mjs:12:5 - error TS2322: Type string is not assignable', '    at login (/x/src/token.ts:10:4)',
    'the token is invalid', 'Error: password is required', 'compass=north', 'bypass_cache=true', '"sortKey": "name"', 'PRIMARY_KEY=id', 'monkey: 1',
    'const tokenizer = new Tokenizer()', 'tokenizer: bpe', 'const f = (token) => { run(token); }', 'if (token) { run(); }', 'signature mismatch for file x',
    'Permission denied (publickey).', 'git push origin auth-fix', 'PWD=/Users/ann/project make build', 'http://localhost:4873/@scope/pkg', 'docker run -p 80:80 x', 'cat tokens | wc -l',
  ];
  for (const s of KEEP) {
    test(s.replace(/\n/g, ' / '), () => {
      assert.equal(redactString(s), s);
      assert.equal(auditOutput(s), 0);
    });
  }
  test('PWD is a directory only when the value is a path', () => {
    assert.equal(redactString('{"PWD":"/Users/ann/x"}'), '{"PWD":"/Users/ann/x"}');
    assert.ok(!redactString(`{"PWD":"${VAL}"}`).includes(VAL));
  });
});

describe('N1, N4: the audit is a second rule of its own', () => {
  const identity = { string: (s) => String(s), blocks: (b) => b.join('\n'), tree: (v) => v, name: (s) => String(s) };

  test('it imports nothing', () => {
    const src = fs.readFileSync(path.join(LIB, 'diagnose-audit.mjs'), 'utf8');
    assert.ok(!/^\s*(?:import|export)\b[^\n]*\bfrom\b|\bimport\s*\(/m.test(src));
  });

  test('with redaction switched off it withholds at least 160 of the cases by itself', () => {
    const all = Object.values(CASES);
    const caught = all.filter(([content, canary]) => printed(content, identity).every((r) => !r.out.includes(canary)));
    assert.ok(caught.length >= 160, `${caught.length} of ${all.length}`);
  });

  test('shapes that used to hide a whole report now cost at most their own excerpt', () => {
    for (const s of [`Token=(${VAL})`, `token=[${VAL}]`, `token={${VAL}}`, `${j('AKIA', 'IOSFODNN7', 'EXAMPLE')}_x`]) {
      for (const r of printed(s)) {
        assert.equal(r.code, 0, r.out);
        assert.ok(!r.out.includes(VAL));
      }
    }
  });

  test('withheldIfUnsafe returns the text, or the fixed notice', () => {
    assert.equal(withheldIfUnsafe('3 tests failed'), '3 tests failed');
    assert.equal(withheldIfUnsafe(`${pw}=${VAL}`), WITHHELD);
    assert.equal(auditOutput(WITHHELD), 0);
  });
});

describe('F1d: names, ids and record types', () => {
  const NAME = /^[A-Za-z0-9_.:-]{1,64}$/;
  test('a generated-looking tool name or session id is withheld; ordinary names and a UUID print', () => {
    assert.equal(printableName(VAL, NAME), 'withheld');
    assert.equal(printableName(`mcp__x__${VAL}`, NAME), 'withheld');
    for (const ok of ['Bash', 'NotebookEdit', 'mcp__github__create_token', 'mcp__plugin_emberdoor-core_emberdoor__memory_search', '00893aaf-19fa-41d2-8238-13269b9b3ca0']) {
      assert.equal(printableName(ok, NAME), ok);
    }
  });

  test('a credential as record type, tool name or session id reaches no output', () => {
    const low = VAL.toLowerCase();
    const f = transcript([
      { type: low, sessionId: VAL, message: { content: [{ type: 'tool_use', id: 't1', name: VAL, input: {} }] } },
      { type: `token-${low}`, sessionId: VAL, message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: 'boom' }] } },
    ]);
    for (const args of [['stats', f], ['slice', f, '1', '2'], ['diagnose', f], ['diagnose', f, '--json']]) {
      const r = run(args);
      assert.equal(r.code, 0, r.out);
      assert.ok(!r.out.toLowerCase().includes(low), args[0]);
    }
    assert.match(run(['stats', f]).out, /records by type: other=2/);
  });
});

describe('N1, N3: linear on hostile input', () => {
  const pad = (u, n) => u.repeat(Math.ceil(n / u.length)).slice(0, n);
  const SHAPES = {
    'open quotes': `${pw}="`, 'open single quotes': `${pw}: 'a `, 'open brackets': `${pw}=[ `, 'nested open brackets': `${pw}={[(`, 'open heredocs': `${pw}=<<EOF\n`,
    'open elements': '<token>', 'block scalars': `${pw}: |\n`, 'empty keys': `${pw}:\n\n\n`, 'indented keys': `  ${pw}:\n   `, 'user flags': '"-u"', 'clients with quotes': "mysql '",
    'name fields': '"name":"token",', 'names and values': 'name: token\nvalue: x\n', 'schemes and at signs': 'x://a:b@', 'backslashes': '\\', 'escaped quotes': `${pw}=\\\\"`,
    'fallbacks': `${pw} || "`, 'prose': `${pw} is a `, 'gutters': '1\ttoken: |\n', 'escaped letters': '\\u0061', 'pem footers': j('-----END RSA PRIV', 'ATE KEY-----'), 'jwt runs': 'eyJaaaaaaaaaa-',
  };
  for (const [name, unit] of Object.entries(SHAPES)) {
    test(`${name}: 256 KiB costs no more than a linear multiple of 64 KiB`, () => {
      const cost = (n) => {
        const s = pad(unit, n);
        const t = performance.now();
        auditOutput(redactString(s));
        auditOutput(s);
        return performance.now() - t;
      };
      const small = cost(64 * 1024);
      const large = cost(256 * 1024);
      // Four times the text; the floor absorbs warm-up and a busy machine.
      assert.ok(large < Math.max(1500, small * 12), `${name}: ${small.toFixed(0)} ms then ${large.toFixed(0)} ms`);
    });
  }

  test('N3: the write gate reads 1 MiB of dash-joined token heads in under 2 s', () => {
    for (const unit of ['eyJaaaaaaaaaa-', `${j('ey', 'JhbGciOi')}aaaaaaaaaaaa-`]) {
      const t = performance.now();
      assert.equal(findSecret(pad(unit, 1024 * 1024)), null);
      assert.ok(performance.now() - t < 2000);
    }
  });

  test('N3: the hand scan finds exactly what the jwt pattern finds', () => {
    const jwt = SECRETS.find((s) => s.id === 'jwt');
    const parts = ['eyJ', 'abcdefghij', 'A1_', '-', '--', '.', '.', '.', ' ', 'x', 'abcdefghijklm'];
    let seed = 11;
    const next = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    let matched = 0;
    for (let i = 0; i < 30000; i += 1) {
      const s = Array.from({ length: 4 + next(9) }, () => parts[next(parts.length)]).join('');
      const text = i % 3 ? s : `${s}${j('ey', 'J')}abcdefghij.${s}abcdefghij.abcdefghijk${s}`;
      const want = [...text.matchAll(new RegExp(jwt.re.source, 'g'))].map((m) => m[0]);
      if (want.length) matched += 1;
      assert.deepEqual(secretMatches(jwt, text), want, JSON.stringify(text));
    }
    assert.ok(matched > 500, `only ${matched} texts held a token`);
  });
});
