/**
 * A control of a standard that is sold must say that the check is ours: the text was not read, or may not be repeated
 * (docs/adr/XXXX-limit-the-text-of-standards.md). It holds for every pack of every plugin. Node standard library only.
 */
/** The plugins that ship packs of controls. */
export const PACK_PLUGINS = ['emberdoor-standards', 'emberdoor-legal', 'emberdoor-tax'];
/** At the beginning only: WCAG names an ISO number too, and its text is free. */
const SOLD = /^(?:ISO|IEC|CIS|PCI|SOC [123]|AICPA|COBIT|ITIL|COSO)\b/;
const OURS = /\b(?:our own check|in our words)\b/i;

/** What is wrong in a Map of pack id to pack. */
export const notOurs = (packs) => [...packs].flatMap(([id, p]) => p.controls
  .filter((c) => SOLD.test(c.instrument ?? '') && c.unverifiedCitation !== true && !OURS.test(c.requirement ?? ''))
  .map((c) => `${id}, ${c.controlId}: its standard is sold, so it needs "unverifiedCitation", or a requirement that says it is in our own words`));
