/**
 * The Claude Code version a test session reports. `emberdoor doctor` exits 2 when it cannot read
 * the version (M95 preflight), and a CI runner has neither AI_AGENT nor a `claude` on PATH, so a
 * test that is not about the preflight pins the variable a real session sets. The value is the
 * highest floor in data/runtime-support.json: every protection is active on it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'data', 'runtime-support.json'), 'utf8'));
const triple = (v) => v.split('.').map(Number);
const newest = data.protections.map((p) => p.floor).sort((a, b) => {
  const [x, y] = [triple(a), triple(b)];
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}).pop();

export const SUPPORTED_VERSION = newest;
export const SUPPORTED_AI_AGENT = `claude-code_${newest.replace(/\./g, '-')}_harness`;
