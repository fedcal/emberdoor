#!/usr/bin/env node
// Does each customer field have one system of record and, when personal, a way to delete it?
//
//   node check-data-map.mjs [--map marketing/customer-data-map.json] --catalogue <connectors.json> [--root <project>]
//
// { "tools": [ { "id", "fields": [ { "name", "systemOfRecord": true, "sync", "personal", "consentField",
// "deletion": "<connector tool, or a manual step>", "owner" } ] } ] }
// The catalogue is { "connectors": [ { "id" } ] }: every tool it lists must be in the map.
import { check, isText } from '../lib/inputs.mjs';

// Words that say there is no way to delete.
const NO_PATH = /^\s*(none|no|n\/?a|not available|nessuno|no path|tbd|todo|-|\?)\s*\.?\s*$/i;

check(import.meta.url, {
  title: 'customer data map',
  values: ['map', 'catalogue'],
  notCovered: 'the lawful basis of any field: hand the map to privacy-engineer. No tool is signed in to.',
}, ({ args, json, found, missing }) => {
  const name = args.map ?? 'marketing/customer-data-map.json';
  const map = json(name);
  if (!map) return;
  if (!Array.isArray(map.tools) || !map.tools.length) { missing(name, 'has no "tools"'); return; }
  const records = new Map();
  for (const t of map.tools) {
    for (const f of t?.fields ?? []) {
      if (typeof f?.personal !== 'boolean' || typeof f.systemOfRecord !== 'boolean') { found(`${t.id}.${f?.name}`, 'say "personal" and "systemOfRecord" as true or false'); continue; }
      if (f.personal && (!isText(f.deletion) || NO_PATH.test(f.deletion))) found(`${t.id}.${f.name}`, 'personal data with no deletion path');
      if (f.personal && /manual/i.test(f.deletion ?? '') && !isText(f.owner)) found(`${t.id}.${f.name}`, 'a manual deletion step needs an owner');
      if (f.systemOfRecord) records.set(f.name, [...(records.get(f.name) ?? []), t.id]);
    }
  }
  for (const [field, tools] of records) if (tools.length > 1) found(field, `has ${tools.length} systems of record: ${tools.join(', ')}`);
  if (!args.catalogue) { missing('--catalogue', 'without a connector catalogue a tool left out of the map is not seen'); return; }
  const catalogue = json(args.catalogue);
  if (!catalogue) return;
  if (!Array.isArray(catalogue.connectors) || !catalogue.connectors.length) { missing(args.catalogue, 'has no "connectors" list'); return; }
  const listed = new Set(map.tools.map((t) => t?.id));
  for (const c of catalogue.connectors) if (!listed.has(c?.id)) found(c?.id, 'is in the connector catalogue and not in the map');
});
