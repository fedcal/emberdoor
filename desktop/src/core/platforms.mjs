/**
 * The platforms a project can use, as data. To add one: an entry here, and its texts in src/locales
 * (`config.tools.<platform>.<field>` and `.credential`). The form, its checks and what is saved follow
 * from the entry; no screen names a platform (test/unit/boundaries.test.mjs).
 *
 * `guides` names the integration guides that belong to an entry of another name, each with the site it is about.
 * `kind` is one of the kinds in KINDS, `hint` the key of a text. Every platform has a credential.
 */
const PLAIN_NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,'’&()_-]{0,79}$/u;

/** A channel is a name or an id, never an address: the address a message is posted to is itself a secret. */
export const KINDS = Object.freeze({
  address: {},
  'jira-key': { pattern: /^[A-Z][A-Z0-9_]{1,19}$/, code: 'jira-project' },
  'slack-channel': { pattern: /^(?:#?[\p{Ll}\p{N}][\p{Ll}\p{M}\p{N}_-]{0,79}|[CG][A-Z0-9]{8,11})$/u, code: 'channel', noAddress: true },
  channel: { pattern: PLAIN_NAME, code: 'channel', noAddress: true },
});

export const PLATFORMS = Object.freeze([
  { id: 'repository', guides: { github: 'github.com', gitlab: 'gitlab.com' }, fields: [{ id: 'url', kind: 'address' }] },
  { id: 'jira', fields: [{ id: 'site', kind: 'address' }, { id: 'project', kind: 'jira-key' }] },
  { id: 'slack', fields: [{ id: 'channel', kind: 'slack-channel' }] },
  { id: 'teams', fields: [{ id: 'channel', kind: 'channel', hint: 'config.tools.teams.hint' }] },
]);
