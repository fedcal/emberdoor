/** The names that this repository has now: the earlier ones until it is renamed as a whole, the present ones after. */
import { existsSync } from 'node:fs';
import { FORMER, PRODUCT } from '../src/core/identity.mjs';

const PLUGINS = new URL('../../plugins/', import.meta.url);
/** The names that a folder of plugins has. */
export const namesIn = (plugins) => (existsSync(new URL(`${PRODUCT.plugin}/bin/${PRODUCT.command}.mjs`, plugins)) ? PRODUCT : FORMER);
export const HERE = namesIn(PLUGINS);
/** A file of the kernel plugin, such as `data/integrations.json`. */
export const inKernel = (name) => new URL(`${HERE.plugin}/${name}`, PLUGINS);
/** For `skip`: false when the repository is renamed, else why the test waits. */
export const untilRenamed = HERE === PRODUCT ? false : 'this repository still has the earlier name';
