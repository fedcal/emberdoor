import status from '../data/project-status.json';

export type Template = 'home' | 'index' | 'plugin' | 'doc';

interface Route {
  id: string;
  entry: { data: { hero?: unknown } };
}

/** The part of a content id after the language: "plugins/dev" of "en/plugins/dev", "" of the home page. */
const bare = (id: string) => id.replace(/^(en|it)(\/|$)/, '').replace(/\/?index$/, '');

export const pluginOf = (id: string) => {
  const slug = bare(id).match(/^plugins\/([a-z-]+)$/)?.[1];
  return status.plugins.find((p) => p.slug === slug);
};

/** Which of the four layouts a page has: the home, the first page of a section, a plugin, or a page to read. */
export function templateOf(route: Route): Template {
  if (route.entry.data.hero) return 'home';
  if (pluginOf(route.id)) return 'plugin';
  return /^[a-z-]+$/.test(bare(route.id)) && bare(route.id) !== '404' ? 'index' : 'doc';
}
