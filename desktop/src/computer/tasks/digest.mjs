import { createHash } from 'node:crypto';

/** SHA-256 as `approval.v1` writes it. Nothing is made equal before: one changed letter is another text. */
export const createDigest = () => Object.freeze({ sha256: (text) => `sha256:${createHash('sha256').update(text, 'utf8').digest('hex')}` });
