/** The graph of the tree as it is now, for the commands that hand it on. Never a stored one, which could be stale. */
import { build } from './build.mjs';
import { readSettings } from './scope.mjs';

export const currentGraph = (root) => build(root, readSettings(root)).graph;
