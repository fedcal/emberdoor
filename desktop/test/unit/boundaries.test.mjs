import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FORM } from '../../src/core/delivery-fields.mjs';
import { LANGUAGES } from '../../src/core/preferences.mjs';
import { holdersOf, mayReach } from '../../src/core/switches.mjs';
import { EVERY_PART, SWITCHED } from '../../src/parts/index.mjs';
import { DECIDERS, WRITERS } from '../allowed/index.mjs';

/** Functions that only hold a list of smaller ones, each short. */
const FACTORIES = new Set(['createSession', 'createCommands', 'reader', 'start', 'screens']);
const APP = fileURLToPath(new URL('../../', import.meta.url));
const ROOT = path.dirname(path.resolve(APP));

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules') return [];
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? sources(file) : /\.(mjs|cjs|js|jsx)$/.test(entry.name) ? [file] : [];
  });
}
const PARTS_OF_APP = () => sources(path.join(APP, 'src', 'parts')).filter((f) => path.basename(path.dirname(f)) !== 'parts');
const imports = (file) => [...readFileSync(file, 'utf8').matchAll(/(?:from\s+|import\s*\(\s*|require\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);
const reaches = (file, target) => imports(file).some((i) => i.startsWith('.') && path.resolve(path.dirname(file), i).startsWith(target));

test('no plugin imports from the app, and the app imports from no plugin', () => {
  const plugins = path.join(ROOT, 'plugins');
  assert.ok(existsSync(plugins));
  assert.deepEqual(sources(plugins).filter((f) => reaches(f, path.resolve(APP) + path.sep)), []);
  assert.deepEqual(sources(path.join(APP, 'src')).filter((f) => reaches(f, plugins)), []);
});

/** The product's colours have one source, outside the app, and one file that reads it. */
const KIT = { reader: path.join('ui', 'palette.mjs'), source: path.join(ROOT, 'brand', 'source', 'palette.mjs') };
/** The figures of the agents have one source too, outside the app, and one file that reads them. */
const FIGURES = { reader: path.join('ui', 'figures.jsx'), source: path.join(ROOT, 'brand', 'source', 'figures', 'index.mjs') };
/** Which folders and packages each layer may use. React Native can replace the screens' platform only while this holds. */
const LAYERS = {
  core: { folders: ['core'], packages: [] },
  services: { folders: ['services', 'core'], packages: [] },
  locales: { folders: ['locales', 'core', 'parts'], packages: [] },
  ui: { folders: ['ui', 'core', 'locales'], packages: ['react', 'react-native'] },
  web: { folders: ['web', 'ui', 'core', 'parts'], packages: ['react', 'react-dom/client'] },
  computer: { folders: ['computer', 'core'], packages: ['node:'] },
  main: { folders: ['main', 'computer', 'services', 'core', 'locales', 'parts'], packages: ['node:', 'electron'] },
  preload: { folders: [], packages: ['electron'] },
};
/** A part has files of three layers in one folder: what each may use goes by its name. */
const PART_FILES = [
  [/computer\.mjs$/, { folders: ['parts', 'computer', 'services', 'core'], packages: ['node:'] }],
  [/\.jsx$/, { folders: ['parts', 'ui', 'core', 'locales'], packages: ['react', 'react-native'] }],
  [/\.mjs$/, { folders: ['parts', 'core'], packages: [] }],
];
/** Names and spellings that exist in a browser, in Electron or in Node.js, and not in React Native. */
const FOREIGN = /\b(?:window\.|globalThis\b|localStorage\b|navigator\.|process\.|require\(|Buffer\b|className\b|dataSet\b|innerHTML|onClick\b)|var\(--|\d(?:rem|px|vh|vw)\b|<(?:[a-z][a-z0-9]*)[\s>]/;
/**
 * The page's own document, by itself or under another name. As the name of a field it is an analysis (interface 1.3,
 * approval.v1), and only where it can be nothing else: `x.document` and `{ document: x }`. So `{ document }` is refused as well.
 */
const BARE = /(?<!['"/-]|(?<!\.\.)\.)\bdocument\b(?!['"])(?!(?<=[{,]\s*document):(?!:))/;
/** The same, reached through a name of the window. `parent` is not one of them here: a worker has one. */
const THROUGH_WINDOW = /(?<![\w.'"/-])(?:self|window|top|frames)\s*(?:(?:\?\.|\.)\s*document\b|(?:\?\.)?\s*\[)|\}\s*=\s*(?:self|window|top|frames)\b/;
const PAGE_DOCUMENT = new RegExp(`${BARE.source}|${THROUGH_WINDOW.source}`);
/** An expression between slashes, where one can begin. It is looked at first: a quote in it opens no text. */
const EXPRESSION = /(?<=(?:^|[(,=:[!&|?{};]|\breturn)\s*)\/(?![/*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/;
/** A text of the app may have the word in it. What has an equals sign, a backtick or a brace of its own is code between two texts. */
const TEXT = /'(?:\\.|\{\w+\}|[^'\\\n=;{}`])*'|"(?:\\.|\{\w+\}|[^"\\\n=;{}`])*"/;
const withoutTexts = (text) => text.replace(new RegExp(`${EXPRESSION.source}|${TEXT.source}`, 'g'), (found) => (/^.document.$/.test(found) ? found : "''"));
const withoutComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('each layer uses only what it may: the screens know no DOM, no Electron and no Node.js', () => {
  const src = path.join(APP, 'src');
  assert.deepEqual(readdirSync(src).sort(), [...Object.keys(LAYERS), 'data', 'parts'].sort());
  const check = (file, { folders, packages }) => {
    for (const name of imports(file)) {
      if ([KIT, FIGURES].some(({ reader, source }) => path.relative(src, file) === reader && path.resolve(path.dirname(file), name) === source)) continue;
      const fine = name.startsWith('.') ? folders.includes(path.relative(src, path.resolve(path.dirname(file), name)).split(path.sep)[0]) : packages.some((p) => (p.endsWith(':') ? name.startsWith(p) : name === p));
      assert.ok(fine, `${path.relative(src, file)} may not import ${name}`);
    }
  };
  for (const [layer, allowed] of Object.entries(LAYERS)) {
    const files = sources(path.join(src, layer));
    assert.ok(files.length > 0, layer);
    for (const file of files) check(file, allowed);
  }
  for (const file of PARTS_OF_APP()) check(file, PART_FILES.find(([name]) => name.test(file))[1]);
});

test('a part is reached through the list only, and every folder of a part is on it', () => {
  const folders = readdirSync(path.join(APP, 'src', 'parts'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  assert.deepEqual(folders.sort(), EVERY_PART.map(({ id }) => id).sort());
  const LISTS = ['index.mjs', 'task-parts.mjs', 'engine-parts.mjs'];
  for (const file of sources(path.join(APP, 'src'))) for (const name of imports(file).filter((i) => i.startsWith('.'))) {
    const [layer, part] = path.relative(path.join(APP, 'src'), path.resolve(path.dirname(file), name)).split(path.sep);
    if (layer !== 'parts' || part === 'index.mjs' || LISTS.some((list) => file.endsWith(path.join('parts', list)))) continue;
    assert.ok(file.includes(`${path.sep}parts${path.sep}${part}${path.sep}`), `${file} reaches into the part ${part}`);
  }
});

test('one place answers the window, one tells it, and one writes the data of the app', () => {
  const named = (pattern, folder = 'src') => sources(path.join(APP, folder)).filter((f) => pattern.test(withoutComments(readFileSync(f, 'utf8')))).map((f) => path.relative(path.join(APP, 'src'), f).split(path.sep).join('/')).sort();
  assert.deepEqual(named(/ipcMain\.(?:handle|on)|\bipc\.(?:handle|on)\(/), ['main/wiring.mjs']);
  assert.deepEqual(named(/webContents\.send\(/), ['main/main.mjs']);
  assert.deepEqual(named(/\bwriteFile\b|\bwriteJson\b/), [...WRITERS]);
});

/** The path of a screen in quotes, as `'ui/document.jsx'`, is the name of a file and not the object of a browser. */
const withoutPaths = (text) => text.replace(/'ui\/[\w/-]+\.m?jsx?'/g, "''");
test('the logic and the screens name nothing that only a browser, Electron or Node.js has', () => {
  for (const wrong of ['window.emberdoor', 'process.env', '<div>', "color: 'var(--x)'", "'2rem'", 'className="x"']) assert.match(wrong, FOREIGN);
  const ALIASES = ['document.title', 'document?.body', "document['title']", '(document.title)', 'const d = document', 'const d = document;', 'const { body } = document', '[...document.forms]', "f(...document.querySelectorAll('a'))", 'typeof document', 'paint(document)', 'paint(a, document)',
    'document\n.body', 'document ?. body', '{ page: document }', 'const page = { document };', 'a ? b : document', 'a ? document : b', '(d = document) => d', 'return document', '[document]', "say('a') || document || say('b')"];
  const THROUGH_THE_WINDOW = ['self.document', 'self?.document.title', 'window?.document', 'top.document', 'frames . document', "self['document']", 'self?.["document"]', 'const { document: d } = self', 'const { document: d } = window;', 'const { document: d } = top'];
  const AFTER_A_QUOTE = ["a.replace(/'/g, '') + document.title + 'x'", "a.split(/[/']/) || document.title || 'x'", "[/\"/, document.title, '\"']", "`it's ${a}` + document.title + 'x'"];
  for (const wrong of [...ALIASES, ...THROUGH_THE_WINDOW, ...AFTER_A_QUOTE]) assert.match(withoutTexts(wrong), PAGE_DOCUMENT, wrong);
  for (const fine of ['analysis.document !== last?.document', 'const { version, document: approved } = subject', '{ document: sha }', '{\n  document: sha,\n}', "'document'", "from './document/read.mjs'", "{ 'a.b': 'The document {name} (old) changed' }", 'documents.length', 'readDocument(x)', 'myself.document', 'last.top.document', 'a / b.document / c', "text.replace(/'/g, '') + analysis.document"]) assert.doesNotMatch(withoutTexts(fine), PAGE_DOCUMENT, fine);
  const looked = (file, text) => { assert.doesNotMatch(text, FOREIGN, file); assert.doesNotMatch(withoutTexts(text), PAGE_DOCUMENT, file); };
  for (const layer of ['core', 'services', 'locales', 'ui']) for (const file of sources(path.join(APP, 'src', layer))) looked(file, withoutPaths(withoutComments(readFileSync(file, 'utf8'))));
  for (const file of PARTS_OF_APP().filter((f) => !f.endsWith('computer.mjs'))) looked(file, withoutComments(readFileSync(file, 'utf8')));
});

test('no screen names a platform, an environment, a language or a place for credentials: they are data', () => {
  const choicesOf = (wanted) => FORM.flatMap(({ fields }) => fields.filter(wanted).flatMap(({ choices }) => choices));
  const ids = [...new Set([...choicesOf(({ known }) => known), ...choicesOf(({ id }) => id === 'role'), ...LANGUAGES])];
  assert.ok(['jira', 'slack', 'production', 'it'].every((one) => ids.includes(one)));
  const named = new RegExp(`['"\`.](?:${ids.join('|')})['"\`.]`);
  for (const wrong of ["platform === 'jira'", "t('form.chat.slack.channel')", "['production']"]) assert.match(wrong, named);
  // `language: 'en'` marks the words of a program, for a screen reader.
  const screens = [...sources(path.join(APP, 'src', 'ui')), ...PARTS_OF_APP()].filter((f) => f.endsWith('.jsx') && path.basename(f) !== 'kit.jsx');
  assert.ok(screens.length > 6);
  for (const file of screens) assert.doesNotMatch(withoutComments(readFileSync(file, 'utf8')).replaceAll("language: 'en'", ''), named, file);
});

test('a file has at most 400 lines and a function at most 50', () => {
  const files = ['src', 'scripts', 'test'].flatMap((folder) => sources(path.join(APP, folder))).filter((f) => !f.includes(`${path.sep}locales${path.sep}`));
  for (const file of files) {
    const lines = readFileSync(file, 'utf8').split('\n');
    assert.ok(lines.length <= 400, `${file}: ${lines.length} lines`);
    // A function that starts at the edge of the file ends at the first line that closes it there.
    lines.forEach((line, start) => {
      if (!/^(?:export )?(?:default )?(?:async )?function\b/.test(line)) return;
      const length = lines.slice(start).findIndex((l) => l === '}') + 1;
      if (!FACTORIES.has(/function\*? (\w+)/.exec(line)?.[1])) assert.ok(length <= 50, `${file}: ${line.slice(0, 60)} has ${length} lines`);
    });
  }
});

test('how things look is in the theme only: a new design changes no screen and no logic', () => {
  const NUMBER = /\b(?:gap|margin\w*|padding\w*|\w*[wW]idth|\w*[hH]eight|rowGap|columnGap|inset|right|bottom|letterSpacing|fontSize|borderRadius|flex\w*|top|left):\s*['\d-]|#[0-9a-f]{3,8}\b/;
  /** The tokens, and the two files that make styles out of them. */
  const LOOK = ['palette.mjs', 'aspect.mjs', 'look.mjs', 'layout.mjs', 'theme.mjs', 'theme-styles.mjs'];
  assert.match("style={{ width: '100%' }}", NUMBER);
  for (const file of [...sources(path.join(APP, 'src', 'ui')), ...PARTS_OF_APP().filter((f) => f.endsWith('.jsx'))]) {
    const name = path.basename(file);
    const text = withoutComments(readFileSync(file, 'utf8'));
    if (!LOOK.includes(name)) assert.doesNotMatch(text, NUMBER, name);
    if (name === 'app.jsx' || file.includes(`${path.sep}parts${path.sep}`)) assert.doesNotMatch(text, /\bstyles?\b|\bcolour\(/, name);
    if (!LOOK.includes(name)) assert.doesNotMatch(text, /StyleSheet|palette\.mjs|aspect\.mjs|layout\.mjs/, name);
  }
});

test('nothing is installed at run time: what the window needs is built into it', () => {
  assert.equal(JSON.parse(readFileSync(path.join(APP, 'package.json'), 'utf8')).dependencies, undefined);
});

test('only the approvals module can call the function that decides', () => {
  const callers = sources(path.join(APP, 'src')).filter((f) => /\bdecide\(\{/.test(readFileSync(f, 'utf8'))).map((f) => path.basename(f));
  assert.deepEqual(callers.sort(), [...DECIDERS]);
});

test('nothing is started through a shell, and the window never parses HTML', () => {
  for (const file of sources(path.join(APP, 'src'))) {
    const text = readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /shell:\s*true|(?<!\.)\bexec\(|execSync|\beval\(|new Function/, file);
    if (/[\\/](?:ui|web|parts)[\\/]/.test(file)) assert.doesNotMatch(text, /dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML|document\.write/, file);
  }
});

test('the app listens on no port and answers no link', () => {
  const [LINK, SERVES] = [/setAsDefaultProtocolClient|open-url/, /createServer|(?<!emberdoor)\.listen\(/];
  // The question tool of the engine is heard on a socket in a folder of this person: it gets a path, and never a port or a host.
  const SOCKET = path.join(APP, 'src', 'computer', 'engine', 'claude', 'channel.mjs');
  for (const file of sources(path.join(APP, 'src'))) {
    const text = readFileSync(file, 'utf8');
    assert.doesNotMatch(text, LINK, file);
    if (file !== SOCKET) assert.doesNotMatch(text, SERVES, file);
  }
  const text = withoutComments(readFileSync(SOCKET, 'utf8'));
  assert.deepEqual([text.match(/createServer\(|\.listen\(/g), text.match(/\.listen\([^)]*/g)], [['createServer(', '.listen('], ['.listen({ path: at, readableAll: false, writableAll: false }, resolve']]);
  assert.doesNotMatch(text, /\b(?:port|host)\b\s*[:,]|node:https?/);
});

/** The window is left to the build of the window, which refuses what a switch holds: `ui` is not in the package. */
test('nothing that stays in every package imports what a switch can leave out', () => {
  const ids = Object.fromEntries(Object.entries(SWITCHED).map(([name, parts]) => [name, parts.map(({ id }) => id)]));
  const inApp = (file) => `/${path.relative(APP, file).split(path.sep).join('/')}`;
  const lists = /\/src\/parts\/(?:task|engine)-parts\.mjs$/;
  for (const file of sources(path.join(APP, 'src')).filter((f) => !/\/src\/(?:ui|web)\//.test(inApp(f)) && !lists.test(inApp(f)))) {
    for (const name of imports(file).filter((i) => i.startsWith('.'))) {
      const target = inApp(path.resolve(path.dirname(file), name));
      assert.ok(mayReach(inApp(file), target, ids), `${inApp(file)} imports ${target}, which the switch ${holdersOf(target, ids).join(', ')} can leave out`);
    }
  }
});

test('the switches are read in one place, and no argument or variable is asked there', () => {
  const src = path.join(APP, 'src');
  const reading = sources(src).filter((f) => /data\/switches\.json['"]/.test(withoutComments(readFileSync(f, 'utf8')))).map((f) => path.relative(src, f));
  assert.deepEqual(reading, [path.join('parts', 'index.mjs')]);
  for (const file of ['parts/index.mjs', 'core/switches.mjs']) assert.doesNotMatch(withoutComments(readFileSync(path.join(src, file), 'utf8')), /\bargv\b|\benv\b|getPath|homedir/, file);
});

test('there is one button, one field and one message, and no screen builds a control of its own', () => {
  // A drop-down menu would need one of these too.
  const OWN = /import\s*\{[^}]*\b(?:Pressable|TextInput|Modal)\b[^}]*\}\s*from\s*'react-native'/;
  const DEFINED = /^export (?:default )?(?:function|const) (Button|Field|Message|Menu)\b/gm;
  assert.match("import { Pressable, View } from 'react-native';", OWN);
  assert.deepEqual([...'export function Menu() {}'.matchAll(DEFINED)].map((found) => found[1]), ['Menu']);
  for (const file of PARTS_OF_APP().filter((f) => f.endsWith('.jsx'))) assert.doesNotMatch(withoutComments(readFileSync(file, 'utf8')), OWN, file);
  const defined = [...sources(path.join(APP, 'src'))].flatMap((file) => [...readFileSync(file, 'utf8').matchAll(DEFINED)].map((found) => `${found[1]} ${path.basename(file)}`));
  assert.deepEqual(defined.sort(), ['Button controls.jsx', 'Field controls.jsx', 'Message surfaces.jsx']);
});

test('one component of the kit is the button: a second pressable button in the controls is a second button', () => {
  const text = readFileSync(path.join(APP, 'src', 'ui', 'controls.jsx'), 'utf8');
  assert.equal([...text.matchAll(/<Pressable role="button"/g)].length, 1);
  for (const file of PARTS_OF_APP().filter((f) => f.endsWith('.jsx'))) assert.doesNotMatch(withoutComments(readFileSync(file, 'utf8')), /\bsize=\{\d/, file);
});
