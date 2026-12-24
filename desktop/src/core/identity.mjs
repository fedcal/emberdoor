/**
 * What the app is called, in one place: the package, the release workflow, the release notes and the
 * updater read it from here, so that a new name is one change. `id` does not follow the name: it names
 * the bundle and the folder with the person's data, and stays from the first release on.
 * package.json repeats `name` and `slug`, and a test holds the two together.
 */
export const APP = Object.freeze({ name: 'Foundry Desktop', slug: 'foundry-desktop', file: 'Foundry-Desktop', id: 'dev.federicocalo.foundry' });
