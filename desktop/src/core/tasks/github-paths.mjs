/**
 * What importing may ask GitHub: this file is the whole list. Every question is a GET, made with `argumentsFor` of
 * core/remote-paths.mjs, which can add no field, body or other method. Boards (Projects) have REST endpoints that are
 * read with GET too, so GraphQL, which is a POST, is not used.
 *
 * Checked on docs.github.com on 25 December 2026, API version 2026-03-10; not yet tried with a real account:
 *   rest/issues/issues      GET /repos/{owner}/{repo}/issues: state, since, per_page (at most 100), page; pull requests
 *                           are in the list and have `pull_request`
 *   rest/issues/comments    GET /repos/{owner}/{repo}/issues/{issue_number}/comments
 *   rest/projects/projects  GET /orgs/{org}/projectsV2, /users/{username}/projectsV2: per_page, after
 *   rest/projects/fields    GET .../projectsV2/{project_number}/fields
 *   rest/projects/items     GET .../projectsV2/{project_number}/items: fields, per_page, after
 *   rest/repos/repos        GET /repos/{owner}/{repo}: owner.login, owner.type
 *   rest/search/search      GET /search/issues: q, per_page; total_count, incomplete_results; 30 questions a minute
 *   search-github/searching-on-github/searching-issues-and-pull-requests   repo:, is:issue, is:open, updated:>=YYYY-MM-DD
 *   issues/planning-and-tracking-with-projects/.../filtering-projects   `repo:owner/name`, for `q` of the items of a board
 *   rest/users/users        GET /user: id, login
 *   rest/using-the-rest-api/using-pagination-in-the-rest-api   the Link header, rel="next"
 *   apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps  read:project, project, X-OAuth-Scopes
 *
 * A next page is never an address taken from an answer: only its cursor is, checked, and put into a path of this list.
 */
import { REPOSITORY } from '../delivery-file.mjs';

export const PER_PAGE = 100;
/** Of issues and items. When an answer is larger than the program is allowed to print, the next size down is asked for. */
export const SIZES = Object.freeze([50, 10, 1]);
const PLACE = /^([^/\n]+\/[^/\n]+)(?:\/projects\/([1-9][0-9]{0,8}))?$/;
const CURSOR = /^[A-Za-z0-9+/=_-]{1,512}$/;
export const LOGIN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,38}$/;

/** `owner/name`, or `owner/name/projects/3` for a board; null for anything else. */
export function placeOf(place) {
  const [, repository, board] = (typeof place === 'string' && PLACE.exec(place)) || [];
  if (!repository || !REPOSITORY.test(repository) || repository.includes('?')) return null;
  return { repository, board: board ? Number(board) : null };
}

const ownerPath = (type, owner) => `${type === 'Organization' ? 'orgs' : 'users'}/${owner}/projectsV2`;
const afterPart = ({ after }) => (after ? `&after=${encodeURIComponent(after)}` : '');

/** A cursor is `{ offset, size, since, after? }`: where a list was left, so that it can be read on from there. */
export function pathsOf(repository) {
  const at = `repos/${repository}`;
  return Object.freeze({
    repository: at,
    user: 'user',
    issue: (number) => `${at}/issues/${number}`,
    issues: (cursor, much) => {
      // Closed ones too, also with the usual choice: an issue that leaves a list by being closed would move the others up.
      const filter = much === 'recent' ? `state=all&since=${encodeURIComponent(cursor.since)}` : 'state=all';
      const page = cursor.after ? afterPart(cursor) : `&page=${Math.floor(cursor.offset / cursor.size) + 1}`;
      return `${at}/issues?${filter}&sort=created&direction=asc&per_page=${cursor.size}${page}`;
    },
    /** How many issues there are; with `since`, the open ones touched from that day on. */
    count: (name, since) => `search/issues?q=${encodeURIComponent(`repo:${name} is:issue${since ? ` is:open updated:>=${since.slice(0, 10)}` : ''}`)}&per_page=1`,
    /** One item of a board that is of the repository, if it has any. */
    holds: (type, owner, board, name) => `${ownerPath(type, owner)}/${board}/items?per_page=1&q=${encodeURIComponent(`repo:${name}`)}`,
    comments: (number, page) => `${at}/issues/${number}/comments?per_page=${PER_PAGE}&page=${page}`,
    boards: (type, owner, after = null) => `${ownerPath(type, owner)}?per_page=${PER_PAGE}${afterPart({ after })}`,
    fields: (type, owner, board) => `${ownerPath(type, owner)}/${board}/fields?per_page=${PER_PAGE}`,
    items: (type, owner, board, status, cursor) => `${ownerPath(type, owner)}/${board}/items?per_page=${cursor.size}${status ? `&fields=${status}` : ''}${afterPart(cursor)}`,
  });
}

/** The headers of what `gh api --include` printed, by their name in lower case. */
export function headersOf(printed) {
  const [head] = String(printed).split(/\r?\n\r?\n/);
  return Object.fromEntries(head.split(/\r?\n/).slice(1).map((line) => { const at = line.indexOf(':'); return [line.slice(0, at).trim().toLowerCase(), line.slice(at + 1).trim()]; }));
}

/** Whether the answer says that there is a next page, followed or not. */
export const hasNext = (link) => /;\s*rel="next"/.test(link ?? '');

/** The cursor of the next page, by the `Link` header; null when there is none that can be followed. */
export function cursorOf(link, cursor) {
  const [, address] = /<([^<>]*)>\s*;\s*rel="next"/.exec(link ?? '') ?? [];
  if (!address || !URL.canParse(address)) return null;
  const query = new URL(address).searchParams;
  const { offset, size, since } = cursor;
  const after = query.get('after');
  if (after !== null) return CURSOR.test(after) ? { offset, size, since, after } : null;
  return query.has('page') ? { offset: offset + size, size, since } : null;
}

/** Whether the token of `X-OAuth-Scopes` may read boards. Null without the header, as for a fine-grained token. */
export function scopesMayRead(header) {
  if (header === undefined) return null;
  return header.split(',').some((one) => ['project', 'read:project'].includes(one.trim()));
}
