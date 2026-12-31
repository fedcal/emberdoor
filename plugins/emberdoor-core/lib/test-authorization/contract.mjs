/**
 * One row of the register test-authorisations as the contract test-authorization.v1 (ROADMAP 4.6). A row covers a test only when the
 * document made from it satisfies the contract, so the register can never ask for less than the contract does.
 *
 *   authorizationOf(row)               the test-authorization.v1 of a row
 *   contractProblems(row, kernel)      [{ rule, message }], empty when it satisfies the contract
 */
const place = (evidence) => (typeof evidence === 'object' && evidence !== null ? evidence.path : evidence);
const given = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export const authorizationOf = (row) => given({
  schema: 'test-authorization.v1', producedBy: 'emberdoor-core:register:test-authorisations', authorizationId: row.id, client: row.client,
  authorizer: given({ name: row.authoriser, role: row.authoriserRole }), signedDocument: row.document, signedOn: row.signedOn,
  window: given({ start: row.validFrom, end: row.validTo, timeZone: row.timeZone, allowedHours: row.allowedHours, allowedDays: row.allowedDays }),
  inScope: row.inScope, exclude: row.outOfScope ?? [],
  addresses: row.addresses?.length ? given({ pairs: row.addresses, confirmedBy: row.addressesConfirmedBy, reply: place(row.addressesReply) }) : undefined,
  allowedActivities: row.allowedActivities, prohibited: row.prohibited, haltingCriteria: row.haltingCriteria,
  contacts: [['owner', row.ownerContact, row.ownerReach], ['emergency', row.emergencyContact, row.emergencyReach], ['tester', row.testerContact, row.testerReach]]
    .map(([role, name, reach]) => given({ role, name, reach })),
  testers: row.testers, thirdPartyNotices: row.hosting === 'own' ? [] : [given({ party: row.provider, notice: place(row.providerNotice) })],
  dataHandling: row.dataHandling, state: row.state, withdrawnOn: row.withdrawnOn,
});

export const contractProblems = (row, kernel) => kernel.contractErrors('test-authorization.v1', authorizationOf(row))
  .map((e) => ({ rule: 'contract-not-met', message: `the permission does not satisfy test-authorization.v1 at ${e}` }));
