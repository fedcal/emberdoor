/**
 * Every name that may still change, in one place: of the app, and of the product whose projects it opens. The texts
 * use them as `{app}`, `{product}`, `{plugin}`, `{command}`, `{folder}` and `{author}` (src/locales/index.mjs), and
 * test/unit/identity.test.mjs refuses them written by hand anywhere else.
 *
 * `id` does not follow the name: it names the bundle and the folder with the person's data, and stays from the
 * first release on. The line under the name is the text `app.line`.
 */
export const APP = Object.freeze({ name: 'Emberdoor', slug: 'emberdoor', file: 'Emberdoor', id: 'dev.federicocalo.emberdoor' });

/** `plugin` is what the app looks for in Claude Code, `command` its program, `folder` what it keeps in a project. */
export const PRODUCT = Object.freeze({
  name: 'Foundry', plugin: 'foundry-core', marketplace: 'foundry', command: 'foundry', folder: '.foundry',
  source: 'https://github.com/fedcal/foundry', documentation: 'https://fedcal.github.io/foundry/',
});
export const AUTHOR = Object.freeze({ name: 'federicocalo.dev', page: 'https://federicocalo.dev/' });

/** What the texts can name without being given it. */
export const NAMES = Object.freeze({ app: APP.name, product: PRODUCT.name, plugin: PRODUCT.plugin, command: PRODUCT.command, folder: PRODUCT.folder, author: AUTHOR.name });
