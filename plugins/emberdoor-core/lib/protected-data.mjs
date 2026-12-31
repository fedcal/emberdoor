/**
 * Folders declared as real personal data are not read into the conversation (ROADMAP M132, REQ-CONS-IND-011).
 * Node standard library only.
 *
 *   protectedSets(policy)              [{ root, globs }]  industry.protectedDataPaths of every governing folder
 *   protectedFile(file, sets)          the declared path the file is under, or null
 *   protectedUnder(dir, sets)          a declared path that has a file below `dir`, or null
 *   protectedInCommand({ texts, cwd, sets })   { declared, name } or null
 *   readReason(...)                    the refusal
 *
 * WHAT IT SEES. The files the Read and Grep tools open, and the files a shell command names, by name, by glob, or
 * as a folder that a search reads through. WHAT IT DOES NOT. A program that opens a file by itself, a file
 * mentioned with @ in the prompt, and an MCP server: the page of limits says so.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { globToRegExp, matchFiles } from './check-kinds.mjs';
import { baseName, commandsOf } from './command-words.mjs';
import { config } from './emberdoor.mjs';
import { shown } from './write-rules.mjs';

const WILD = /[*?{[]/;
const posix = (p) => p.replace(/\\/g, '/');
const fold = (s) => s.normalize('NFC').toLowerCase();

/** A folder stands for all that is in it; `./` and a final `/` change nothing. */
function globsOf(declared) {
  const g = posix(declared).replace(/^\.\//, '').replace(/\/+$/, '');
  return g.endsWith('/**') || g === '**' ? [g.replace(/\/\*\*$/, ''), g] : [g, `${g}/**`];
}
const compile = (declared) => ({ declared, globs: globsOf(declared), tests: globsOf(declared).map((g) => globToRegExp(fold(g))) });

export function protectedSets(policy) {
  return policy.chain.map((root) => ({ root, paths: (config(root).industry?.protectedDataPaths ?? []).map(compile) })).filter((s) => s.paths.length);
}

/** The path as given and the one the disk opens, so that a link does not lead around the rule. */
function spellings(file) {
  const out = [path.resolve(file)];
  try { out.push(fs.realpathSync(file)); } catch { /* not there yet, or not readable: the name is judged */ }
  return [...new Set(out)];
}
const realRoot = (root) => { try { return fs.realpathSync(root); } catch { return root; } };

function within(root, file) {
  const rel = path.relative(root, file);
  return rel === '' ? '.' : rel.startsWith('..') || path.isAbsolute(rel) ? null : posix(rel);
}

export function protectedFile(file, sets) {
  for (const { root, paths } of sets) {
    for (const f of spellings(file)) {
      for (const base of new Set([root, realRoot(root)])) {
        const rel = within(base, f);
        const hit = rel && paths.find((p) => p.tests.some((t) => t.test(fold(rel))));
        if (hit) return hit.declared;
        // A declared absolute path, for data kept outside the project.
        const absolute = paths.find((p) => path.isAbsolute(p.declared) && p.tests.some((t) => t.test(fold(posix(f)))));
        if (absolute) return absolute.declared;
      }
    }
  }
  return null;
}

const filesOf = (root, globs) => globs.flatMap((g) => { const m = matchFiles(root, g); return m.overflow ? [null] : m.files; });
/** Is there a declared file below `dir`? A tree too large to walk counts as yes: the caller cannot tell. */
export function protectedUnder(dir, sets) {
  const top = realRoot(path.resolve(dir));
  for (const { root, paths } of sets) {
    const base = realRoot(root);
    for (const p of paths) {
      if (path.isAbsolute(p.declared)) { if (within(top, p.declared)) return p.declared; continue; }
      const prefix = path.join(base, p.globs[0].split('/').filter((_, i, a) => !a.slice(0, i + 1).some((s) => WILD.test(s))).join('/'));
      if (within(top, prefix) === null && within(prefix, top) === null) continue;
      if (filesOf(base, p.globs).some((f) => f === null || within(top, path.join(base, f)) !== null)) return p.declared;
    }
  }
  return null;
}

/** Programs that show names, sizes or dates and no content. */
const NO_CONTENT = new Set(['ls', 'stat', 'test', '[', '[[', 'du', 'mkdir', 'touch', 'chmod', 'chown', 'rm', 'rmdir', 'tree', 'realpath', 'readlink', 'dirname', 'basename', 'cd', 'pushd', 'shasum', 'sha256sum', 'md5sum', 'cksum', 'wc', 'echo', 'printf', 'export', 'gitleaks']);
const GIT_NO_CONTENT = new Set(['check-ignore', 'status', 'rm', 'ls-files', 'init']);
/** Programs that read every file below a folder, and whether they do it only with an option. */
const SEARCHES = { rg: true, ag: true, ack: true, grep: /^-[a-zA-Z]*[rR]|^--(?:dereference-)?recursive/, egrep: /^-[a-zA-Z]*[rR]/, zgrep: /^-[a-zA-Z]*[rR]/, tar: true, zip: true, rsync: true, scp: true };
const ONLY_NAMES_SHOWN = /^(?:-[nrRiwEFhHsoqx]*[lLc][nrRiwEFhHsoqx]*|--files(?:-with(?:out)?-match(?:es)?)?|--count|--count-matches|--type-list)$/;

const home = (w) => (w === '~' || w.startsWith('~/') ? path.join(os.homedir(), w.slice(1)) : w);
/** The file names a word can hold: itself, after `=`, `@` or `:` (git show HEAD:file, curl -F x=@file), after `-I`. */
function candidates(word) {
  const cut = (w, sign) => (w.includes(sign) ? [w.slice(w.indexOf(sign) + 1)] : []);
  const first = [word, ...cut(word, '='), ...cut(word, ':'), ...(/^-[A-Za-z]./.test(word) ? [word.slice(2)] : [])];
  return [...new Set(first.flatMap((w) => [w, w.replace(/^[@<]/, '')]))].filter(Boolean);
}

function wordHit(word, cwd, sets) {
  for (const c of candidates(word)) {
    if (c.length > 2000) continue;
    const abs = path.resolve(cwd, home(c));
    if (!WILD.test(c)) { const hit = protectedFile(abs, sets); if (hit) return hit; continue; }
    let re;
    try { re = globToRegExp(fold(posix(abs))); } catch { continue; }
    for (const { root, paths } of sets) for (const p of paths) {
      if (path.isAbsolute(p.declared)) continue;
      const base = realRoot(root);
      const files = filesOf(base, p.globs);
      const parts = (f) => f.split('/').map((_, i, a) => a.slice(0, i + 1).join('/'));
      if (files.some((f) => f === null || parts(f).some((x) => [root, base].some((r) => re.test(fold(posix(path.join(r, x)))))))) return p.declared;
    }
  }
  return null;
}

/** The fixed beginning of each declared path, when it is long enough to look for in a program's text. */
const prefixes = (sets) => sets.flatMap((s) => s.paths.map((p) => ({ declared: p.declared, start: p.globs[0].split(WILD)[0].replace(/\/$/, '') }))).filter((p) => p.start.includes('/') || p.start.length >= 6);
const leftOut = (words, sets) => sets.flatMap((s) => s.paths).every((p) => words.some((w) => /^!|^--(?:exclude|ignore|glob=!)/.test(w) || w.startsWith(':!') || w.startsWith(':(exclude)')) && words.some((w) => w.includes(p.globs[0].split(WILD)[0].replace(/\/$/, '').split('/').pop() || p.declared)));

export function protectedInCommand({ texts, cwd, sets }) {
  if (!sets.length) return null;
  for (const text of texts) {
    let here = cwd;
    for (const { words: list, reads } of commandsOf(text)) {
      const words = list.map((w) => w.text);
      const name = baseName(words.find((w) => !/^(?:sudo|env|time|nice|command|\w+=.*)$/.test(w)) ?? '');
      if (name === 'cd' && words[1]) { here = path.resolve(here, home(words[1])); continue; }
      const read = reads.map((r) => wordHit(r, here, sets)).find(Boolean);
      if (read) return { declared: read, name };
      const args = words.slice(1);
      if (NO_CONTENT.has(name) || (name === 'git' && args.some((a) => GIT_NO_CONTENT.has(a)))) continue;
      const hit = args.map((w) => wordHit(w, here, sets)).find(Boolean);
      if (hit) return { declared: hit, name };
      const inText = list.filter((w) => w.quoted && /[\s(]/.test(w.text)).flatMap((w) => prefixes(sets).filter((p) => w.text.includes(p.start)))[0];
      if (inText && !['git', 'gh'].includes(name)) return { declared: inText.declared, name };
      const through = searchesThrough(name, args, here, sets);
      if (through) return { declared: through, name };
    }
  }
  return null;
}

const isFolder = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
function searchesThrough(name, args, cwd, sets) {
  const finds = name === 'find' && args.some((a) => /^-(?:exec|execdir|ok)$/.test(a));
  const rule = finds || (name === 'git' && args[0] === 'grep') ? true : SEARCHES[name];
  if (!rule || (rule !== true && !args.some((a) => rule.test(a)))) return null;
  if ((!finds && args.some((a) => ONLY_NAMES_SHOWN.test(a))) || leftOut(args, sets)) return null;
  const words = args.filter((a) => !a.startsWith('-'));
  const folders = words.map((a) => path.resolve(cwd, home(a))).filter(isFolder);
  // One word is the text to look for, so the search runs where the shell is. More than one, and none is a folder:
  // they name files, which were judged by name, or a folder that is not there.
  const places = folders.length ? folders : words.length > (name === 'git' ? 2 : 1) ? [] : [cwd];
  return places.map((dir) => protectedUnder(dir, sets)).find(Boolean) ?? null;
}

export const GATE = 'protected-data-path';
export function readReason(declared, what) {
  return `Emberdoor gate \`${GATE}\` kept ${what} out of the conversation: \`${shown(declared)}\` is declared as real personal data in \`industry.protectedDataPaths\`.\n` +
    'Work on synthetic or de-identified records instead: a fixture with the same fields and made-up values, or the structure only (column names, counts), which the person can paste.\n' +
    'To search the rest of the project, leave the folder out, for example `rg --glob \'!<folder>/**\'`. Only a person changes the list; this rule has no override.';
}
