#!/usr/bin/env node
/**
 * The checks of the react-next pack (ROADMAP M45, research rows CW1 to CW11 and CW20 to CW22). CW19 is
 * the support dates, which the pack runner gives. Node standard library only, no network; git only
 * through lib/safe-git.mjs, to list tracked files.
 *
 *   node check.mjs <check>      in the directory of the project
 *
 * EXIT CODES  0 nothing found, 1 a finding, 2 something could not be told. A check that reads code by
 * its text says `heuristic`: its 0 is review.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { runGit } from '../../lib/safe-git.mjs';
import { readJson } from '../node-typescript/project.mjs';
import { configsOf, optionOf } from '../node-typescript/tsconfig.mjs';
import { found, lineAt, merge, nothing, nothingSeen, run, unknown } from '../shared/answer.mjs';
import { sources } from '../shared/files.mjs';
import { closing, uncomment, unstring } from './source.mjs';
import { inRanges, installed } from './versions.mjs';

const ADVISORIES = fileURLToPath(new URL('../../references/react-advisories.json', import.meta.url));
const today = () => process.env.EMBERDOOR_TODAY || new Date().toISOString().slice(0, 10);
const advisories = () => JSON.parse(fs.readFileSync(ADVISORIES, 'utf8'));

const CODE = /\.(m?[jt]s|[jt]sx)$/;
const code = (dir) => sources(dir, (name) => CODE.test(name) && !/\.(test|spec|d)\.[\w]+$/.test(name));
const stale = (data) => (today() > data.expires ? unknown(`the advisory data expired on ${data.expires}: see ${data.sources.join(' ')}`) : nothingSeen);

function manifest(dir) {
  const { doc, missing, problem } = readJson(path.join(dir, 'package.json'));
  return missing ? { problem: 'package.json is not there' } : { doc, problem };
}
const declared = (doc, name) => doc.dependencies?.[name] ?? doc.devDependencies?.[name];

/* ------------------------------------------------ CW1, CW2: advisories */

/** The findings for the versions of one package, from every advisory of the table that names it. */
const hitsOf = (data, name, versions, file) => versions.flatMap((v) => data.advisories.filter((a) => inRanges(v, a.ranges[name] ?? []))
  .map((a) => ({ file, severity: a.severity, text: `${name} ${v} is in the vulnerable range of ${a.id}, ${a.title}` })));

function nextAdvisories(dir) {
  const { doc, problem } = manifest(dir);
  if (problem) return unknown(problem);
  if (!declared(doc, 'next')) return unknown('package.json does not depend on next');
  const lock = installed(dir, 'next');
  if (lock.problem) return unknown(lock.problem);
  if (!lock.versions.length) return unknown(`${lock.file} fixes no version of next`);
  const data = advisories();
  const hits = hitsOf(data, 'next', lock.versions, lock.file);
  return hits.length ? found(...hits) : stale(data);
}

function rscAdvisory(dir) {
  const data = advisories();
  const locks = data.packages.filter((name) => name !== 'next').map((name) => ({ name, ...installed(dir, name) }));
  const problem = locks.find((l) => l.problem)?.problem;
  if (problem) return unknown(problem);
  const hits = locks.flatMap(({ name, versions, file }) => hitsOf(data, name, versions, file));
  return hits.length ? found(...hits) : stale(data);
}

/* ------------------------------------------------ CW3, CW4: env files */

/** The tracked files under `dir`, or null when git cannot list them. */
function tracked(dir) {
  try { return runGit(dir, ['ls-files', '-z'], { maxBuffer: 16 * 1024 * 1024 }).split('\0').filter(Boolean); } catch { return null; }
}

const SECRET_NAME = /SECRET|PRIVATE|PASSWORD|TOKEN|API_?KEY|SERVICE_ROLE/i;
const ENV_FILE = /(^|\/)\.env(\.[\w-]+)*$/;

function publicSecret(dir) {
  const list = tracked(dir);
  const envs = sources(dir, (name, rel) => ENV_FILE.test(rel) && (list === null || list.includes(rel)));
  const app = code(dir);
  const all = [...(list === null ? [] : envs.files), ...app.files];
  const hits = [];
  const seen = new Set();
  for (const { rel, text } of all) {
    for (const m of text.matchAll(/(?<![A-Za-z0-9_])NEXT_PUBLIC_\w+/g)) {
      if (!SECRET_NAME.test(m[0]) || seen.has(m[0])) continue;
      seen.add(m[0]);
      hits.push({ file: rel, line: lineAt(text, m.index), text: `review: ${m[0]} is inlined into the browser's JavaScript, and its name says it is secret` });
    }
  }
  const gaps = [...envs.problems, ...app.problems, ...(list === null ? ['git cannot list the tracked files, so the .env files were not read'] : []), ...(all.length ? [] : ['there is no source and no tracked .env file here'])];
  return merge([unknown(...gaps), { findings: hits, unknown: [], heuristic: true }]);
}

function envTracked(dir) {
  const list = tracked(dir);
  if (list === null) return unknown('git cannot list the tracked files here');
  const hits = list.filter((f) => /(^|\/)\.env(\.local|(\.[\w-]+)*\.local)?$/.test(f));
  return hits.length ? found(...hits.map((file) => ({ file, text: `${file} is tracked by git: what is written in it is in the history` }))) : nothing;
}

/* ------------------------------------------ CW5, CW6: Proxy, middleware */

const atTop = (dir, names) => ['', 'src/'].flatMap((folder) => names.map((n) => `${folder}${n}`)).filter((rel) => fs.existsSync(path.join(dir, ...rel.split('/'))));

function nextMajor(dir) {
  const lock = installed(dir, 'next');
  const versions = lock.versions ?? [];
  if (versions.length) return Math.max(...versions.map((v) => Number(v.split('.')[0])));
  const range = declared(manifest(dir).doc ?? {}, 'next');
  const m = /^\s*(?:\^|~|>=)?\s*(\d+)(\.[\dx*]+)*\s*$/.exec(range ?? '');
  return m ? Number(m[1]) : null;
}

function middlewareName(dir) {
  const [file] = atTop(dir, ['middleware.ts', 'middleware.js']);
  if (!file) return nothing;
  const major = nextMajor(dir);
  if (major === null) return unknown(`${file} is there, and the major version of next is not known`);
  return major >= 16 ? found({ file, text: `the middleware file is deprecated from Next.js 16, which calls it proxy: this project has ${major}` }) : nothing;
}

// `getUser` on another object, as in db.getUser(), reads a row: it counts alone or on an auth client.
const AUTH_CALL = /\b(auth|getSession|getServerSession|currentUser|(?:(?<!\.\s*)|(?<=(?:auth|session)\w*(?:\(\))?\s*\??\.\s*))getUser|getAuth|verifySession|requireUser|requireAuth|authorize\w*|authenticate\w*|checkPermission\w*|assert\w*(?:Auth|Permission|Role|Owner)\w*)\s*\(/i;
const LOOKS_LIKE_AUTH = /\bcookies\b|\bredirect\s*\(\s*(new URL\s*\(\s*)?['"`]\/(login|signin|sign-in|auth)|\bauthorization\b/i;
const USE_SERVER = /^\s*(['"])use server\1/;

const serverFiles = (files) => files.filter((f) => USE_SERVER.test(uncomment(f.text)));

function proxyOnly(dir) {
  const app = code(dir);
  if (!app.files.length) return unknown(...app.problems, 'there is no source file here');
  const [file] = atTop(dir, ['proxy.ts', 'proxy.js', 'middleware.ts', 'middleware.js']);
  const gaps = unknown(...app.problems);
  const proxy = app.files.find((f) => f.rel === file);
  if (file && !proxy) return unknown(`${file} could not be read`);
  if (!proxy) return merge([gaps, nothingSeen]);
  const text = uncomment(proxy.text);
  if (/\bimport\s*\(/.test(text)) return unknown(`${file} imports at run time, so what it does cannot be read`);
  const actions = serverFiles(app.files.filter((f) => f !== proxy));
  const guards = LOOKS_LIKE_AUTH.test(text) || AUTH_CALL.test(unstring(proxy.text));
  if (!guards || !actions.length || actions.some((f) => AUTH_CALL.test(unstring(f.text)))) return merge([gaps, nothingSeen]);
  return merge([gaps, found({ file, text: `review: ${file} appears to authorize, and no Server Function file calls an authentication function: a matcher that skips a path skips its Server Functions too` })]);
}

/* ------------------------------------------------- CW7: Server Actions */

const EXPORTED = /\bexport\s+(?:default\s+)?(?:async\s+function\s*(\w*)|const\s+(\w+)\s*(?::[^=]+)?=\s*(async\b|[\w.]+\s*\())/g;

/** The body of the function whose head ends at `from`: after the parameters, the first brace. */
function bodyOf(text, from) {
  const open = text.indexOf('(', from);
  const params = open === -1 ? -1 : closing(text, open);
  // Only a return type and an arrow may stand before the body: an arrow with no braces has none to read.
  const head = params === -1 ? null : /^\)\s*(:[^{};=]*)?(=>)?\s*\{/.exec(text.slice(params, params + 300));
  const brace = head ? params + head[0].length - 1 : -1;
  const end = brace === -1 ? -1 : closing(text, brace);
  return end === -1 ? null : text.slice(brace, end + 1);
}

function actionsIn({ rel, text }) {
  const bare = unstring(text);
  // A list of names exports what is written elsewhere: those bodies are not looked at.
  const listed = /\bexport\s*\{/.test(bare) ? [unknown(`${rel}: export { } lists functions whose bodies are not read here`)] : [];
  return merge([...listed, ...[...bare.matchAll(EXPORTED)].map((m) => {
    const name = m[1] || m[2] || 'default';
    if (m[3] && m[3] !== 'async') return unknown(`${rel}: ${name} is built by a wrapper, so what it checks cannot be read`);
    const body = bodyOf(bare, m.index + m[0].length - (m[3] ? 0 : 1));
    if (body === null) return unknown(`${rel}: the body of ${name} could not be read`);
    if (AUTH_CALL.test(body)) return nothing;
    return found({ file: rel, line: lineAt(bare, m.index), text: `review: Server Action ${name} can be called by a direct POST, and its body calls no authentication function` });
  })]);
}

function serverActions(dir) {
  const app = code(dir);
  if (!app.files.length) return unknown(...app.problems, 'there is no source file here');
  const inline = app.files.filter((f) => !USE_SERVER.test(uncomment(f.text)) && /^\s+(['"])use server\1/m.test(uncomment(f.text)));
  return merge([unknown(...app.problems, ...inline.map((f) => `${f.rel} declares a Server Function inside a function: read it by hand`)), ...serverFiles(app.files).map(actionsIn), nothingSeen]);
}

/* ---------------------------------------- CW8 to CW10: next.config.* */

function nextConfig(dir) {
  const [file] = ['next.config.js', 'next.config.mjs', 'next.config.cjs', 'next.config.ts'].filter((n) => fs.existsSync(path.join(dir, n)));
  if (!file) return {};
  const read = sources(dir, (name, rel) => rel === file).files[0];
  return read ? { file, text: uncomment(read.text), bare: unstring(read.text) } : { problem: `${file} could not be read` };
}

/**
 * The value written for `key`: { at, literal } where literal is the text of a [..] or {..}, or of a
 * simple word; { computed: true } when it is anything else; null when the key is not written.
 */
function written({ text, bare }, key) {
  const m = new RegExp(`(?<![\\w.])${key}\\s*(:|(?=[,}\\n]))`).exec(bare);
  if (!m) return null;
  if (!m[1]) return { computed: true };
  const at = m.index + m[0].length + /^\s*/.exec(bare.slice(m.index + m[0].length))[0].length;
  if (bare[at] === '[' || bare[at] === '{') {
    const end = closing(bare, at);
    return end === -1 ? { computed: true } : { at, literal: text.slice(at, end + 1), bare: bare.slice(at, end + 1) };
  }
  const word = /^(true|false)(?=\s*[,}\n]|\s*$)/.exec(bare.slice(at));
  return word ? { at, literal: word[1] } : { computed: true };
}

function inConfig(ask) {
  return (dir) => {
    const config = nextConfig(dir);
    if (config.problem) return unknown(config.problem);
    return config.file ? ask(config, (at, text) => ({ file: config.file, line: lineAt(config.text, at), text })) : nothingSeen;
  };
}

/** The outermost { } of an array literal, as offsets. */
function objectsIn(bare) {
  const out = [];
  for (let i = bare.indexOf('{'); i !== -1; i = bare.indexOf('{', out.at(-1)[1] + 1)) {
    const end = closing(bare, i);
    if (end === -1) break;
    out.push([i, end]);
  }
  return out;
}

function patternProblems(list, hit) {
  // What is left beside the objects and the URLs written out is a name, a call or a spread.
  const rest = list.bare.slice(1, -1).replace(/\bnew\s+URL\s*\([^()]*\)/g, '').replace(/\{[^{}]*\}/g, '');
  if (/[A-Za-z_.]/.test(rest)) return [unknown('images.remotePatterns is built from a name or a spread, which cannot be read')];
  return objectsIn(list.bare).map(([from, to]) => {
    const [object, shape] = [list.literal.slice(from, to + 1), list.bare.slice(from, to + 1)];
    const at = list.at + from;
    if (/\bhostname\s*:\s*['"`]\*\*['"`]/.test(object)) return found(hit(at, 'images.remotePatterns allows every host (hostname "**")'));
    if (!/\bpathname\s*[:,}\n]/.test(shape)) return found(hit(at, 'an entry of images.remotePatterns has no pathname, so every path is implied (**)'));
    return nothing;
  });
}

/** The text written for `key` as one string literal: { value }, { computed: true }, or null when the key is not written. */
function writtenString({ text, bare }, key) {
  const m = new RegExp(`(?<![\\w.])${key}\\s*(:|(?=[,}\\n]))`).exec(bare);
  if (!m) return null;
  if (!m[1]) return { computed: true };
  const at = m.index + m[0].length + /^\s*/.exec(bare.slice(m.index + m[0].length))[0].length;
  const literal = /^(["'`])((?:\\[\s\S]|(?!\1)[^\\])*)\1(?=\s*(?:[,}\n]|$))/.exec(text.slice(at));
  return literal && !(literal[1] === '`' && literal[2].includes('${')) ? { at, value: literal[2] } : { computed: true };
}

/** A policy under which a script in the served file does not run. */
const stopsScripts = (policy) => policy.split(';').map((d) => d.trim()).some((d) => /^sandbox(?![^]*allow-scripts)/.test(d) || /^(script|default)-src\s+'none'$/.test(d));

/**
 * Next.js serves a permitted SVG as an attachment under `script-src 'none'; frame-src 'none'; sandbox;`
 * (image-config.ts at v16.5.3), so allowing SVG alone is not a finding: what takes that away is.
 */
function svgAnswers(inner, hit, where) {
  const [policy, disposition] = ['contentSecurityPolicy', 'contentDispositionType'].map((key) => writtenString(inner, key));
  if (policy?.computed || disposition?.computed) return [unknown('dangerouslyAllowSVG is true, and contentSecurityPolicy or contentDispositionType is computed')];
  const out = [];
  if (policy && !stopsScripts(policy.value)) out.push(found(hit(where(policy), 'dangerouslyAllowSVG is true and contentSecurityPolicy replaces the default with one that does not stop scripts, so a script inside an image can run')));
  if (disposition?.value === 'inline') out.push(found(hit(where(disposition), 'dangerouslyAllowSVG is true with contentDispositionType inline: an SVG opens as a page of your origin, and only the policy stands before its script')));
  return out;
}

function imageConfig(config, hit) {
  const images = written(config, 'images');
  if (!images) return nothingSeen;
  if (images.computed || images.literal[0] !== '{') return unknown(`images in ${config.file} is computed, so it cannot be read`);
  const inner = { text: images.literal, bare: images.bare };
  const get = (key) => written(inner, key);
  const [patterns, domains, svg, localIp] = ['remotePatterns', 'domains', 'dangerouslyAllowSVG', 'dangerouslyAllowLocalIP'].map(get);
  const where = (v) => images.at + (v?.at ?? 0);
  const answers = [nothingSeen];
  if (patterns) answers.push(...(patterns.computed || patterns.literal[0] !== '[' ? [unknown('images.remotePatterns is computed, so it cannot be read')] : patternProblems({ ...patterns, at: where(patterns) }, hit)));
  if (domains) answers.push(found(hit(where(domains), 'images.domains is deprecated and restricts less than remotePatterns')));
  if (svg?.computed || localIp?.computed) answers.push(unknown('a dangerouslyAllow option of images is computed'));
  if (svg?.literal === 'true') answers.push(...svgAnswers(inner, hit, where));
  if (localIp?.literal === 'true') answers.push(found(hit(where(localIp), 'dangerouslyAllowLocalIP lets the image optimiser fetch from the internal network')));
  return merge(answers);
}

/** `*`, `**`, or a wildcard in front of a single label, such as *.com. */
const BARE_WILDCARD = /^(\*{1,2}|\*{1,2}\.[\w-]+)$/;

function actionOrigins(config, hit) {
  const list = written(config, 'allowedOrigins');
  if (!list) return nothingSeen;
  if (list.computed || list.literal[0] !== '[' || /\.\.\.|[[,]\s*[A-Za-z_]/.test(list.bare)) return unknown(`allowedOrigins in ${config.file} is computed, so it cannot be read`);
  const wide = [...list.literal.matchAll(/(['"`])([^'"`]*)\1/g)].filter((m) => BARE_WILDCARD.test(m[2]));
  return wide.length ? found(...wide.map((m) => hit(list.at + m.index, `serverActions.allowedOrigins holds "${m[2]}": any such site can call this project's Server Actions`))) : nothingSeen;
}

function strictMode(config, hit) {
  const value = written(config, 'reactStrictMode');
  if (!value) return nothingSeen;
  if (value.computed) return unknown(`reactStrictMode in ${config.file} is computed, so it cannot be read`);
  return value.literal === 'false' ? found(hit(value.at, 'reactStrictMode is false: React does not run the checks that find impure rendering and missing cleanup')) : nothingSeen;
}

/* --------------------------------------------------- CW11: TypeScript */

function typeStrict(dir) {
  const { configs, problems } = configsOf(dir);
  const answers = configs.flatMap((config) => ['strict', 'noImplicitAny', 'strictNullChecks'].map((name) => {
    const option = optionOf(config, name);
    if (option.problem) return unknown(option.problem);
    if (option.value !== false) return nothing;
    return found({ file: path.relative(dir, option.file).split(path.sep).join('/'), line: option.line, text: `${name} is false` });
  }));
  return merge([unknown(...problems), ...answers]);
}

/* --------------------------------------------- CW20: package manager */

const LOCKS = { 'package-lock.json': 'npm', 'npm-shrinkwrap.json': 'npm', 'pnpm-lock.yaml': 'pnpm', 'yarn.lock': 'yarn', 'bun.lock': 'bun', 'bun.lockb': 'bun' };

function packageManager(dir) {
  const { doc, problem } = manifest(dir);
  if (problem) return unknown(problem);
  const present = Object.keys(LOCKS).filter((f) => fs.existsSync(path.join(dir, f)));
  const managers = [...new Set(present.map((f) => LOCKS[f]))];
  const field = doc.packageManager;
  if (field === undefined) {
    if (!present.length) return unknown('no packageManager is declared and there is no lockfile here');
    return managers.length > 1 ? found({ file: present[0], text: `there are lockfiles of ${managers.join(' and ')}: which one an install follows depends on who runs it` }) : nothing;
  }
  const name = /^(npm|pnpm|yarn|bun)@/.exec(String(field))?.[1];
  if (!name) return unknown('packageManager is not written as name@version');
  if (!present.length) return unknown(`packageManager says ${name}, and there is no lockfile here to compare`);
  const other = present.filter((f) => LOCKS[f] !== name);
  return other.length ? found(...other.map((file) => ({ file, text: `packageManager says ${name}, and ${file} belongs to ${LOCKS[file]}` }))) : nothing;
}

/* ---------------------------------------- CW21, CW22: routes and images */

function eachSource(dir, ask) {
  const app = code(dir);
  if (!app.files.length) return unknown(...app.problems, 'there is no source file here');
  return merge([unknown(...app.problems), ...app.files.map(ask), nothingSeen]);
}

function hashRouter({ rel, text }) {
  const clean = unstring(text);
  const hits = [...clean.matchAll(/\b(createHashRouter\s*\(|<HashRouter\b|withHashLocation\s*\(|useHash\s*:\s*true\b)/g)];
  return found(...hits.map((m) => ({ file: rel, line: lineAt(clean, m.index), text: `review: ${m[1].replace(/\W+$/, '')} routes by fragment, which a search engine does not follow; it matters for a public page that should be indexed` })));
}

/** The end of the tag that opens at `from`: the first > outside braces. */
function tagEnd(text, from) {
  for (let i = from, depth = 0; i < text.length; i += 1) {
    if (text[i] === '{') depth += 1;
    else if (text[i] === '}') depth -= 1;
    else if (text[i] === '>' && !depth) return i;
  }
  return -1;
}

function imageAlt({ rel, text }) {
  const name = /\bimport\s+(\w+)(?:\s*,\s*\{[^}]*\})?\s+from\s+['"]next\/image['"]/.exec(uncomment(text))?.[1];
  if (!name) return nothing;
  const clean = unstring(text);
  return merge([...clean.matchAll(new RegExp(`<${name}(?=[\\s/>])`, 'g'))].map((m) => {
    const end = tagEnd(clean, m.index);
    if (end === -1) return unknown(`${rel}: an image tag could not be read`);
    const tag = clean.slice(m.index, end);
    if (/(\s)alt\s*=/.test(tag)) return nothing;
    if (/\{\s*\.\.\./.test(tag)) return unknown(`${rel}:${lineAt(clean, m.index)} takes its props from a spread, so alt cannot be seen`);
    return found({ file: rel, line: lineAt(clean, m.index), text: `<${name}> from next/image has no alt` });
  }));
}

run({
  'next-advisories': nextAdvisories,
  'rsc-advisory': rscAdvisory,
  'public-secret': publicSecret,
  'env-tracked': envTracked,
  'middleware-name': middlewareName,
  'proxy-only': proxyOnly,
  'server-actions': serverActions,
  'image-config': inConfig(imageConfig),
  'action-origins': inConfig(actionOrigins),
  'strict-mode': inConfig(strictMode),
  'type-strict': typeStrict,
  'package-manager': packageManager,
  'hash-router': (dir) => eachSource(dir, hashRouter),
  'image-alt': (dir) => eachSource(dir, imageAlt),
});
