/** The project of test/delivery.fixture.json as test/remote.fixture.json read it: with the names its environments have on the platform. */
import { readFileSync } from 'node:fs';

const FILE = JSON.parse(readFileSync(new URL('./delivery.fixture.json', import.meta.url), 'utf8'));
const THERE = Object.freeze({ collaudo: 'Collaudo clienti', produzione: 'production' });

/** The text of the file. `forge` replaces what it says of the platform, and `names` what some environments are called there. */
export function deliveryText({ forge = {}, names = {} } = {}) {
  const there = { ...THERE, ...names };
  return JSON.stringify({ ...FILE, forge: { ...FILE.forge, ...forge }, environments: FILE.environments.map((one) => ({ ...one, forgeEnvironment: there[one.id] ?? one.id })) });
}

/** The ways in which the file can say something else than what was read. `null` is a file that is not there. */
export const CHANGED = Object.freeze({
  'another environment there': deliveryText({ names: { produzione: 'production-eu' } }),
  'another repository': deliveryText({ forge: { repository: 'acme/another' } }),
  'another platform': deliveryText({ forge: { provider: 'gitlab' } }),
  'no file': null,
});
