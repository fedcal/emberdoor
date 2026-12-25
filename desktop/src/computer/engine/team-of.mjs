/**
 * Who reads the changes of a team for the engine (services/engine/runs.mjs). The part of the team gives the reader when
 * its commands are made, because the engine has no project of its own. Until then nobody can say.
 */
let reader = null;

export function giveTeamReader(read) { reader = read; }

/** The changes of `team.json`, null when there is no such file. It throws when nobody can say. */
export async function teamOf(task) {
  if (!reader) throw new Error('nobody reads the team yet');
  return reader(task);
}
