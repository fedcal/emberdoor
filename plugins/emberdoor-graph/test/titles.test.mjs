/** Titles of facts, runbooks, decisions and requirements: out of a push unless asked for. An address with a query: asked again. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { graph, PLUGINS, project, stored } from './helpers.mjs';
import { more, person, server, settings, turnOn } from './outward-helpers.mjs';

const FACT = '.emberdoor/memory/facts/fact-0001.md';
const withRecords = () => project({
  'a.mjs': 'export const a = 1;\n',
  'guide.md': '# Install\n\nSee [the fact](.emberdoor/memory/facts/fact-0001.md)\n',
  [FACT]: '---\nid: fact-0001\ntitle: Client Mario Rossi pays late\n---\n\n# Rossi again\n\nSee a.mjs\n',
  '.emberdoor/runbooks/call.md': '# Call Mario Rossi\n\n1. a.mjs\n',
  'docs/adr/0003-first.md': '# 3. Ask Mario Rossi first\n\nStatus: accepted\n\n## Why Rossi\n\nSee a.mjs\n',
  'docs/reqs.md': '# Requirements\n\n## REQ-B-002 Mario Rossi pays\n\na.mjs\n',
  '.emberdoor/runbooks/bare.md': 'a.mjs\n',
});
const database = async (t) => {
  const s = await server((req, res) => { res.statusCode = 202; res.setHeader('content-type', 'application/json'); res.end('{"data":{"fields":[],"values":[]}}'); });
  t.after(s.close);
  return s;
};

test('a push leaves the titles of records out, says how many, and shows the same in cypher', async (t) => {
  const s = await database(t);
  const root = withRecords();
  turnOn(root, 'neo4j', { to: s.origin, project: 'shop' });
  assert.equal(graph(root, 'build').code, 0);
  assert.match(JSON.stringify(stored(root)), /Mario Rossi/, 'the graph on this machine keeps them');

  const r = await more(root, person().seam, 'push', 'neo4j');
  assert.equal(r.code, 0, r.text);
  const sent = s.seen.map((x) => x.body).join('\n');
  assert.doesNotMatch(sent, /Rossi/);
  assert.match(sent, /"name":"fact-0001"/);
  assert.match(sent, /"name":"REQ-B-002"/);
  assert.match(sent, /"name":"Install"/, 'the headings of other files go');
  assert.match(sent, /"evidence":"\.emberdoor\/memory\/facts\/fact-0001\.md:8"/, 'what a record names goes');
  assert.match(r.text, /sends: .* ids of 5 facts, runbooks, decisions and requirements/);
  assert.match(r.text, /left out: 4 title\(s\) of facts, runbooks, decisions and requirements, and the 6 heading\(s\) of their files/);
  assert.match(r.text, /--titles sends them/);
  assert.match(r.text, /a file name is sent also when it repeats a title/);
  assert.match(r.text, /emberdoor graph cypher --name shop$/m);
  const nodes = s.seen.flatMap((x) => JSON.parse(x.body).parameters.rows).filter((x) => x.id).length;
  assert.match(r.text, new RegExp(`sends: ${nodes} nodes `), 'the number shown is the number sent');

  const shown = await more(root, person().seam, 'cypher', '--name', 'shop');
  assert.doesNotMatch(shown.text, /Rossi/);
  assert.equal(shown.text.split('\n').filter((l) => l.includes('MERGE (n:Emberdoor')).length, nodes);
});

test('--titles sends them, and the question names them with their number', async (t) => {
  const s = await database(t);
  const root = withRecords();
  turnOn(root, 'neo4j', { to: s.origin, project: 'shop' });
  const no = await more(root, person(false).seam, 'push', 'neo4j', '--titles');
  assert.equal(no.code, 2);
  assert.match(no.text, /sends: .* 4 title\(s\) of facts, runbooks, decisions and requirements/);
  assert.match(no.text, /a title can hold the name of a person/);
  assert.match(no.text, /emberdoor graph cypher --name shop --titles$/m);
  assert.equal(s.seen.length, 0);
  assert.equal((await more(root, person().seam, 'push', 'neo4j', '--titles')).code, 0);
  assert.match(s.seen.map((x) => x.body).join('\n'), /Client Mario Rossi pays late/);
  assert.match((await more(root, person().seam, 'cypher', '--titles')).text, /Client Mario Rossi pays late/);
});

test('an address with a query is asked about at every use, and its yes covers nothing else', async (t) => {
  const s = await server((req, res) => { res.setHeader('content-type', 'text/plain'); res.end('x'); });
  t.after(s.close);
  const root = project({ 'a.mjs': '' });
  turnOn(root, 'fetch', { to: s.origin });
  const p = person();
  const add = (at, seam = p.seam) => more(root, seam, 'add', `${s.origin}${at}`);
  assert.equal((await add('/find?patient=one')).code, 0);
  assert.doesNotMatch(p.asked[0], /every later use/);
  assert.equal((await add('/plain')).code, 0);
  assert.equal(p.asked.length, 2, 'the yes to an address with a query is not on record');
  assert.match(p.asked[1], /every later use of fetch in this project.*query/);
  assert.equal((await add('/plain')).code, 0);
  assert.equal(p.asked.length, 2);
  assert.equal((await add('/find?patient=two')).code, 0);
  assert.equal(p.asked.length, 3, 'an earlier yes does not cover a query');
  const before = s.seen.length;
  assert.equal((await add('/find?patient=three', person(false).seam)).code, 2);
  assert.equal(s.seen.length, before);
});

test('clone refuses an address with a query, also after a yes', async () => {
  const root = project({ 'a.mjs': '' });
  settings(root, 'config.local', { outward: { clone: { on: true, to: 'https://git.example.org' } } });
  const p = person();
  const ran = [];
  p.seam.start = (program, args) => { ran.push(args); return ''; };
  assert.equal((await more(root, p.seam, 'clone', 'https://git.example.org/a/b.git', 'copy')).code, 0);
  const r = await more(root, p.seam, 'clone', 'https://git.example.org/a/b.git?who=mario', 'two');
  assert.equal(r.code, 2);
  assert.match(r.text, /query/);
  assert.equal(ran.length, 1);
});

test('both pages say that titles stay out, that a query asks again, and where the answers of the tools go', () => {
  const page = (loc) => fs.readFileSync(path.join(PLUGINS, '..', 'site', 'src', 'content', 'docs', loc, 'plugins', 'graph.md'), 'utf8').replace(/\s+/g, ' ');
  const en = page('en');
  assert.match(en, /The answers of these tools reach the provider of your model/);
  assert.match(en, /address with a query \(the part after `\?`\) is asked about every time/);
  assert.match(en, /`--titles`/);
  const it = page('it');
  assert.match(it, /Le risposte di questi strumenti arrivano al fornitore del tuo modello/);
  assert.match(it, /indirizzo con una query \(la parte dopo `\?`\) viene chiesto ogni volta/);
  assert.match(it, /`--titles`/);
});
