/**
 * A new edition gets its own pack beside the old one, with ids of its own, and a signal goes to who owns the standard.
 * The controls are copied as a start: nobody has read the new text, and every copied control says so. The old pack stays,
 * because the results and exceptions of a project name its ids. Node standard library only.
 */
const LIMIT = 300;
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The pack of the new edition, made from the pack on disk. */
export function packOfNewEdition(doc, { from, to, reference, published, on, source }) {
  const old = doc.pack;
  const renamed = (id) => { const next = id.replace(`-${from}-`, `-${to}-`); if (next === id) throw new Error(`${id} does not carry the edition ${from}, so the new one cannot get an id of its own`); return next; };
  return {
    ...doc,
    pack: {
      ...old, id: `${old.id}-${to}`, name: `${reference}: a start, not read`, edition: to, lastReviewed: null, watch: undefined,
      scope: `Published on ${published}. The controls are copied from the pack ${old.id} of the edition ${from}, and nobody has read them against ${reference}. The pack ${old.id} stays until each adopter has moved. How long the publisher gives for that is not known here: ask the certification body.`,
      sources: [{ instrument: `${reference}: title, edition and stage in ISO Open Data`, url: source, checkedOn: on }],
    },
    controls: doc.controls.map(({ checks, mapsTo, ...c }) => ({
      ...c, controlId: renamed(c.controlId), edition: to, unverifiedCitation: true,
      instrument: c.instrument.replaceAll(from, to),
      requirement: `Not read against the edition ${to}. Copied from the edition ${from}: ${c.requirement}`,
      ...(checks ? { checks } : {}),
    })),
  };
}

/** One signal.v1 for the owner of the row. */
export function signalOf(row, { reference, published, source }) {
  return {
    schema: 'signal.v1', producedBy: 'edition-watch.signals', id: `edition-${slug(reference)}`, domain: 'standards', suggestedOwner: slug(row.owner.value),
    claim: `${reference} was published on ${published}; the catalogue holds ${row.number}:${row.edition.value}.`.slice(0, LIMIT),
    basis: 'observed', evidence: [{ kind: 'url', ref: source, excerpt: reference }],
    asksFor: `Did you adopt ${row.number}, and by when do you move to the new edition?`.slice(0, LIMIT), urgency: 'informational',
    trigger: 'The scheduled reading of the catalogue of standards',
  };
}
