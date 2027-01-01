/**
 * Read a saved copy of MITRE ATT&CK in STIX 2.1, as published in https://github.com/mitre-attack/attack-stix-data.
 * The user downloads it, this file never does. Nothing of it is shipped with the plugin.
 *
 *   readAttack(bytes)            { version, modified, byId: Map, tactics: Set } or { error }
 *   judgeTag(tag, snapshots)     null when the tag names something current, or { rule, message }
 */

const TYPES = new Map([
  ['attack-pattern', 'technique'], ['x-mitre-tactic', 'tactic'], ['intrusion-set', 'group'], ['campaign', 'campaign'], ['malware', 'software'], ['tool', 'software'],
  ['course-of-action', 'mitigation'], ['x-mitre-data-source', 'data source'], ['x-mitre-asset', 'asset'],
]);
const ID = /^(ta|ds|t|g|s|m|a|c)(\d{4})(\.\d{3})?$/;

const idOf = (o) => (o.external_references ?? []).find((r) => /^mitre-(ics-|mobile-)?attack$/.test(r?.source_name))?.external_id;

export function readAttack(bytes) {
  let doc;
  try { doc = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch (e) { return { error: `it cannot be read as JSON (${e.message})` }; }
  if (doc?.type !== 'bundle' || !Array.isArray(doc.objects)) return { error: 'it is not a STIX bundle' };
  const release = doc.objects.find((o) => o?.type === 'x-mitre-collection');
  if (!release?.x_mitre_version) return { error: 'it does not say which release of ATT&CK it is' };
  const ref = new Map();
  const byId = new Map();
  const tactics = new Set();
  for (const o of doc.objects.filter((x) => TYPES.has(x?.type))) {
    const id = idOf(o);
    if (!id) continue;
    const gone = o.revoked === true ? 'revoked' : o.x_mitre_deprecated === true ? 'deprecated' : null;
    ref.set(o.id, id);
    // The same id can stand on a withdrawn object and on a current one: the current one speaks.
    if (!byId.has(id) || byId.get(id).gone) byId.set(id, { kind: TYPES.get(o.type), name: o.name, gone });
    if (o.type === 'x-mitre-tactic' && !gone && o.x_mitre_shortname) tactics.add(o.x_mitre_shortname);
  }
  if (![...byId.values()].some((x) => x.kind === 'technique')) return { error: 'it holds no technique' };
  for (const o of doc.objects) {
    const from = o?.type === 'relationship' && o.relationship_type === 'revoked-by' ? byId.get(ref.get(o.source_ref)) : null;
    if (from?.gone) from.now = ref.get(o.target_ref);
  }
  return { version: String(release.x_mitre_version), modified: String(release.modified ?? '').slice(0, 10), byId, tactics };
}

export function judgeTag(tag, snapshots) {
  const name = tag.slice('attack.'.length);
  const where = `the saved copy (${snapshots.map((s) => `${s.domain} ${s.version}`).join(', ')})`;
  const id = ID.exec(name);
  if (!id) {
    // Older rules write initial_access: the specification uses the hyphen.
    return snapshots.some((s) => s.tactics.has(name.replaceAll('_', '-'))) ? null : { rule: 'attack-unknown', message: `${tag} is not a tactic in ${where}` };
  }
  const key = name.toUpperCase();
  const found = snapshots.map((s) => s.byId.get(key)).filter(Boolean);
  if (!found.length) return { rule: 'attack-unknown', message: `${tag} is not in ${where}` };
  if (found.some((f) => !f.gone)) return null;
  return { rule: 'attack-withdrawn', message: `${tag} (${found[0].name}) is ${found[0].gone} in ${where}${found[0].now ? `, replaced by ${found[0].now}` : ''}` };
}
