/** Empty until slice C3 fills it: the engine with its adapter, as an `EngineSide` (interface 3). Until then it answers as switched off. */
import * as noEngine from '../core/no-engine.mjs';

export const createEngineSide = async () => noEngine;
