/**
 * The "industry" block of config.json (REQ-CONS-IND-028). Two of its settings are read by gates, so a typo in
 * one must not switch off another: what is valid is kept, what is not is named (`salvage`).
 */
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const strings = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x.trim() !== '');
const number = (v) => typeof v === 'number' && Number.isInteger(v) && v > 0;
const ACTUATION = ['ask', 'deny'];
const RULES = {
  packs: [(v) => strings(v) && v.every((x) => /^[a-z0-9][a-z0-9-]*$/.test(x)), 'a list of pack ids'],
  actuation: [(v) => ACTUATION.includes(v), '"ask" or "deny"; "allow" is not a value: a command that can move a machine is never silent'],
  actuationCommands: [strings, 'a list of command names or phrases of yours that also reach a machine'],
  protectedDataPaths: [strings, 'a list of folders or globs'],
  claimScanPaths: [strings, 'a list of globs'],
  lensMaxTokens: [number, 'a whole number above 0'], freshnessDays: [number, 'a whole number above 0'],
  scale: [(v) => ['solo', 'sme', 'enterprise'].includes(v), 'solo, sme or enterprise'],
  healthcare: [(v) => isObject(v) && Object.entries(v).every(([k, x]) => ({ healthFieldNames: strings, validatorCommand: (y) => typeof y === 'string' && y.trim() !== '', fixturePaths: strings })[k]?.(x) === true), '{ "healthFieldNames": [...], "fixturePaths": [...], "validatorCommand": "..." }'],
};
export const INDUSTRY_EXPECTED = `an object with ${Object.entries(RULES).map(([k, [, text]]) => `"${k}" (${text})`).join(', ')}`;
export const validIndustry = (v) => isObject(v) && Object.entries(v).every(([k, x]) => k.startsWith('_') || RULES[k]?.[0](x) === true);

/** The valid part of a block that is not valid as a whole. One path written as a string is still protected. */
export function salvageIndustry(v) {
  if (!isObject(v)) return undefined;
  const one = (x) => (typeof x === 'string' && x.trim() ? [x] : Array.isArray(x) ? x.filter((y) => typeof y === 'string' && y.trim()) : undefined);
  const kept = Object.entries(v).filter(([k, x]) => RULES[k]?.[0](x) === true);
  const lists = ['protectedDataPaths', 'actuationCommands'].map((k) => [k, one(v[k])]).filter(([, x]) => x?.length);
  return Object.fromEntries([...kept, ...lists]);
}

const union = (cfgs, key) => [...new Set(cfgs.flatMap((c) => (Array.isArray(c.industry?.[key]) ? c.industry[key] : [])))];
/** Several configurations for one place: every protected path and command counts, and one "deny" is enough. */
export function strictestIndustry(cfgs) {
  const named = cfgs.map((c) => c.industry).filter(isObject);
  if (!named.length) return undefined;
  const lists = ['packs', 'protectedDataPaths', 'actuationCommands'].map((k) => [k, union(cfgs, k)]).filter(([, v]) => v.length);
  return { ...named[0], ...Object.fromEntries(lists), actuation: named.some((n) => n.actuation === 'deny') ? 'deny' : 'ask' };
}
