import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import nav from '../data/nav.json';

export type Lang = 'en' | 'it';

export interface NavLink {
  key: string;
  label: string;
  href: string;
  /** The current page is the link target itself. */
  isPage: boolean;
  /** The current page belongs to the section the link opens, and has no entry of its own. */
  isSection: boolean;
}

const BASE = '';

export const langOf = (locale: string | undefined): Lang => (locale === 'it' ? 'it' : 'en');

/** Topic of a content id such as "en/start/quickstart", or undefined for the home and the 404 page. */
export function topicOf(id: string): string | undefined {
  const dir = id.replace(/^(en|it)\//, '').split('/')[0];
  return Object.entries(nav.topics).find(([, dirs]) => dirs.includes(dir))?.[0];
}

export const topicDirs = (topic: string): string[] => (nav.topics as Record<string, string[]>)[topic] ?? [];

/** The version of emberdoor-core, read from its manifest when the site is built (cwd is site/). */
export function emberdoorVersion(): string {
  const file = resolve(process.cwd(), '..', 'plugins', 'emberdoor-core', '.claude-plugin', 'plugin.json');
  return JSON.parse(readFileSync(file, 'utf8')).version as string;
}

const trim = (p: string) => p.replace(/\/+$/, '');

export function navLinks(lang: Lang, pathname: string, topic: string | undefined) {
  const here = trim(pathname);
  const href = (p: string) => `${BASE}/${lang}/${p}`;
  const v = emberdoorVersion();
  const versionHref = href(nav.version.path);
  // One entry at a time: a page with an entry of its own, such as the roadmap, does not light its section too.
  const hasOwnEntry = [...nav.items.map((i) => href(i.path)), versionHref].some((h) => trim(h) === here);
  const links: NavLink[] = nav.items.map((i) => ({
    key: i.key,
    label: i.label[lang],
    href: href(i.path),
    isPage: trim(href(i.path)) === here,
    isSection: !hasOwnEntry && i.topic === topic,
  }));
  return {
    links,
    version: {
      text: `v${v}`,
      label: nav.strings[lang].versionLabel.replace('{v}', v),
      href: versionHref,
      isPage: trim(versionHref) === here,
    },
    strings: nav.strings[lang],
  };
}
