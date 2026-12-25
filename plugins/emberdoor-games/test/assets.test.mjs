// The asset check on small projects. Every case plants one fault in a clean project.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { credits } from '../lib/assets.mjs';
import { parseTags } from '../lib/reuse.mjs';
import { parseReuseToml } from '../lib/toml.mjs';
import { ASSETS, script, tempDir, write } from './helpers.mjs';

const ROWS = [
  { id: 'hero', file: 'art/hero.png', origin: 'licensed', holder: 'Example Pictures', licence: { title: 'CC-BY-4.0', url: 'https://example.com/hero', checkedOn: '2026-12-24' }, commercialUse: 'allowed', attribution: 'Hero by Example Pictures', channels: ['game'], inUse: true },
];
const side = (extra = '') => `SPDX-FileCopyrightText: 2026 Ada Example\nSPDX-License-Identifier: CC0-1.0\n${extra}`;

function project({ files = {}, rows = ROWS, assets = { refusedLicences: ['CC-BY-NC-4.0'] } } = {}) {
  return write(tempDir(), {
    'project.godot': '[application]\nconfig/icon="res://art/hero.png"\n',
    'main.tscn': '[ext_resource type="Texture2D" uid="uid://abc" path="res://art/hero.png" id="1"]\n',
    'art/hero.png': 'png',
    'sound/jump.ogg': 'ogg',
    'sound/jump.ogg.license': side(),
    '.emberdoor/config.json': { games: { assets } },
    ...(rows ? { '.emberdoor/registers/asset-rights.json': { register: 'asset-rights', rows } } : {}),
    ...files,
  });
}

const run = (root, ...args) => script(ASSETS, [root, '--on', '2026-12-24', ...args]);
const is = (r, code, reason) => {
  assert.equal(r.code, code, r.out + r.err);
  if (reason) assert.match(r.out, reason);
};
const json = (root) => JSON.parse(run(root, '--json').out);

describe('a clean project', () => {
  test('exit 0, with the register and a REUSE side file both read', () => {
    const r = run(project());
    is(r, 0, /2 asset\(s\); made with AI: yes 0, no 0, not stated 2/);
    assert.match(r.out, /Not looked at: whether a declaration is true/);
  });
  test('a CSV register is read', () => {
    const csv = 'id;file;origin;holder;licence.title;licence.url\nhero;art/hero.png;licensed;"Example; Pictures";CC-BY-4.0;https://example.com/hero\n';
    const r = json(project({ rows: null, files: { '.emberdoor/registers/asset-rights.csv': csv } }));
    assert.equal(r.code, 0);
    assert.equal(r.assets.find((a) => a.file === 'art/hero.png').author, 'Example; Pictures');
  });
});

describe('each fault gives its exit code and names the file', () => {
  test('a missing licence', () => {
    is(run(project({ files: { 'sound/step.wav': 'w' } })), 1, /sound\/step\.wav: nobody recorded where it came from/);
    is(run(project({ rows: [{ ...ROWS[0], licence: undefined }] })), 1, /art\/hero\.png: no licence in the register/);
    is(run(project({ files: { 'sound/jump.ogg.license': 'SPDX-FileCopyrightText: 2026 A\n' } })), 1, /jump\.ogg: no licence in the REUSE/);
    is(run(project({ rows: [{ ...ROWS[0], licence: { title: 'CC-BY-4.0' } }] })), 1, /no source in the register/);
  });
  test('an unknown file type cannot be measured', () => {
    const files = { 'art/thing.xyz': 'x' };
    is(run(project({ files })), 2, /UNMEASURED {2}art\/thing\.xyz: unknown file type/);
    is(run(project({ files, assets: { refusedLicences: [], otherTypes: ['.xyz'] } })), 0);
  });
  test('a refused licence', () => {
    const files = { 'sound/jump.ogg.license': 'SPDX-FileCopyrightText: x 2026\nSPDX-License-Identifier: CC-BY-NC-4.0\n' };
    is(run(project({ files })), 1, /jump\.ogg: licence CC-BY-NC-4\.0 is on the refused list/);
  });
  test('a list of refused licences nobody chose', () => {
    is(run(project({ assets: {} })), 2, /which licences do you refuse/);
  });
  test('a wrong letter case in a scene, and in the register', () => {
    const tscn = '[ext_resource path="res://Art/hero.png" id="1"]\n';
    is(run(project({ files: { 'main.tscn': tscn } })), 1, /main\.tscn:1: res:\/\/Art\/hero\.png is written res:\/\/art\/hero\.png on disk/);
    is(run(project({ rows: [{ ...ROWS[0], file: 'art/Hero.png' }] })), 1, /art\/Hero\.png: the register writes this path with other capital letters/);
  });
  test('a path that does not exist', () => {
    is(run(project({ files: { 'main.gd': 'var s = load("res://gone.tscn")\n# load("res://old.tscn")\n' } })), 1, /main\.gd:1: res:\/\/gone\.tscn does not exist/);
  });
  test('a path built while the game runs, until it is accepted with a reason', () => {
    const files = { 'main.gd': 'var s = load("res://art/" + n)\n' };
    is(run(project({ files })), 2, /completed while the game runs/);
    is(run(project({ files, assets: { refusedLicences: [], builtPaths: [{ path: 'res://art/', reason: 'one per enemy' }] } })), 0);
  });
  test('an expired permission, and two answers about one file', () => {
    is(run(project({ rows: [{ ...ROWS[0], expires: '2026-12-23' }] })), 1, /ended on 2026-12-23/);
    is(run(project({ files: { 'art/hero.png.license': side() } })), 1, /the register says CC-BY-4\.0 and the REUSE files say CC0-1\.0/);
  });
  test('an unreadable list gives 2 and no guess about the assets', () => {
    const r = run(project({ rows: null, files: { '.emberdoor/registers/asset-rights.json': '{' } }));
    is(r, 2, /asset-rights\.json: cannot be read/);
    assert.doesNotMatch(r.out, /nobody recorded/);
    is(run(project({ files: { 'REUSE.toml': 'version = = 1' } })), 2, /REUSE\.toml: cannot read near/);
  });
  test('a project with no asset is not clean', () => {
    const root = write(tempDir(), { 'project.godot': '', '.emberdoor/config.json': { games: { assets: { refusedLicences: [] } } } });
    is(run(root), 2, /no asset was found/);
  });
});

describe('a register title that is not a licence identifier', () => {
  const rows = [{ ...ROWS[0], licence: { ...ROWS[0].licence, title: 'Licence page' } }];
  test('is never read as a licence: with nothing else it is a defect and cannot be checked against the list', () => {
    const r = run(project({ rows }));
    is(r, 1, /"Licence page" is not an SPDX identifier/);
  });
  test('with a side file the identifier is taken there, refused or not, with no false conflict', () => {
    const clean = project({ rows, files: { 'art/hero.png.license': side() } });
    is(run(clean), 0);
    assert.equal(json(clean).assets.find((a) => a.file === 'art/hero.png').licence, 'CC0-1.0');
    const files = { 'art/hero.png.license': 'SPDX-License-Identifier: CC-BY-NC-4.0\n' };
    is(run(project({ rows, files })), 1, /CC-BY-NC-4\.0 is on the refused list/);
  });
});

describe('what is left out', () => {
  test('.godot, a folder with .gdignore, and an exclusion with its reason', () => {
    const files = { '.godot/x.png': 'x', 'raw/.gdignore': '', 'raw/big.psd': 'x', 'addons/gut/icon.png': 'x' };
    is(run(project({ files })), 1, /addons\/gut\/icon\.png/);
    const assets = { refusedLicences: [], exclude: [{ path: 'addons/**', reason: 'test tool, not exported' }] };
    is(run(project({ files, assets })), 0, /excluded addons\/\*\*: test tool, not exported/);
  });
});

describe('REUSE.toml', () => {
  const toml = (precedence) => `version = 1\n[[annotations]]\npath = ["sound/**", "x"] # both\nprecedence = "${precedence}"\nSPDX-FileCopyrightText = "2026 Toml Author"\nSPDX-License-Identifier = "MIT"\n`;
  const licenceOf = (precedence, files = {}) => json(project({ assets: { refusedLicences: [] }, files: { 'REUSE.toml': toml(precedence), ...files } }))
    .assets.find((a) => a.file === 'sound/jump.ogg');

  test('closest keeps the side file, override replaces it, aggregate adds to it', () => {
    assert.equal(licenceOf('closest').licence, 'CC0-1.0');
    assert.equal(licenceOf('override').licence, 'MIT');
    assert.equal(licenceOf('aggregate').licence, 'MIT AND CC0-1.0');
  });
  test('the parser refuses what it does not understand', () => {
    assert.throws(() => parseReuseToml('[[annotations]]\npath = { a = 1 }\n'));
  });
});

describe('made with AI, and the credits page', () => {
  test('yes from a generated row or a side line, and a contradiction is a defect', () => {
    const rows = [{ ...ROWS[0], origin: 'generated' }];
    const r = json(project({ rows, files: { 'sound/jump.ogg.license': side('AI-Made: no\n') } }));
    assert.deepEqual(r.assets.map((a) => a.ai), ['yes', 'no']);
    is(run(project({ rows, files: { 'art/hero.png.license': 'AI-Made: no\n' } })), 1, /AI-Made: no/);
  });
  test('written from the same list, only when clean, never over a file of yours', () => {
    const root = project();
    const target = path.join(root, 'CREDITS.md');
    is(run(root, '--credits', target), 0, /credits written/);
    assert.match(fs.readFileSync(target, 'utf8'), /\| art\/hero\.png \| Example Pictures \| CC-BY-4\.0 \| https:\/\/example\.com\/hero \| Hero by Example Pictures \| not stated \|/);
    is(run(root, '--credits', target), 0);
    fs.writeFileSync(target, 'mine\n');
    is(run(root, '--credits', target), 2, /left as it is/);
    assert.equal(fs.readFileSync(target, 'utf8'), 'mine\n');
    const dirty = project({ files: { 'a.png': 'x' } });
    is(run(dirty, '--credits', path.join(dirty, 'C.md')), 1, /credits were not written/);
    assert.ok(!fs.existsSync(path.join(dirty, 'C.md')));
  });
});

test('a defect and something not measured in one run: 2, and the defect is still printed', () => {
  const r = run(project({ files: { 'sound/step.wav': 'w', 'art/thing.xyz': 'x' } }));
  is(r, 2, /DEFECT {6}sound\/step\.wav/);
  assert.match(r.out, /UNMEASURED {2}art\/thing\.xyz/);
});

test('a value of a comment ends where the comment ends, in each way a comment is closed', () => {
  for (const end of [' -->', ' --!>', ' */', ' -->\r', ' --><svg xmlns="http://www.w3.org/2000/svg"/>']) {
    const tags = parseTags(`<!-- SPDX-License-Identifier: CC0-1.0${end}\n`);
    assert.deepEqual(tags.licences, ['CC0-1.0'], end);
  }
});

test('a backslash, a bar or a line break in a value stays inside its cell of the credits', () => {
  const page = credits([{ file: 'a.png', author: 'A \\| B\\', licence: 'CC0-1.0', source: 'one\r\ntwo', attribution: '', ai: 'no' }]);
  const row = page.split('\n').find((l) => l.startsWith('| a.png'));
  assert.equal(row.replace(/\\./g, '').split('|').length - 1, 7, row);
  assert.ok(row.includes('| one two |') && !row.includes('\r'), JSON.stringify(row));
});

test('two comments on one line give both licences and both authors', () => {
  for (const [open, close] of [['<!--', '-->'], ['<!--', '--!>'], ['/*', '*/']]) {
    const say = (words) => `${open} ${words} ${close}`;
    const tags = parseTags(`${say('SPDX-License-Identifier: CC0-1.0')}${say('SPDX-License-Identifier: CC-BY-NC-4.0')}\n${say('SPDX-FileCopyrightText: 2026 A')}${say('SPDX-FileCopyrightText: 2026 B')}\n`);
    assert.deepEqual(tags.licences, ['CC0-1.0', 'CC-BY-NC-4.0']);
    assert.deepEqual(tags.authors, ['2026 A', '2026 B']);
  }
});
