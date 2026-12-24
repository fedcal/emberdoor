/** Credential literals in a text, by detector (lib/secrets.mjs, shared with the write gate). */
import { SECRETS, DOCUMENTED_EXAMPLES } from '../secrets.mjs';

const PIECE = 2_000;
const OVERLAP = 500;

/** Lines cut into overlapping pieces: some detectors are quadratic on a long hostile line. */
function* pieces(text) {
  let number = 0;
  for (const line of text.split('\n')) {
    number += 1;
    for (let i = 0; i === 0 || i < line.length - OVERLAP; i += PIECE - OVERLAP) yield [number, i, line.slice(i, i + PIECE)];
  }
}

/** `numbered: false` for a string that is not a file, where a line number would mislead. */
export function scanSecrets(ctx, text, at, { numbered = true } = {}) {
  const detectors = SECRETS.map((s) => ({ ...s, re: new RegExp(s.re.source, `${s.re.flags.replace('g', '')}g`), seen: new Set() }));
  for (const [line, offset, piece] of pieces(text)) {
    for (const s of detectors) {
      s.re.lastIndex = 0;
      for (let m = s.re.exec(piece); m && s.seen.size < 20; m = s.re.exec(piece)) {
        const where = `${line}:${offset + m.index}`;
        if (s.seen.has(where) || DOCUMENTED_EXAMPLES.some((x) => m[0].includes(x))) continue;
        s.seen.add(where);
        // The key names the detector and the occurrence, never the value.
        ctx.add('secret-literal', at, { line: numbered ? line : null, key: `${s.id}#${s.seen.size}`, detail: s.label });
      }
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
