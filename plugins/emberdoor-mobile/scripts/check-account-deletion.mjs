#!/usr/bin/env node
// check-account-deletion.mjs [project folder] [--on YYYY-MM-DD] [--json]
// K-X2. 0: for review, never a pass. 2: could not measure. Reads files only.
import { main } from '../lib/cli.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { listFiles } from '../lib/files.mjs';
import { checkAccountDeletion } from '../lib/store.mjs';

const NOT_LOOKED_AT = 'whether deletion works, what it deletes, and the answers given to the stores.';
export const check = (report, { target }) => checkAccountDeletion(report, target, listFiles(report, target));

if (startedDirectly(import.meta.url)) main({ title: 'Account deletion K-X2', notLookedAt: NOT_LOOKED_AT, check });
