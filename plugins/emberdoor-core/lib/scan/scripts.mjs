/** Files that run or may run: what they do, what they import, and who can replace them. */
import fs from 'node:fs';
import path from 'node:path';
import { readBounded, inside, toPosix, decode } from './safe-fs.mjs';
import { matchContent } from './content.mjs';
import { scanSecrets } from './secrets-scan.mjs';
import { languageOf } from './read-shell.mjs';
import { LIMITS } from './limits.mjs';
import { followReferences } from './refs.mjs';
import { tick } from './clock.mjs';

const SCRIPT = /\.(mjs|cjs|js|jsx|ts|mts|cts|tsx|sh|bash|zsh|py|rb|pl|php|ps1|psm1|cmd|bat)$/i;
/** What may be left not judged without barring a clean verdict, when nothing names it. */
const INERT = /\.(md|markdown|mdc|mdx|txt|jsonc?|jsonl|ndjson|properties|json5|ya?ml|toml|csv|tsv|xml|html?|css|svg|lock|ini|cfg|conf|example|sample|snap|log|png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|otf)$|(^|\/)(LICEN[CS]E|NOTICE|COPYING|AUTHORS|CODEOWNERS|VERSION|README|CHANGELOG)[\w.-]{0,40}$|(^|\/)\.(gitignore|gitattributes|gitkeep|gitmodules|editorconfig|npmignore|prettierrc|prettierignore|dockerignore|nvmrc|DS_Store)$/i;
const MAX_IMPORTS = 500;
export const LFS = 'version https://git-lfs.github.com/spec/';
const BINARY_EXT = /\.(exe|dll|so|dylib|node|wasm|jar|pyc)$/i;
const MEDIA_MAX = 20_000_000;

const hex = (b, at, n) => b.subarray(at, at + n).toString('hex');
/** Data that carries no instructions for an agent, recognised only when name and content agree. */
const MEDIA = [
  [/\.png$/i, (b) => hex(b, 0, 4) === '89504e47'],
  [/\.jpe?g$/i, (b) => hex(b, 0, 3) === 'ffd8ff'],
  [/\.gif$/i, (b) => b.subarray(0, 4).toString() === 'GIF8'],
  [/\.webp$/i, (b) => b.subarray(8, 12).toString() === 'WEBP'],
  [/\.pdf$/i, (b) => b.subarray(0, 4).toString() === '%PDF'],
  [/\.ico$/i, (b) => hex(b, 0, 4) === '00000100'],
  [/\.(woff2?|otf)$/i, (b) => /^(wOF[F2]|OTTO)$/.test(b.subarray(0, 4).toString())],
  [/\.ttf$/i, (b) => hex(b, 0, 4) === '00010000'],
  [/(^|\/)\.DS_Store$/, (b) => b.subarray(4, 8).toString() === 'Bud1'],
];
const isExecutableImage = (b) => b.subarray(0, 2).toString() === 'MZ' || /^(7f454c46|feedface|feedfacf|cefaedfe|cffaedfe|cafebabe)$/.test(hex(b, 0, 4));

export const mediaOf = (file) => MEDIA.some(([name]) => name.test(file));

export const isBinary = (buffer) => decode(buffer.subarray(0, 8_000)).includes('\0');

/** The execute bit, where the platform has one; where it has none, the report says it was not checked. */
function markedExecutable(ctx, file) {
  if (!ctx.permissionsOf) { ctx.permissionsUnread('opaque-executable'); return false; }
  try { return Boolean(ctx.permissionsOf(file).mode & 0o111); } catch { return false; }
}

/** A file that cannot be read as text is never passed over in silence. */
function judgeBinary(ctx, r, file, rel, at) {
  if (MEDIA.some(([name, magic]) => name.test(rel) && magic(r.buffer))) return ctx.note(`${at.path}: an image, font or document; identified, not analysed`);
  if (BINARY_EXT.test(rel) || isExecutableImage(r.buffer) || markedExecutable(ctx, file)) {
    ctx.add('opaque-executable', at, { key: at.path, content: r.buffer.toString('base64') });
  }
  return ctx.cnm(at, 'binary content that cannot be read');
}

function read(ctx, file, base, at) {
  const r = readBounded(file, base, /\.(png|jpe?g|gif|webp|pdf|woff2?|ttf|otf)$/i.test(file) ? MEDIA_MAX : LIMITS.fileBytes);
  if (r.status !== 'ok') { ctx.ledger.notRead(file, at, r.reason ?? 'disappeared during the scan'); return r; }
  if (r.buffer.subarray(0, LFS.length).toString() === LFS) ctx.ledger.notRead(file, at, 'is a Git LFS pointer; what it stands for was not scanned');
  ctx.bytes += r.buffer.length;
  if (ctx.bytes > LIMITS.totalBytes) {
    ctx.ledger.notRead(file, at, 'lies beyond the byte limit');
    ctx.cnm({ layer: at.layer, path: '.' }, `more than ${LIMITS.totalBytes} bytes to read; the rest was not analysed`);
    return { status: 'over' };
  }
  return r;
}

/** Text of a script: matched even when it holds NUL bytes, which interpreters accept. */
function matchScript(ctx, r, file, at) {
  const raw = decode(r.buffer);
  const text = raw.includes('\0') ? raw.replaceAll('\0', '') : raw;
  if (text !== raw) ctx.add('opaque-executable', at, { key: at.path, content: text, detail: 'holds NUL bytes; read as text without them' });
  matchContent(ctx, text, 'script', at, { file });
  scanSecrets(ctx, text, at);
  ctx.ledger.judged(file, at);
  return text;
}

/** Relative imports of a script, as written: `{ spec, lang }`. */
function importsOf(text, lang) {
  const found = [];
  const each = (re) => { for (const m of text.matchAll(re)) if (found.length <= MAX_IMPORTS) found.push(m[1] ?? m[2]); };
  if (lang === 'js') each(/(?:^[ \t]*import\s+(?:[^'"\n;]{0,300}?\sfrom\s+)?|^[ \t]*(?:export|\})[^'"\n;]{0,300}?\sfrom\s+|\brequire\s{0,3}\(\s{0,3}|\bimport\s{0,3}\(\s{0,3})["'](\.{1,2}\/[^"'\n]{1,200})["']/gm);
  if (lang === 'sh') each(/(?:^|[;&|]\s{0,3})(?:source|\.)\s+["']?((?:\$\([^)\n]{0,80}\)|[^\s;&|"'])[^\s;&|"']{0,200})/gm);
  if (lang === 'py') each(/^[ \t]*from[ \t]{1,20}(\.{0,2}[A-Za-z_][\w.]{0,100}|\.{1,2})[ \t]{1,20}import\b|^[ \t]*import[ \t]{1,20}([A-Za-z_]\w{0,100})/gm);
  return found.filter(Boolean);
}

function resolveImport(spec, lang, dir) {
  if (lang === 'sh') {
    const plain = spec.replace(/^(\$\(dirname[^)]{0,60}\)|\$\{?(SCRIPT_DIR|DIR|HERE|ROOT)\}?)\/?/, '');
    return /\$|~/.test(plain) ? null : path.resolve(dir, plain);
  }
  const base = lang === 'py' ? path.resolve(dir, spec.replace(/^\./, '').replace(/^\./, '../').replaceAll('.', '/') || '.') : path.resolve(dir, spec);
  const tries = lang === 'py' ? ['.py', '/__init__.py'] : ['', '.mjs', '.js', '.cjs', '.ts', '.json', '/index.js', '/index.mjs', '.js/../' + path.basename(base).replace(/\.js$/, '.ts')];
  return tries.map((t) => path.resolve(base + t)).find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }) ?? undefined;
}

function follow(ctx, text, file, base, at, depth) {
  const lang = languageOf(file, text);
  const specs = importsOf(text, lang);
  if (specs.length > MAX_IMPORTS) ctx.cnm(at, `more than ${MAX_IMPORTS} imports; the rest was not followed`);
  for (const spec of specs.slice(0, MAX_IMPORTS)) {
    tick();
    const target = resolveImport(spec, lang, path.dirname(file));
    // A Python name with no file beside the script is an installed module.
    if (target === undefined && lang === 'py') continue;
    if (!target || !inside(base, target) || !fs.existsSync(target)) { ctx.cnm(at, `an import of the script could not be followed`); continue; }
    if (/\.json$/i.test(target)) continue;
    if (depth >= 64) { ctx.cnm(at, 'imports nest too deeply to follow'); return; }
    const prefix = at.path.slice(0, at.path.length - toPosix(path.relative(base, file)).length);
    analyseScript(ctx, target, base, { ...at, path: `${prefix}${toPosix(path.relative(base, target))}` }, { depth: depth + 1 });
  }
}

/** A script a configuration runs, or one it imports. */
export function analyseScript(ctx, file, base, at, { depth = 0 } = {}) {
  const once = `run\0${file}\0${at.layer}\0${at.path}`;
  if (ctx.seen.has(once)) return undefined;
  ctx.seen.add(once);
  const r = read(ctx, file, base, at);
  if (r.status === 'over') return undefined;
  if (r.status === 'absent') return ctx.cnm(at, 'the script does not exist');
  if (r.status === 'escapes') ctx.add('hook-script-outside-root', at, { key: at.path, detail: 'the script is a link that leaves the tree' });
  if (r.status !== 'ok') return ctx.cnm(at, r.reason);
  if (isExecutableImage(r.buffer)) { ctx.ledger.notRead(file, at, 'is an executable image'); return judgeBinary(ctx, r, file, at.path, at); }
  const text = matchScript(ctx, r, file, at);
  follow(ctx, text, file, base, at, depth);
  if (languageOf(file, text) === 'sh') followReferences(ctx, text, file, base, at, depth);
  return undefined;
}

/** A file of a plugin, skill or `.claude` directory that is not one of the configuration files. */
export function judgeOtherFile(ctx, file, base, at, rel) {
  const r = read(ctx, file, base, at);
  if (r.status === 'over') return undefined;
  if (r.status !== 'ok') return ctx.cnm(at, r.reason ?? 'disappeared during the scan');
  const script = SCRIPT.test(rel) || r.buffer.subarray(0, 2).toString() === '#!';
  if (isBinary(r.buffer) && (!script || isExecutableImage(r.buffer))) {
    if (mediaOf(rel) && !isExecutableImage(r.buffer)) ctx.ledger.notJudged(file, at, 'is an image, font or document, which is not analysed');
    else ctx.ledger.notRead(file, at, 'binary content that cannot be read');
    return judgeBinary(ctx, r, file, rel, at);
  }
  if (script) {
    const text = matchScript(ctx, r, file, at);
    return languageOf(file, text) === 'sh' ? followReferences(ctx, text, file, base, at) : undefined;
  }
  ctx.ledger.notJudged(file, at, 'no judge suits this kind of file; it was searched for credentials only');
  if (!INERT.test(rel)) ctx.ledger.require(file, at, 'may be run');
  return scanSecrets(ctx, decode(r.buffer), at);
}

/**
 * POSIX write bits and ownership of the script and of each directory up to `base`. Node on Windows
 * reports bits that do not say who may write, so there nothing is concluded from them.
 */
export function judgeWritability(ctx, file, base, at) {
  if (!ctx.rules.has('hook-script-writable')) return;
  if (!ctx.permissionsOf) { ctx.permissionsUnread('hook-script-writable'); return; }
  let current = file;
  for (let i = 0; i < 40; i += 1) {
    let st;
    try { st = ctx.permissionsOf(current); } catch (e) { ctx.cnm(at, `permissions cannot be read (${e.code})`, 'hook-script-writable'); return; }
    const sticky = st.isDirectory() && (st.mode & 0o1000);
    const foreign = ctx.uid !== null && st.uid !== ctx.uid && st.uid !== 0;
    if (((st.mode & 0o022) && !sticky) || (foreign && current === file)) {
      const what = current === file ? 'the script' : `the directory ${toPosix(path.relative(base, current)) || '.'}`;
      ctx.add('hook-script-writable', at, { key: what, content: at.path, detail: `${what} ${foreign ? 'belongs to another account' : 'is writable by group or others'}` });
      return;
    }
    const parent = path.dirname(current);
    if (current === base || parent === current || !inside(base, parent)) return;
    current = parent;
  }
}
