/** The updater leaves a note for the system beside the package it downloaded: it is not data of the app. Neither is the
 * delivery file of a project, the only thing written there: its writer keeps its modes and refuses links. */
export default {
  writers: ['computer/delivery-writer.mjs', 'computer/files.mjs', 'computer/json-store.mjs', 'computer/update/squirrel.mjs'],
  deciders: ['approvals.mjs', 'demo-cycle.mjs'],
};
