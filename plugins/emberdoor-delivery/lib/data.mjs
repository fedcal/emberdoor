/**
 * The plugin's own data files. Node standard library only.
 *
 * What a vendor offers, what an account is called, where a page is and which operations exist are
 * data. The code outside lib/adapters/ names no provider (REQ-DELIV-015); test/architecture.test.mjs
 * reads the source and fails on one.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const read = (name) => JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8'));

export const loadPlatforms = () => read('platforms.json');
/** Values of the delivery file that its format leaves open. */
export const loadKnownValues = () => read('known-values.json');
/** How a pipeline builds each stack, the actions it uses and the words that name a model. */
export const loadPipelineStacks = () => read('pipeline-stacks.json');
export const loadPlanFacts = () => read('plans.json').facts;
export const loadOperations = () => new Map(read('operations.json').operations.map((o) => [o.id, Object.freeze(o)]));
