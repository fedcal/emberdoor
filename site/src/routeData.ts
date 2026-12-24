import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { topicDirs, topicOf } from './lib/nav';

type Entry = { type: 'link'; href: string; isCurrent: boolean } | { type: 'group'; entries: Entry[] };

const BASE = '';
const REPO_EDIT = 'https://github.com/fedcal/emberdoor/edit/main/';

// Pages that a generator writes whole: "Edit page" opens the file a person can change.
// Key: content id without the language prefix (prefix match when it ends with "/").
const EDIT_SOURCE: Record<string, string> = {
  'project/changelog': 'CHANGELOG.md',
  'reference/authoring': 'AUTHORING.md',
  'reference/agents': 'site/scripts/gen-agents.mjs',
  'reference/skills': 'site/scripts/gen-skills.mjs',
  'reference/packs': 'site/scripts/gen-packs.mjs',
  'reference/profiles': 'site/scripts/gen-profiles.mjs',
  'reference/gates/': 'site/scripts/gates-prose.mjs',
  'reference/index': 'site/scripts/gen-reference-index.mjs',
  'plugins/index': 'site/scripts/gen-plugins-index.mjs',
};

const flatten = (entries: Entry[]): Entry[] =>
  entries.flatMap((e) => (e.type === 'group' ? flatten(e.entries) : [e]));

// A group belongs to a topic when most of its links sit under the topic's directories. The Project
// group links one page from start/ (the comparison), so "any link" would also match the Docs topic.
const belongsTo = (entries: Entry[], prefixes: string[]): boolean => {
  const links = flatten(entries).filter((e) => e.type === 'link') as Extract<Entry, { type: 'link' }>[];
  const inside = links.filter((e) => prefixes.some((p) => e.href.startsWith(p))).length;
  return inside * 2 > links.length;
};

// Starlight builds the header logo link as "/en", which the Pages host answers with a 301
// to "/en/". Link to the final URL so the first click costs no redirect.
export const onRequest = defineRouteMiddleware((context) => {
  const route = context.locals.starlightRoute;
  if (!route.siteTitleHref.endsWith('/')) route.siteTitleHref += '/';

  const lang = route.locale === 'it' ? 'it' : 'en';
  const topic = topicOf(route.id);

  // Edit link of a generated page points at its source.
  const bare = route.id.replace(/^(en|it)\//, '');
  const source = Object.entries(EDIT_SOURCE).find(([k]) => (k.endsWith('/') ? bare.startsWith(k) : bare === k));
  if (source) route.editUrl = new URL(REPO_EDIT + source[1]);

  // Show only the sidebar groups of the topic the page belongs to.
  if (!topic || !route.hasSidebar) return;
  const prefixes = topicDirs(topic).map((d) => `${BASE}/${lang}/${d}/`);
  const filtered = (route.sidebar as unknown as Entry[]).filter((g) => belongsTo([g], prefixes));
  if (filtered.length === 0) return;
  route.sidebar = filtered as unknown as typeof route.sidebar;

  // Recompute prev/next inside the topic unless the page's frontmatter set them.
  const links = flatten(filtered).filter((e) => e.type === 'link') as Extract<Entry, { type: 'link' }>[];
  const at = links.findIndex((l) => l.isCurrent);
  if (at === -1) return;
  const data = route.entry.data as { prev?: unknown; next?: unknown };
  const pagination = route.pagination;
  route.pagination = {
    prev: data.prev !== undefined ? pagination.prev : (links[at - 1] as never),
    next: data.next !== undefined ? pagination.next : (links[at + 1] as never),
  };
});
