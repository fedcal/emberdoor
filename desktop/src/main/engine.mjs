/**
 * Empty until slice C3 fills it: the engine with its adapter, as an `EngineSide` (interface 3). Until then it answers as switched
 * off. It makes the one check of the app, for the page of C0; C3 gives the same one to `EngineProgram.check`.
 */
import { createEngineCheck } from '../computer/engine/check.mjs';
import * as noEngine from '../core/no-engine.mjs';

export const createEngineSide = async ({ workbench }) => ({ ...noEngine, engineCheck: createEngineCheck({ describe: (about) => workbench.describe(about) }) });
