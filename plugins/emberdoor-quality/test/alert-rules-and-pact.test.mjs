/** The checks of observability-engineer and contract-tester, run as a person runs them. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'quality-checks-')));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
function put(rel, body) {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body));
}
function run(name, ...args) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${name}`, import.meta.url)), ...args], { cwd: dir, encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
}
const alerts = (body) => { put('rules.yml', body); return run('check-alert-rules.mjs', 'rules.yml'); };
const RULE = `groups:
  - name: checkout
    rules:
      - record: job:errors:rate5m
        expr: sum(rate(errors[5m]))
      # the page that wakes somebody
      - alert: CheckoutErrors
        expr: |
          job:errors:rate5m
            > 0.05
        for: 5m
        labels:
          severity: page
          owner: "payments-rota"   # who answers
        annotations:
          summary: 'Errors: {{ $value }}'
          runbook_url: runbooks/checkout.md#errors
      - alert: Slow
        expr: latency > 1
        annotations: # where to look
          owner: Ada Example
          runbook: https://example.org/slow
`;
const NO_OWNER = RULE.replace(/ {10}owner: "pay.*\n/, '');
const ONE_LINE = RULE.replace(/labels:\n.*\n.*\n/, 'labels: {severity: page, owner: x}\n');
put('runbooks/checkout.md', '# Checkout');

test('alerts with an owner and a runbook, in either of the two places: 0', () => {
  const r = alerts(RULE);
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /2 alert\(s\) read/);
});

test('no owner, no runbook, or a runbook that is not there: 1, with the line and the name', () => {
  assert.match(alerts(NO_OWNER).text, /rules\.yml:7 CheckoutErrors has no owner/);
  assert.equal(alerts(NO_OWNER).code, 1);
  assert.match(alerts(RULE.replace('"payments-rota"', '""')).text, /CheckoutErrors has no owner/);
  assert.match(alerts(RULE.replace(/ {10}runbook: .*\n/, '')).text, /rules\.yml:18 Slow has no runbook/);
  const gone = alerts(RULE.replace('checkout.md', 'gone.md'));
  assert.deepEqual([gone.code, /points at a runbook that is not there/.test(gone.text)], [1, true]);
  assert.equal(alerts(RULE.replace('runbooks/checkout.md', '../../etc/hosts')).code, 1);
  assert.equal(alerts(RULE.replace('owner: "pay', '# owner: "pay')).code, 1, 'a comment is no owner');
});

test('no alert, or one written in a way the reader does not follow: 2, and a finding beside it stays 1', () => {
  assert.equal(alerts('groups: []\n').code, 2);
  assert.equal(alerts(ONE_LINE).code, 2);
  assert.equal(alerts(RULE.replace('      - alert: Slow\n        expr: latency > 1', '      - expr: latency > 1\n        alert: Slow')).code, 2);
  const both = alerts(ONE_LINE.replace(/ {10}runbook: .*\n/, ''));
  assert.deepEqual([both.code, /could not measure/.test(both.text)], [1, true]);
  assert.equal(run('check-alert-rules.mjs', 'gone.yml').code, 2);
  assert.equal(run('check-alert-rules.mjs').code, 2);
});

const HELM = `spec:
  groups:
    - name: jobs
      rules:
{{- if not .Values.disabled.JobFailed }}
      - alert: JobFailed
        annotations:
{{- if .Values.extra }}
{{ toYaml .Values.extra | indent 10 }}
{{- end }}
          runbook_url: {{ .Values.runbooks }}/jobfailed
        expr: x > 0
        labels:
          owner: payments
{{- end }}
`;
test('a template of a chart is not measured, and no alert of it is said to have no runbook', () => {
  for (const body of [HELM, HELM.replace(/\{\{- if \.V[^]*?end \}\}\n/, ''), HELM.replace(/^\{\{.*\n/gm, '')]) {
    const r = alerts(body);
    assert.deepEqual([r.code, /has no|points at/.test(r.text), /could not measure/.test(r.text)], [2, false, true], r.text);
  }
  const plain = alerts(RULE.replace("summary: 'Errors: {{ $value }}'", 'description: |\n            {{ $value }} errors\n            {{ if gt $value 1.0 }}many{{ end }}').replace('https://example.org/slow', 'https://example.org/{{ $labels.job }}'));
  assert.equal(plain.code, 0, `the templates of Prometheus itself stand inside a value: ${plain.text}`);
});

const STATE = 'a customer with id 42 exists';
const pact = (interaction, more = []) => { put('web-api.json', { interactions: [{ description: 'read a customer', providerState: STATE, response: { status: 200, body: { id: 42, invoices: [{ amount: 1 }] } }, ...interaction }, ...more] }); return run('check-pact.mjs', 'web-api.json', '--consumer', 'src'); };
put('src/api.ts', 'export const total = (c) => c.id && c.invoices.map((i) => i.amount);\n');
put('src/api.test.ts', 'expect(body.riskScore).toBe(1);\n');

test('a contract that asserts what the consumer reads: 0, in the older and in the newer form', () => {
  assert.equal(pact({}).code, 0);
  assert.equal(pact({ providerState: undefined, providerStates: [{ name: STATE }], response: { body: { contentType: 'application/json', content: { id: 1 } } } }).code, 0);
});

test('a field the consumer never names, no state or a long one: 1; a test of the consumer does not count', () => {
  const r = pact({ response: { body: { id: 42, invoices: [{ amount: 1, riskScore: 3 }] } } });
  assert.deepEqual([r.code, /read a customer: asserts what the consumer never names: riskScore/.test(r.text)], [1, true], r.text);
  assert.equal(pact({ response: { body: { content: { riskScore: 1 } } } }).code, 1);
  assert.equal(pact({ providerState: undefined }).code, 1);
  assert.equal(pact({ providerState: 'x'.repeat(80) }).code, 1);
});

test('no interaction, no source, or a message this check does not compare: 2', () => {
  assert.equal(pact({}, [{ description: 'an event', contents: {} }]).code, 2);
  put('web-api.json', { interactions: [] });
  assert.equal(run('check-pact.mjs', 'web-api.json', '--consumer', 'src').code, 2);
  put('web-api.json', { interactions: [{ response: {} }] });
  fs.mkdirSync(path.join(dir, 'empty'), { recursive: true });
  assert.equal(run('check-pact.mjs', 'web-api.json', '--consumer', 'empty').code, 2);
  assert.equal(run('check-pact.mjs', 'web-api.json').code, 2);
});
