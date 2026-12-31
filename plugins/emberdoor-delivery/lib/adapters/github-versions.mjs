/**
 * Which published version of Emberdoor a commit is. It asks the public repository, with no credential at all.
 *
 *   createVersions({ repository, client }).at(commit) -> { status: 'ok', version: 'v1.2.3' | null } or { status, reason }
 *
 * A tag is not enough: anybody who may push makes one, and a draft or a trial version is not for use. So the release of the
 * tag is asked for as well (https://docs.github.com/en/rest/releases/releases and /en/rest/repos/repos, "List repository tags").
 */
import { say } from '../messages.mjs';

const PER_PAGE = 100;
const PAGES = 10;
const VERSION = /^v\d+\.\d+\.\d+$/;
const strange = { status: 'could-not-measure', reason: say('answer-shape', { platform: 'GitHub' }) };

export function createVersions({ repository, client }) {
  /** The version tags on that commit. */
  async function tagsOn(commit) {
    const found = [];
    for (let page = 1; page <= PAGES; page += 1) {
      const r = await client.request('version.read', `/repos/${repository}/tags?per_page=${PER_PAGE}&page=${page}`);
      if (r.status === 'not-found') return { status: 'could-not-measure', reason: say('repository-not-found') };
      if (r.status !== 'ok') return r;
      if (!Array.isArray(r.data)) return strange;
      found.push(...r.data.filter((t) => t?.commit?.sha === commit && VERSION.test(t?.name)).map((t) => t.name));
      if (r.data.length < PER_PAGE) break;
    }
    return { status: 'ok', found };
  }
  return {
    async at(commit) {
      const tags = await tagsOn(commit);
      if (tags.status !== 'ok') return tags;
      for (const tag of tags.found) {
        const r = await client.request('version.read', `/repos/${repository}/releases/tags/${tag}`);
        if (r.status === 'not-found') continue;
        if (r.status !== 'ok') return r;
        if (r.data?.tag_name !== tag) return strange;
        if (r.data.draft === false && r.data.prerelease === false) return { status: 'ok', version: tag };
      }
      return { status: 'ok', version: null };
    },
  };
}
