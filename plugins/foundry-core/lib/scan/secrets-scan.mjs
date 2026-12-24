/** Credential literals in a text, by detector (lib/secrets.mjs, shared with the write gate). */
import { SECRETS, DOCUMENTED_EXAMPLES } from '../secrets.mjs';
import { lineAt } from './content.mjs';

export function scanSecrets(ctx, text, at) {
  for (const s of SECRETS) {
    const re = new RegExp(s.re.source, `${s.re.flags.replace('g', '')}g`);
    let n = 0;
    for (let m = re.exec(text); m && n < 20; m = re.exec(text)) {
      if (DOCUMENTED_EXAMPLES.some((x) => m[0].includes(x))) continue;
      n += 1;
      // The key names the detector and the occurrence, never the value.
      ctx.add('secret-literal', at, { line: lineAt(text, m.index), key: `${s.id}#${n}`, detail: s.label });
    }
  }
}

const SECRET_NAME = /(?:^|_)(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|ACCESS_KEY|PRIVATE_KEY|CREDENTIALS?)$/i;

/** A variable whose name says it is a credential and whose value is written out. Names only. */
export function scanEnvValues(ctx, env, at, owner) {
  if (!env || typeof env !== 'object') return;
  for (const [name, value] of Object.entries(env)) {
    if (!SECRET_NAME.test(name) || typeof value !== 'string') continue;
    if (value.length < 8 || value.includes('${') || value.startsWith('$') || /^(true|false|\d+)$/.test(value)) continue;
    ctx.add('secret-literal', at, { key: `env:${owner}:${name}`, detail: `variable ${/^\w{1,60}$/.test(name) ? name : '(name)'} of ${owner} holds a literal value` });
  }
}
