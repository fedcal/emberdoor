/** The adapter of the engine writes one file for each process, so that a crash of the app does not hide one that goes on. */
export default { writers: ['computer/engine/claude/marks.mjs'] };
