/** Bounds of one scan. Reaching any of them is could-not-measure, never a silent skip. */
export const LIMITS = Object.freeze({
  fileBytes: 1_000_000,
  // ~/.claude.json carries per-project history and is routinely larger than any settings file.
  stateBytes: 20_000_000,
  files: 5_000,
  // Links inside the tree are followed, so a few dozen of them can stand for millions of folders.
  folders: 10_000,
  depth: 20,
  matchesPerRule: 20,
  totalBytes: 60_000_000,
  timeMs: 120_000,
  fileTimeMs: 20_000,
});

export const SEVERITIES = Object.freeze(['critical', 'high', 'medium', 'low', 'info']);

/** Where a written-out credential can be accepted as test data. */
export const FIXTURE_DIRS = Object.freeze(['test', 'tests', '__tests__', 'fixtures', '__fixtures__', 'example', 'examples', 'sample', 'samples']);

/** Directory names whose content is shipped to be read, not run (REQ-ECCX-004). */
export const EXAMPLE_ROOTS = Object.freeze(['docs', 'doc', 'examples', 'example', 'templates', 'template', 'samples', 'sample', 'test', 'tests', 'fixtures', '__fixtures__']);
