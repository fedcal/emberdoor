/** The names that this repository has now: the earlier ones until it is renamed as a whole, the present ones after. */
import { existsSync } from 'node:fs';
import { FORMER, PRODUCT } from '../src/core/identity.mjs';

const PLUGINS = new URL('../../plugins/', import.meta.url);
export const HERE = existsSync(new URL(`${PRODUCT.plugin}/bin/${PRODUCT.command}.mjs`, PLUGINS)) ? PRODUCT : FORMER;
/** A file of the kernel plugin, such as `data/integrations.json`. */
export const inKernel = (name) => new URL(`${HERE.plugin}/${name}`, PLUGINS);
/** For `skip`: false when the repository is renamed, else why the test waits. */
export const untilRenamed = HERE === PRODUCT ? false : 'this repository still has the earlier name';
