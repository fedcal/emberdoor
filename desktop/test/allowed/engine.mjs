/** The adapter of the engine writes one file for each process, so that a crash of the app does not hide one that goes on.
 * Its question tool gets a file for each run, in a folder of the system that is deleted when the run is over. */
export default { writers: ['computer/engine/claude/marks.mjs', 'computer/engine/claude/questions.mjs'] };
