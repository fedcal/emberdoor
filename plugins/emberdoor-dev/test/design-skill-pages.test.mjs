/** The design skills: who answers which request, and whether the commands and examples on the pages work. */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PLUGINS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKILLS = path.join(PLUGINS, 'emberdoor-dev', 'skills');
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const page = (rel) => read(path.join(SKILLS, rel));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-design-pages-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const descriptions = fs.readdirSync(PLUGINS).flatMap((plugin) => {
  const root = path.join(PLUGINS, plugin, 'skills');
  return fs.existsSync(root) ? fs.readdirSync(root).filter((s) => fs.existsSync(path.join(root, s, 'SKILL.md')))
    .map((s) => ({ skill: `${plugin}:${s}`, text: /^description: (.*)$/m.exec(read(path.join(root, s, 'SKILL.md')))?.[1].toLowerCase() ?? '' })) : [];
});

describe('one request, one skill', () => {
  for (const [phrase, owner] of [
    ['something modern', 'design-direction'],
    ['looks generic', 'design-direction'],
    ['made by ai', 'design-direction'],
    ['new site', 'design-direction'],
    ['redesign is about to start', 'design-direction'],
    ['fonts must be chosen', 'design-typography'],
    ['line length', 'design-typography'],
    ['headings do not stand out', 'design-typography'],
    ['frosted glass', 'apply-visual-style'],
    ['alert or status colours', 'design-palette'],
    ['wrong on their phone', 'check-rendered-page'],
    ['a page is called done', 'check-rendered-page'],
    ['landing page is published', 'emberdoor-growth:check-claim-sources'],
    ['invents numbers or reviews', 'emberdoor-growth:check-claim-sources'],
  ]) test(`"${phrase}" is claimed by ${owner} alone`, () => {
    assert.deepEqual(descriptions.filter((d) => d.text.includes(phrase)).map((d) => d.skill), [owner.includes(':') ? owner : `emberdoor-dev:${owner}`]);
  });
  test('no design skill but the direction one answers a wish for a modern look', () => {
    for (const s of ['apply-visual-style', 'design-palette', 'design-tokens', 'design-typography']) assert.doesNotMatch(descriptions.find((d) => d.skill === `emberdoor-dev:${s}`).text, /modern/);
  });
  test('the neighbours name the new owners', () => {
    for (const rel of ['apply-visual-style/SKILL.md', 'design-tokens/SKILL.md', '../agents/ux-architect.md']) for (const s of ['`design-direction`', '`design-typography`']) assert.ok(page(rel).includes(s), `${rel} ${s}`);
  });
});

/** The day the shipped look rules were written: a run on the real date would turn red when they expire. */
const RULES_DAY = JSON.parse(page('design-direction/data/look-rules.json')).rules[0].date;

describe('one path from the request to the checked page', () => {
  const body = (id) => { const [plugin, skill] = id.split(':'); return read(path.join(PLUGINS, plugin, 'skills', skill, 'SKILL.md')); };
  const PATH = ['emberdoor-dev:design-direction', 'emberdoor-dev:design-typography', 'emberdoor-dev:check-rendered-page', 'emberdoor-growth:check-claim-sources', 'emberdoor-dev:design-direction'];
  for (const [i, id] of PATH.slice(0, -1).entries()) test(`${id} names what comes next, and says when not to use it`, () => {
    const line = /^\*\*In the making of a site\.\*\* .*(?:\n.+)*/m.exec(body(id))?.[0] ?? '';
    const named = [.../Next: ([^]*)/.exec(line)?.[1].matchAll(/`([a-z-]+)`/g) ?? []].map((m) => m[1]);
    const [plugin, skill] = PATH[i + 1].split(':');
    assert.equal(named.find((n) => !n.startsWith('emberdoor-') && n !== 'design-palette'), skill, line);
    if (!id.startsWith(plugin)) assert.ok(named.includes(plugin), `${id} must say that ${skill} is in ${plugin}`);
    assert.match(body(id), /^## When NOT to use this$/m);
  });
  test('a number that is a limit is written in one skill only', () => {
    const files = ['emberdoor-dev', 'emberdoor-growth'].flatMap((p) => fs.readdirSync(path.join(PLUGINS, p, 'skills'), { recursive: true }).filter((f) => f.endsWith('.md')).map((f) => path.join(PLUGINS, p, 'skills', f)));
    const lineLength = files.filter((f) => /\d{2,3}(?:\s?[-–]\s?\d{2,3})?\s+characters/.test(read(f)) && /line lengths?|reading text/i.test(read(f))).map((f) => path.relative(PLUGINS, f).split(path.sep)[2]);
    assert.deepEqual([...new Set(lineLength)], ['design-typography']);
  });
});

/** Runs a printed command the way it is written, without a shell: `node "<script>" args`. */
function runPrinted(skill, line, cwd) {
  const words = [...line.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => (m[1] ?? m[2] ?? m[3]).replace('${CLAUDE_SKILL_DIR}', path.join(SKILLS, skill)));
  assert.equal(words[0], 'node');
  if (words[1].endsWith('check-look.mjs')) words.push('--today', RULES_DAY);
  return spawnSync(process.execPath, words.slice(1), { cwd, encoding: 'utf8' });
}
const commands = (text) => [...text.matchAll(/```bash\n([\s\S]*?)```/g)].flatMap((m) => m[1].split('\n')).filter((l) => l.startsWith('node '));
const blocks = (text, kind) => [...text.matchAll(new RegExp(`\`\`\`${kind}\\n([\\s\\S]*?)\`\`\``, 'g'))].map((m) => m[1]);

describe('design-direction, as printed', () => {
  const [form, example] = blocks(page('design-direction/references/record.md'), 'markdown');
  const at = (record) => {
    const root = fs.mkdtempSync(path.join(tmp, 'd-'));
    fs.mkdirSync(path.join(root, 'docs'));
    fs.writeFileSync(path.join(root, 'docs', 'direction.md'), record);
    for (const f of ['before.html', 'index.html']) fs.writeFileSync(path.join(root, f), '<h1>Bread</h1>');
    return root;
  };
  test('every command runs on the example record and exits 0', () => {
    const lines = [...commands(page('design-direction/SKILL.md')), ...commands(page('design-direction/references/look-rules.md'))];
    assert.equal(lines.length, 5);
    for (const line of lines) { const r = runPrinted('design-direction', line, at(example)); assert.equal(r.status, 0, `${line}\n${r.stdout}${r.stderr}`); }
  });
  test('the empty form asks all five questions and is not approved', () => {
    const r = runPrinted('design-direction', commands(page('design-direction/SKILL.md')).at(-2), at(form));
    assert.equal(r.status, 1);
    assert.equal((r.stderr.match(/^EMPTY/gm) ?? []).length, 5, r.stderr);
    assert.match(r.stderr, /NOT APPROVED/);
  });
  test('the page lists every line the check can print, and every rule that ships', () => {
    const source = page('design-direction/scripts/check-direction.mjs');
    const tags = new Set([...source.matchAll(/[`'"]([A-Z][A-Z ]{3,20}[A-Z]) {2}/g)].map((m) => m[1]));
    tags.delete('NOT MEASURED');
    assert.ok(tags.size >= 5);
    for (const t of tags) assert.ok(page('design-direction/SKILL.md').includes(`\`${t}\``), t);
    const rules = JSON.parse(page('design-direction/data/look-rules.json')).rules;
    const text = page('design-direction/references/look-rules.md');
    for (const r of rules) { assert.ok(text.includes(`\`${r.id}\``), r.id); assert.ok(text.includes(r.expiry)); for (const s of r.source) assert.ok(text.includes(s.url), s.url); }
  });
});

describe('design-mobile-first, as printed', () => {
  test('the record and every command of the page run, and the page explains every line', () => {
    const text = page('design-mobile-first/SKILL.md');
    const root = fs.mkdtempSync(path.join(tmp, 'm-'));
    const put = (f, body) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), body); };
    put('docs/content-order.md', blocks(text, 'markdown')[0]);
    put('src/a.css', blocks(page('design-mobile-first/references/containers.md'), 'css').join('\n'));
    put('dist/index.html', '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>t</title><p>Words</p>');
    const [order, source, built] = commands(text).map((line) => runPrinted('design-mobile-first', line, root));
    assert.equal(order.status, 0, order.stderr);
    assert.equal(source.status, 2, 'no page was given, so a part is not measured');
    assert.match(source.stdout, /source: 1 file/);
    assert.ok([0, 2].includes(built.status), built.stdout + built.stderr);
    for (const rule of ['base-undone', 'full-height', 'safe-area', 'keyboard', 'autofill', 'target-size', 'sideways-scroll', 'CANNOT TELL']) assert.ok(text.includes(`\`${rule}\``), rule);
  });
});

describe('design-palette, where a palette can start, as printed', () => {
  test('every command runs on the examples of the page', () => {
    const text = page('design-palette/references/starting-points.md');
    const [seeds, settings, states] = blocks(text, 'json');
    const root = fs.mkdtempSync(path.join(tmp, 's-'));
    const put = (f, body) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), body); };
    put('logo.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path fill="#0b5fff" d="M0 0h1z"/></svg>');
    put('brief.md', 'We run a night pharmacy. It must feel calm and awake. No red: it looks like an emergency room.');
    put('seeds.json', seeds);
    put('states.json', states);
    put('.emberdoor/config.json', settings);
    put('backend/Main.java', 'class Main {}\n');
    put('src/styles/palette.css', ':root{--color-surface-default:#fff}[data-theme=dark]{--color-surface-default:#111}.is-paid::before{content:"ok";color:var(--color-text-success)}');
    const lines = [...commands(text), ...commands(page('design-palette/SKILL.md')).filter((l) => l.includes('check-state-map'))];
    assert.equal(lines.length, 8);
    for (const line of lines) {
      const r = runPrinted('design-palette', line, root);
      const reads = line.includes('extract-colours');
      assert.equal(r.status, reads ? 2 : 0, `${line}\n${r.stdout}${r.stderr}`);
      if (!reads) continue;
      assert.deepEqual(r.stderr.trim().split('\n').map((l) => l.replace(/:.*/s, '')), ['NOT READ  word that is also a colour name'], 'only the sentences of seeds.json');
      assert.doesNotMatch(r.stderr.replace(/seeds\.json:\d+/g, ''), /\.(json|css|svg|java)\b/);
      const without = runPrinted('design-palette', `${line} --exclude seeds.json`, root);
      assert.equal(without.status, 0, without.stdout + without.stderr);
    }
  });
  test('the page explains every line that asks for an answer', () => {
    const text = page('design-palette/references/starting-points.md');
    for (const tag of ['NOT DECIDED', 'NOT RECOLOURED', 'WARNING', 'CHANGED', 'SAME INTENT?', 'NOT READ', 'TWO TOKENS', 'TWO STATES', 'NOT THE MAP', 'COLOUR ALONE', 'CANNOT TELL']) assert.ok(text.includes(tag), tag);
  });
});

describe('design-typography, as printed', () => {
  test('its command and the manifests of its pages run', () => {
    const root = fs.mkdtempSync(path.join(tmp, 't-'));
    fs.mkdirSync(path.join(root, 'src', 'styles'), { recursive: true });
    fs.writeFileSync(path.join(root, 'src', 'styles', 's.css'), blocks(page('design-typography/SKILL.md'), 'css')[0]);
    const [line] = commands(page('design-typography/SKILL.md'));
    assert.equal(runPrinted('design-typography', line, root).status, 0);
    fs.writeFileSync(path.join(root, 'src', 'styles', 'type.manifest.json'), blocks(page('design-typography/SKILL.md'), 'json')[0]);
    fs.appendFileSync(path.join(root, 'src', 'styles', 's.css'), '@font-face{font-family:"Example Serif";src:url(e.woff2)}h1{font-family:"Example Serif",serif}');
    assert.equal(runPrinted('design-typography', line, root).status, 0, 'the licence row on the page covers its font');
    const values = blocks(page('design-typography/references/measures.md'), 'json').find((b) => b.includes('"values"'));
    fs.writeFileSync(path.join(root, 'app.json'), values);
    const r = runPrinted('design-typography', 'node "${CLAUDE_SKILL_DIR}/scripts/check-type.mjs" --manifest app.json', root);
    assert.equal(r.status, 0, r.stderr);
    for (const b of [...blocks(page('design-typography/SKILL.md'), 'json'), ...blocks(page('design-typography/references/measures.md'), 'json')]) assert.doesNotThrow(() => JSON.parse(b));
  });
  test('the limits on the page are those of the script', async () => {
    const { LIMITS } = await import('../skills/design-typography/scripts/check-type.mjs');
    const table = /\| Rule \| House limit[\s\S]*?\n\n/.exec(page('design-typography/SKILL.md'))[0];
    for (const [name, row] of [['families', 'Text families'], ['step', 'Step between'], ['range', 'Largest size'], ['lineLength', 'Line of reading'], ['lineHeight', 'Line height']]) {
      assert.match(table, new RegExp(`\\| ${row}[^|]*\\| ${String(LIMITS[name]).replace('.', '\\.')}\\b`), name);
    }
  });
  test('the page explains every line the check can print', () => {
    const tags = new Set([...page('design-typography/scripts/check-type.mjs').matchAll(/[`']([A-Z][A-Z ]{2,20}[A-Z]) {2}/g)].map((m) => m[1]));
    tags.delete('LIMIT');
    assert.ok(tags.size >= 8, [...tags].join());
    for (const t of tags) assert.ok(page('design-typography/SKILL.md').includes(`\`${t}\``), t);
  });
});
