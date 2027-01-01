#!/usr/bin/env node
// check-store-listing.mjs [project folder] [--on YYYY-MM-DD] [--json]
// K-X1. 0: every field fits. 1: a field is over its limit. 2: could not measure. Reads files only.
import { main } from '../lib/cli.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { listFiles } from '../lib/files.mjs';
import { checkListing } from '../lib/store.mjs';

const NOT_LOOKED_AT = 'the listing as the stores hold it; screenshots and other images; what the text says.';
export const check = (report, { target }) => checkListing(report, target, listFiles(report, target));

if (startedDirectly(import.meta.url)) main({ title: 'Store listing limits K-X1', notLookedAt: NOT_LOOKED_AT, check });
