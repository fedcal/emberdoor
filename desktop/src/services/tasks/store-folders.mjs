/** What the store (store.mjs) does with the folders of other projects than the one that is open. */

/** `[{ folder, tasks, whole }]` of every project that has a list which can be read. `isKnown(content)`: the list is one that this app wrote and understands. */
export const foldersIn = ({ dataStore, lists, isKnown, writtenOf }) => async () => {
  const known = (await dataStore.list(lists)).filter((content) => typeof content.id === 'string' && isKnown(content));
  return Promise.all(known.map(async ({ id: folder }) => { const { tasks, whole } = await writtenOf(folder); return { folder, tasks, whole }; }));
};
