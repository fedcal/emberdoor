// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { fileURLToPath } from 'node:url';
import { waiting } from '../brand/source/press.mjs';
import { shippedPackages } from './scripts/lib/shipped.mjs';

// Published to GitHub Pages on its own domain, which is set in the repository's Pages settings: `site`
// repeats it and the base path is '/'. A CNAME file would be ignored, because a workflow publishes.
export default defineConfig({
  site: 'https://emberdoor.federicocalo.dev',
  base: '/',
  trailingSlash: 'ignore',
  // The explanation/ page moved into concepts/ (one Diataxis quadrant, one sidebar group).
  redirects: {
    '/en/explanation/task-coverage': '/en/concepts/task-coverage/',
    '/it/explanation/task-coverage': '/it/concepts/task-coverage/',
    '/en/about': '/en/project/',
    '/it/about': '/it/project/',
    '/en/roadmap': '/en/project/roadmap/',
    '/it/roadmap': '/it/project/roadmap/',
  },
  integrations: [
    // Writes down which packages end up in the built files, for scripts/check-notices.mjs.
    shippedPackages({ root: fileURLToPath(new URL('.', import.meta.url)) }),
    starlight({
      title: 'Emberdoor',
      description:
        'Emberdoor is a framework built on Claude that reproduces the departments of a large IT consulting company and makes them work together on your project.',
      logo: { src: './src/assets/mark.svg', replacesTitle: false },
      favicon: '/favicon.svg',
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/fedcal/emberdoor' },
        { icon: 'external', label: 'federicocalo.dev', href: 'https://federicocalo.dev' },
      ],
      editLink: { baseUrl: 'https://github.com/fedcal/emberdoor/edit/main/site/' },
      routeMiddleware: './src/routeData.ts',
      lastUpdated: true,
      pagination: true,
      customCss: ['tokens', 'frame', 'content', 'home', 'emberdoor', 'motion'].map((f) => `./src/styles/${f}.css`),
      components: {
        Header: './src/components/Header.astro',
        Hero: './src/components/Hero.astro',
        PageTitle: './src/components/PageTitle.astro',
        MarkdownContent: './src/components/MarkdownContent.astro',
        Sidebar: './src/components/Sidebar.astro',
        Footer: './src/components/Footer.astro',
        SocialIcons: './src/components/SocialIcons.astro',
        // Hides the language switcher on the 404 page, where it would link to pages that do not exist.
        LanguageSelect: './src/components/LanguageSelect.astro',
      },
      head: [
        // The choices of the two buttons at the foot of a page, set before the first paint (src/lib/look.ts).
        { tag: 'script', content: "for (const n of ['motion', 'glass']) try { if (localStorage.getItem('emberdoor-' + n) === 'off') document.documentElement.dataset[n] = 'off' } catch {}" },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' } },
        { tag: 'meta', attrs: { property: 'og:image', content: 'https://emberdoor.federicocalo.dev/og.png' } },
        { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
        { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
        { tag: 'meta', attrs: { property: 'og:image:alt', content: 'Emberdoor: an arch with a glowing ball on its threshold, and the line "The departments of an IT consulting company, working together on your project."' } },
        { tag: 'meta', attrs: { name: 'twitter:image', content: 'https://emberdoor.federicocalo.dev/og.png' } },
      ],
      defaultLocale: 'en',
      locales: {
        en: { label: 'English', lang: 'en' },
        it: { label: 'Italiano', lang: 'it' },
      },
      sidebar: [
        {
          label: 'Start here',
          translations: { it: 'Per iniziare' },
          items: [{ autogenerate: { directory: 'start' } }],
        },
        {
          label: 'Integrations',
          translations: { it: 'Integrazioni' },
          items: [{ autogenerate: { directory: 'integrations' } }],
        },
        {
          label: 'Tutorials',
          translations: { it: 'Tutorial' },
          items: [{ autogenerate: { directory: 'tutorials' } }],
        },
        {
          label: 'How-to guides',
          translations: { it: 'Guide operative' },
          items: [{ autogenerate: { directory: 'how-to' } }],
        },
        {
          label: 'Concepts',
          translations: { it: 'Concetti' },
          items: [{ autogenerate: { directory: 'concepts' } }],
        },
        {
          label: 'Plugins',
          translations: { it: 'Plugin' },
          items: [{ autogenerate: { directory: 'plugins' } }],
        },
        {
          label: 'Reference',
          translations: { it: 'Riferimento' },
          items: [{ autogenerate: { directory: 'reference' } }],
        },
        {
          label: 'Project',
          translations: { it: 'Progetto' },
          items: [
            {
              label: 'The project',
              translations: { it: 'Il progetto' },
              items: [
                { slug: 'project' },
                { slug: 'project/mission' },
                { slug: 'project/story' },
                { slug: 'project/principles' },
              ],
            },
            {
              label: 'Direction',
              translations: { it: 'Direzione' },
              items: [{ slug: 'project/roadmap' }, { slug: 'project/decisions' }, { slug: 'project/governance' }],
            },
            {
              label: 'Compared',
              translations: { it: 'Confronti' },
              items: [{ slug: 'project/emberdoor-and-superpowers' }, { slug: 'start/why-emberdoor' }],
            },
            {
              label: 'Community',
              translations: { it: 'Comunità' },
              items: [
                { slug: 'project/community' },
                { slug: 'project/contributing' },
                { slug: 'project/contributors' },
                { slug: 'project/security' },
                { slug: 'project/app-privacy' },
              ],
            },
            {
              label: 'Releases',
              translations: { it: 'Rilasci' },
              items: [{ slug: 'project/changelog' }, { slug: 'project/releasing' }],
            },
            // A draft is not built, and a link to it would stop the build.
            ...(waiting().length === 0 ? [{ slug: 'project/press' }] : []),
            { slug: 'project/faq' },
          ],
        },
      ],
    }),
  ],
});
