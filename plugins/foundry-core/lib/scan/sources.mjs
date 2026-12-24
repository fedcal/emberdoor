/** Reading one configuration or instruction file into the collectors, with its failures. */
import { readBounded } from './safe-fs.mjs';
import { judgeSettings } from './permissions.mjs';
import { judgeHooks, judgeHelpers } from './commands.mjs';
import { judgeMcp } from './mcp.mjs';
import { judgeMarketplaces } from './marketplaces.mjs';
import { judgeInstruction } from './instructions.mjs';
import { scanSecrets } from './secrets-scan.mjs';
import { LIMITS } from './limits.mjs';

/** A file whose shape breaks a rule is could-not-measure, never a crash or a pass. */
export function guarded(ctx, at, judge) {
  try { return judge(); } catch { ctx.cnm(at, 'could not be analysed'); return null; }
}

/** Text of a file, or null after recording why it is not there. */
export function readText(ctx, file, base, at, max = LIMITS.fileBytes) {
  const r = readBounded(file, base, max);
  if (r.status === 'ok') { ctx.layer(at.layer, at.path, 'read'); return r.buffer.toString('utf8').replace(/^\uFEFF/, ''); }
  if (r.status === 'absent') return null;
  if (r.status === 'escapes') ctx.add('link-escapes-tree', at, { key: at.path });
  ctx.layer(at.layer, at.path, 'could-not-measure');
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
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
    ctx.cnm(at, 'is not a JSON object');
  } catch {
    ctx.cnm(at, 'is not valid JSON');
  }
  return null;
}

export function settingsFile(ctx, file, base, at, dirs) {
  const settings = readJson(ctx, file, base, at);
  if (!settings) return null;
  const seen = judgeSettings(ctx, settings, at);
  judgeHooks(ctx, settings.hooks, at, dirs);
  judgeHelpers(ctx, settings, at, dirs);
  judgeMcp(ctx, settings.mcpServers, at);
  judgeMarketplaces(ctx, settings.extraKnownMarketplaces, at);
  ctx.settingsSeen.push({ ...seen, at });
  return settings;
}

export function mcpFile(ctx, file, base, at) {
  const json = readJson(ctx, file, base, at);
  if (json) judgeMcp(ctx, json.mcpServers ?? json, at);
}

export function instructionFile(ctx, file, base, at) {
  const text = readText(ctx, file, base, at);
  if (text !== null) judgeInstruction(ctx, text, at);
}

export function foundryConfig(ctx, file, base, at) {
  const json = readJson(ctx, file, base, at);
  if (json?.enforcement === 'off') ctx.add('foundry-gates-off', at, { key: 'enforcement', detail: 'enforcement is off' });
}
