/**
 * Every name, in one place: of the app, of the product whose projects it opens, and the name the product had. The texts
 * use them as `{app}`, `{product}`, `{plugin}`, `{command}`, `{folder}` and `{author}` (src/locales/index.mjs), and
 * test/unit/identity.test.mjs refuses them written by hand anywhere else.
 *
 * `id` does not follow the name: it names the bundle and the folder with the person's data, and stays from the
 * first release on.
 */
export const APP = Object.freeze({ name: 'Emberdoor', slug: 'emberdoor', file: 'Emberdoor', id: 'dev.federicocalo.emberdoor' });

/** `plugin` is what the app looks for in Claude Code, `command` its program, `folder` what it keeps in a project. */
export const PRODUCT = Object.freeze({
  name: 'Emberdoor', plugin: 'emberdoor-core', marketplace: 'emberdoor', command: 'emberdoor', folder: '.emberdoor',
  source: 'https://github.com/fedcal/emberdoor', documentation: 'https://emberdoor.federicocalo.dev/',
});
/**
 * What a person types in Claude Code to set a project up: a skill of the plugin, in every version that this app accepts. There is
 * no `emberdoor` command in a terminal (test/unit/new-project.test.mjs looks for the skill in this repository).
 */
export const SET_UP = `/${PRODUCT.plugin}:${PRODUCT.command}-init`;
/**
 * The name of the product before 0.3.5. The app looks for it, because a plugin that was not updated has it, a project
 * keeps the folder it was made with, and Claude Code keeps the name a marketplace was added with. It is shown only as
 * something found on the computer, never as the name of anything: test/unit/native.test.mjs.
 * A script that renames the product has to leave this file alone.
 */
export const FORMER = Object.freeze({ name: 'Foundry', plugin: 'foundry-core', marketplace: 'foundry', command: 'foundry', folder: '.foundry', source: 'https://github.com/fedcal/foundry', documentation: 'https://fedcal.github.io/foundry/' });
/** The marketplaces that are ours, under either name. */
export const MARKETPLACES = Object.freeze([PRODUCT.marketplace, FORMER.marketplace]);
export const AUTHOR = Object.freeze({ name: 'federicocalo.dev', page: 'https://federicocalo.dev/' });
/** As in NOTICE, which is made with it, and in what the system shows about the program. */
export const COPYRIGHT = 'Copyright 2026 Federico Calò';

/** What the texts can name without being given it. */
export const NAMES = Object.freeze({ app: APP.name, product: PRODUCT.name, plugin: PRODUCT.plugin, command: PRODUCT.command, folder: PRODUCT.folder, author: AUTHOR.name });
