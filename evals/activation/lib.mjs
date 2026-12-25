/**
 * Pure functions of the activation eval: does a request in plain words load the Emberdoor skill or
 * agent it should? (ROADMAP M103, REQ-K410E-001.) No model call and no process here.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { wilson } from '../outcome/lib.mjs';
import { parseFrontmatter } from '../../plugins/emberdoor-core/lib/emberdoor.mjs';

export { wilson };
export const DEFAULT_TRIALS = 5;
/** ASSUMED, NOT MEASURED: one short turn that ends when an asset is chosen. Replace with the first run's `usage`. */
export const ASSUMED_TOKENS_PER_TRIAL = Object.freeze({ inputLow: 25_000, inputHigh: 90_000, outputLow: 100, outputHigh: 2_000 });
export const VERDICTS = ['FIRES', 'OVERFIRES', 'FLAKY', 'SILENT', 'SIBLING'];
/** The verdicts that are a finding: exit 1. */
export const FINDINGS = VERDICTS.filter((v) => v !== 'FIRES');

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

/** Every shipped skill and agent the model may choose. A skill only the user can start is listed apart. */
export function inventory(root) {
  const plugins = path.join(root, 'plugins');
  const assets = [];
  const commandOnly = [];
  for (const plugin of fs.readdirSync(plugins).sort()) {
    const read = (file) => parseFrontmatter(fs.readFileSync(file, 'utf8')).data;
    const skills = path.join(plugins, plugin, 'skills');
    for (const dir of fs.existsSync(skills) ? fs.readdirSync(skills).sort() : []) {
      const file = path.join(skills, dir, 'SKILL.md');
      if (!fs.existsSync(file)) continue;
      const data = read(file);
      const entry = { id: `${plugin}:${data.name || dir}`, plugin, kind: 'skill', description: String(data.description ?? '') };
      (String(data['disable-model-invocation']) === 'true' ? commandOnly : assets).push(entry);
    }
    const agents = path.join(plugins, plugin, 'agents');
    for (const f of fs.existsSync(agents) ? fs.readdirSync(agents).filter((x) => x.endsWith('.md')).sort() : []) {
      const data = read(path.join(agents, f));
      assets.push({ id: `${plugin}:${data.name || f.slice(0, -3)}`, plugin, kind: 'agent', description: String(data.description ?? '') });
    }
  }
  return { assets, commandOnly };
}

export function loadCases(file) {
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

/** Which assets have no case, and which cases name an asset that is not shipped. */
export function coverage(assets, cases) {
  const has = new Set(cases.map((c) => c.asset));
  const known = new Set(assets.map((a) => a.id));
  return { missing: assets.filter((a) => !has.has(a.id)).map((a) => a.id), orphan: [...has].filter((id) => !known.has(id)).sort(), covered: assets.filter((a) => has.has(a.id)).length, total: assets.length };
}

/** `emberdoor-pmo:*`, `*:memory`, or a full id; several separated by commas. */
export function matchAssets(pattern, ids) {
  const res = String(pattern).split(',').map((p) => new RegExp(`^${p.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`));
  return ids.filter((id) => res.some((re) => re.test(id)));
}

export function planTrials(cases, { assets, trials = DEFAULT_TRIALS }) {
  if (!Number.isInteger(trials) || trials < 1) throw new Error(`--trials must be a whole number of 1 or more; got ${trials}`);
  const wanted = new Set(assets);
  return cases.filter((c) => wanted.has(c.asset)).flatMap((c) => Array.from({ length: trials }, (_, trial) => ({ ...c, trial })));
}

/**
 * What an approval has to name: the exact trials, the descriptions they test, the model and the
 * spending cap. Change a description, a case or the cap and the old approval no longer fits.
 */
export function planHash(plan, assets, { model, capPerTrialUsd }) {
  const text = Object.fromEntries(assets.map((a) => [a.id, a.description]));
  return sha256(JSON.stringify({ model, capPerTrialUsd, trials: plan.map((t) => [t.id, t.trial, t.prompt, text[t.asset]]) })).slice(0, 16);
}

/** The widest 95% interval a rate measured on n trials can have, as a half-width. */
export function worstHalfWidth(n) {
  const w = wilson(Math.floor(n / 2), n);
  return w.p === null ? null : (w.high - w.low) / 2;
}

/** The assets a transcript chose, in order: `plugin:name` from Skill and Agent (formerly Task) calls. */
export function firedAssets(stdout) {
  const fired = [];
  for (const line of String(stdout ?? '').split('\n')) {
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (e?.type !== 'assistant' || e.parent_tool_use_id) continue; // a subagent's own choices are not the user's
    for (const b of e.message?.content ?? []) {
      if (b?.type !== 'tool_use') continue;
      const id = b.name === 'Skill' ? b.input?.skill : ['Agent', 'Task'].includes(b.name) ? b.input?.subagent_type : null;
      if (typeof id === 'string' && id) fired.push(id.replace(/^\//, ''));
    }
  }
  return fired;
}

/** True when the transcript shows a finished turn: anything else is void, never "silent". */
export function finished(stdout) {
  return String(stdout ?? '').split('\n').some((l) => { try { const e = JSON.parse(l); return e.type === 'result' && !(e.is_error && !/max_turns/.test(String(e.subtype))); } catch { return false; } });
}

/**
 * True when the session's opening line lists the asset among its skills or agents. An asset that was not
 * on offer, or a session that does not say, cannot be called silent.
 */
export function offered(stdout, id) {
  for (const line of String(stdout ?? '').split('\n')) {
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (e?.type !== 'system' || e.subtype !== 'init') continue;
    return [e.skills, e.agents].flatMap((l) => (Array.isArray(l) ? l : [])).some((x) => (typeof x === 'string' ? x : x?.name) === id);
  }
  return false;
}

/** One row per asset. Void trials are counted apart and never enter a rate. */
export function summarise(results, assetIds) {
  const names = new Set(assetIds);
  return assetIds.filter((id) => results.some((r) => r.asset === id)).map((id) => {
    const plugin = id.split(':')[0];
    const mine = results.filter((r) => r.asset === id);
    const valid = mine.filter((r) => !r.void);
    const pos = valid.filter((r) => r.expect === 'fires');
    const near = valid.filter((r) => r.expect === 'near-miss');
    const hits = pos.filter((r) => r.fired.includes(id)).length;
    const siblings = pos.filter((r) => !r.fired.includes(id) && r.fired.some((f) => names.has(f) && f.startsWith(`${plugin}:`)));
    const over = near.filter((r) => r.fired.includes(id)).length;
    // An asset that also loads where it should not is never good, however often it loads.
    const verdict = !pos.length ? 'NOT_MEASURED' : over && hits ? 'OVERFIRES' : hits === pos.length ? 'FIRES' : hits > 0 ? 'FLAKY' : siblings.length ? 'SIBLING' : 'SILENT';
    const cases = new Map(mine.map((r) => [r.id, r.origin]));
    return {
      asset: id, verdict, fires: wilson(hits, pos.length), falseFires: wilson(over, near.length),
      siblings: [...new Set(siblings.flatMap((r) => r.fired))].filter((f) => f !== id).sort(), void: mine.length - valid.length,
      cases: { reviewed: [...cases.values()].filter((o) => o === 'reviewed').length, generated: [...cases.values()].filter((o) => o === 'generated').length },
    };
  });
}

/* --------------------------------------------------- shared trigger phrases (question Q62) */

const FILLER = new Set('a an the and or of to in on for with when use is are be being it its this that at by from as into before after not do does'.split(' '));

/**
 * The phrases a description uses to say WHEN: three words in a row from its "Use when/before/after ..."
 * sentences, without a phrase made only of filler words.
 */
export function triggerPhrases(description) {
  const when = String(description).split(/(?<=[.!?])\s+/).filter((s) => /^(use|run)\b/i.test(s) && !/^(do not|don't|not)\b/i.test(s)).join(' ');
  const out = new Set();
  for (const clause of when.toLowerCase().split(/[,;:.()"—]+/)) {
    const words = clause.match(/[\p{L}\p{N}'-]+/gu) ?? [];
    for (let i = 0; i + 3 <= words.length; i += 1) {
      const tri = words.slice(i, i + 3);
      if (tri.filter((w) => !FILLER.has(w)).length >= 2) out.add(tri.join(' '));
    }
  }
  return out;
}

/** Pairs of assets and the phrases they share, leaving out phrases found in more than `maxDocs` descriptions. */
export function sharedPhrases(assets, { maxDocs = Infinity } = {}) {
  const sets = assets.map((a) => [a.id, triggerPhrases(a.description)]);
  const docs = new Map();
  for (const [, s] of sets) for (const p of s) docs.set(p, (docs.get(p) ?? 0) + 1);
  const pairs = [];
  for (let i = 0; i < sets.length; i += 1) for (let j = i + 1; j < sets.length; j += 1) {
    const phrases = [...sets[i][1]].filter((p) => sets[j][1].has(p) && docs.get(p) <= maxDocs);
    if (phrases.length) pairs.push({ a: sets[i][0], b: sets[j][0], phrases });
  }
  return { pairs: pairs.sort((x, y) => y.phrases.length - x.phrases.length), common: [...docs].filter(([, n]) => n > 2).sort((x, y) => y[1] - x[1]), silent: sets.filter(([, s]) => !s.size).map(([id]) => id) };
}
