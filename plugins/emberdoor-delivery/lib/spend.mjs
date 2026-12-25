/**
 * What stands between a command and the user's money (REQ-DELIV-066). Node standard library only.
 *
 * No command of this version starts a model or paid CI time. This is the only way a later one may:
 *
 *   startModel({ root, kernel, tenant, what, model, prompt, confirm, out, env, claude }) -> { exitCode }
 *   confirmPaidCi({ tenant, what, confirm, out }) -> { exitCode }
 *
 * `confirm` asks a person and resolves to true or false; it is null when there is nobody to ask.
 * The caller decides that from its own terminal. There is no option that skips the question or the
 * limit, and nothing here adds a permission to the run that is started (fact-0025).
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { clean } from './text.mjs';

const PRICE_FILES = ['.emberdoor/economics/pricing.json', 'pricing.json'];
const amount = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);

/** The user's own price for `model`, or null: a missing, undated or zero price is not a price. */
export function readPrice(root, model) {
  for (const rel of PRICE_FILES) {
    let data;
    try { data = JSON.parse(fs.readFileSync(path.join(root, ...rel.split('/')), 'utf8')); } catch { continue; }
    const entry = data?.models && Object.hasOwn(data.models, model) ? data.models[model] : null;
    const input = amount(entry?.inputPerMTok);
    const output = amount(entry?.outputPerMTok);
    if (!input || !output || !/^\d{4}-\d\d-\d\d$/.test(data.asOf ?? '') || typeof data.currency !== 'string') return null;
    return { input, output, currency: clean(data.currency, 10), asOf: data.asOf, file: rel };
  }
  return null;
}

/** Ask, or apply the rule for a run with nobody to ask. */
async function permitted({ confirm, allowedAlone, whyNot, out }) {
  if (!confirm) {
    if (!allowedAlone) out(whyNot);
    return allowedAlone;
  }
  const yes = (await confirm('Go on?')) === true;
  if (!yes) out('Not started.');
  return yes;
}

/** The names of variables the tenant file uses for credentials: a model run gets none of them. */
const credentialNames = (t) => new Set([
  ...Object.values(t.tracker?.credentials ?? {}), ...Object.values(t.forge?.credentials ?? {}),
  ...t.environments.flatMap((e) => e.credentials ?? []),
]);

export async function startModel({ root, kernel, tenant, what, model, prompt, confirm = null, out, env = process.env, claude = { command: 'claude', before: [] } }) {
  const limit = tenant.limits?.modelUsdPerRun;
  const price = readPrice(root, model);
  out(`This will start Claude Code on your account: ${clean(what)} (model ${clean(model)}).`);
  out(price
    ? `Price: ${price.input} ${price.currency} per million input tokens, ${price.output} ${price.currency} per million output tokens (${price.file}, as of ${price.asOf}).`
    : 'Price: price unknown. Write it in .emberdoor/economics/pricing.json, with the date you read it.');
  out(limit === undefined
    ? 'No limit: limits.modelUsdPerRun is not set in the tenant file.'
    : `Limit: ${limit} USD, kept by Claude Code. It is an estimate and not the bill, and the spend can pass it.`);
  const go = await permitted({
    confirm, out, allowedAlone: limit !== undefined, whyNot: 'Not started: there is nobody to ask and no limits.modelUsdPerRun.',
  });
  if (!go) return { exitCode: 1 };

  const flags = ['--model', model, ...(limit === undefined ? [] : ['--max-budget-usd', String(limit)])];
  const plan = kernel.planSpawn(claude.command, prompt, flags);
  const names = credentialNames(tenant);
  const childEnv = Object.fromEntries(Object.entries(env).filter(([k]) => !names.has(k)));
  return new Promise((resolve) => {
    const child = spawn(plan.command, [...claude.before, ...plan.args], {
      cwd: root, env: childEnv, stdio: [plan.stdin === null ? 'ignore' : 'pipe', 'inherit', 'inherit'], ...plan.options,
    });
    child.on('error', (err) => { out(`Claude Code could not be started (${err.code}).`); resolve({ exitCode: 2 }); });
    child.on('close', (code) => resolve({ exitCode: code === 0 ? 0 : 1 }));
    if (plan.stdin !== null) child.stdin.end(plan.stdin);
  });
}

export async function confirmPaidCi({ tenant, what, confirm = null, out }) {
  out(`This will use CI time on your account: ${clean(what)}. Emberdoor does not count minutes: price unknown.`);
  const go = await permitted({
    confirm, out, allowedAlone: tenant.limits?.confirmPaidCi === false,
    whyNot: 'Not started: there is nobody to ask, and limits.confirmPaidCi is not false.',
  });
  return { exitCode: go ? 0 : 1 };
}
