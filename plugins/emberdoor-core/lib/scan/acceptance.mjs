/**
 * The digest by which one written-out value in a test or example folder is accepted. A slow key
 * derivation, salted with where the value is, so that a short value is costly to search back.
 */
import crypto from 'node:crypto';

export const valueDigest = (value, file, detector) => crypto.scryptSync(value, `emberdoor-scan\0${file}\0${detector}`, 32).toString('hex');
