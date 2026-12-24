/** Reading one configuration or instruction file into the collectors, with its failures. */
import fs from 'node:fs';
import path from 'node:path';
import { readBounded, inside, decode, toPosix } from './safe-fs.mjs';
import { judgeSettings } from './permissions.mjs';
import { judgeHooks, judgeHelpers, judgeCommand } from './commands.mjs';
import { judgeMcp } from './mcp.mjs';
import { judgeMarketplaces } from './marketplaces.mjs';
import { judgeInstruction } from './instructions.mjs';
import { scanSecrets, scanParsed } from './secrets-scan.mjs';
import { LIMITS } from './limits.mjs';
import { followReferences } from './refs.mjs';
import { LFS } from './scripts.mjs';
import { TimeUp } from './clock.mjs';
import { stateBases } from '../state-folders.mjs';

const MAX_IMPORTS = 500;

/** A file whose shape breaks a rule is could-not-measure, never a crash or a pass. */
export function guarded(ctx, at, judge) {
  try { return judge(); } catch (e) { if (e instanceof TimeUp) throw e; ctx.cnm(at, 'could not be analysed'); return null; }
}

/** Text of a file, or null after recording why it is not there. */
export function readText(ctx, file, base, at, max = LIMITS.fileBytes) {
  const r = readBounded(file, base, max);
  if (r.status === 'ok') {
    const text = decode(r.buffer);
    ctx.bytes += r.buffer.length;
    if (ctx.bytes > LIMITS.totalBytes) {
      ctx.ledger.notRead(file, at, 'lies beyond the byte limit');
      ctx.cnm({ layer: at.layer, path: '.' }, `more than ${LIMITS.totalBytes} bytes to read; the rest was not analysed`);
      return null;
    }
    if (text.startsWith(LFS)) ctx.ledger.notRead(file, at, 'is a Git LFS pointer; what it stands for was not scanned');
    ctx.ledger.judged(file, at);
    if (!text.includes('\0')) { ctx.layer(at.layer, at.path, 'read'); return text; }
    ctx.cnm(at, 'holds NUL bytes; it was read without them');
    return text.replaceAll('\0', '');
  }
  if (r.status === 'absent') return null;
  if (r.status === 'escapes') ctx.add('link-escapes-tree', at, { key: at.path });
  ctx.layer(at.layer, at.path, 'could-not-measure');
  ctx.ledger.notRead(file, at, r.reason);
  ctx.cnm(at, r.reason);
  return null;
}

/** A JSON object. The parser's message is dropped on purpose: it quotes the file. */
export function readJson(ctx, file, base, at, { max, secrets = true } = {}) {
  const text = readText(ctx, file, base, at, max);
  if (text === null) return null;
  // The raw text, so that the line is right and what cannot be parsed is still searched.
  if (secrets) scanSecrets(ctx, text, at);
  try {
    const value = JSON.parse(text);
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if (secrets) scanParsed(ctx, value, text, at);
      return value;
    }
    ctx.cnm(at, 'is not a JSON object');
  } catch {
    ctx.cnm(at, 'is not valid JSON');
  }
  return null;
}

export function settingsFile(ctx, file, base, at, dirs) {
  const settings = readJson(ctx, file, base, at);
  if (!settings) return null;
  ctx.judged += 1;
  const seen = judgeSettings(ctx, settings, at);
  judgeHooks(ctx, settings.hooks, at, dirs);
  judgeHelpers(ctx, settings, at, dirs);
  judgeMcp(ctx, settings.mcpServers, at, { dirs });
  judgeMarketplaces(ctx, settings.extraKnownMarketplaces, at);
  ctx.settingsSeen.push({ ...seen, at });
  return settings;
}

export function mcpFile(ctx, file, base, at, dirs) {
  const json = readJson(ctx, file, base, at);
  if (!json) return;
  ctx.judged += 1;
  judgeMcp(ctx, json.mcpServers ?? json, at, { dirs: dirs ?? { base, pluginRoot: path.dirname(file), projectDir: path.dirname(file), home: null } });
}

/** Paths after `@` in a memory file: the harness loads them with it. */
function importsOf(text) {
  let fenced = false;
  const outside = text.split('\n').map((line) => {
    if (/^ {0,3}(```|~~~)/.test(line)) { fenced = !fenced; return ''; }
    return fenced ? '' : line.replace(/`[^`\n]{0,500}`/g, '');
  }).join('\n');
  const found = [...outside.matchAll(/(?<![\p{L}\p{N}_`@.-])@((?:~\/|\.{1,2}\/|\/)?[\p{L}\p{M}\p{N}_.-]{1,200}(?:\/[\p{L}\p{M}\p{N}_.-]{1,200}){0,20})/gu)].map((m) => m[1].replace(/\.$/, ''));
  return [...new Set(found)].filter((p) => p.includes('/') || /\.(md|txt|json|ya?ml)$/i.test(p));
}

function followImports(ctx, text, file, base, at, depth) {
  const specs = importsOf(text);
  if (specs.length > MAX_IMPORTS) ctx.cnm(at, `more than ${MAX_IMPORTS} @ imports; the rest was not followed`);
  for (const spec of specs.slice(0, MAX_IMPORTS)) {
    const fromHome = spec.startsWith('~/');
    const target = fromHome ? (ctx.home && path.join(ctx.home, spec.slice(2))) : path.resolve(path.dirname(file), spec);
    const within = target && [base, ctx.machine ? ctx.home : null].find((b) => b && inside(b, target));
    if (!within) { ctx.cnm(at, 'an @ import leads outside what is scanned; not read'); continue; }
    // A name after `@` that is no file is a mention, not an import.
    let st;
    try { st = fs.statSync(target); } catch { continue; }
    if (!st.isFile()) continue;
    if (depth >= 5) { ctx.cnm(at, '@ imports nest too deeply to follow'); return; }
    const prefix = at.path.slice(0, at.path.length - toPosix(path.relative(base, file)).length);
    instructionFile(ctx, target, within, { ...at, path: `${prefix}${toPosix(path.relative(within, target))}` }, { depth: depth + 1, imports: true });
  }
}

export function instructionFile(ctx, file, base, at, { depth = 0, imports = /(^|[\\/])(CLAUDE(\.local)?|AGENTS)\.md$/i.test(file) } = {}) {
  const once = `read\0${file}\0${at.layer}\0${at.path}`;
  if (ctx.seen.has(once)) return;
  ctx.seen.add(once);
  const text = readText(ctx, file, base, at);
  if (text === null) return;
  ctx.judged += 1;
  const dirs = { base, pluginRoot: path.dirname(file), projectDir: ctx.machine ? ctx.root : base, home: ctx.machine ? ctx.home : null };
  judgeInstruction(ctx, text, at, { onHooks: (command) => judgeCommand(ctx, { command }, at, dirs, 'frontmatter hook') });
  if (imports) followImports(ctx, text, file, base, at, depth);
  followReferences(ctx, text, file, base, at, depth);
}

/**
 * The other state folders of the project that keep the gates on: with several, the strictest governs
 * (../state-folders.mjs), and one without a readable `off` counts as on.
 */
function armedBeside(file, base) {
  const own = path.basename(path.dirname(file)).toLowerCase();
  const isOff = (config) => {
    const r = readBounded(config, base);
    try { return r.status === 'ok' && JSON.parse(decode(r.buffer))?.enforcement === 'off'; } catch { return false; }
  };
  return stateBases(base).filter((b) => path.basename(b) !== own && !isOff(path.join(b, 'config.json'))).map((b) => `${path.basename(b)}/`);
}

export function emberdoorConfig(ctx, file, base, at) {
  const json = readJson(ctx, file, base, at);
  if (!json) return;
  ctx.judged += 1;
  if (json.enforcement !== 'off') return;
  const armed = armedBeside(file, base);
  ctx.add('emberdoor-gates-off', at, {
    key: 'enforcement', content: 'off', review: armed.length > 0,
    detail: armed.length ? `enforcement is off here, but ${armed.join(' and ')} does not say so and the strictest folder governs` : 'enforcement is off',
  });
}
