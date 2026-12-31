#!/usr/bin/env node
/**
 * Does each client sign in with a flow that fits it? It reads the design as data and judges its form.
 *
 *   node check-sign-in-design.mjs <design.json>
 *
 *   { "clients": [{ "name": "shop", "type": "spa", "flow": "authorization-code", "pkce": "S256",
 *       "tokens": [{ "kind": "access", "lifetimeMinutes": 10, "storage": "memory", "revocation": "expires" }] }],
 *     "authorisation": { "model": "rbac", "because": "..." }, "tenancy": "pooled", "proof": ["test/tenants.test.ts"] }
 *
 * A token can also say `rotates`, `senderConstrained` ("dpop" or "mtls") and `lifetimeBecause`.
 * Exit 0: no rule is broken. 1: a flow that does not fit the client, no PKCE with S256, a refresh token of a public client that
 * neither rotates nor is bound to its sender, an access token that lives over an hour with no reason, a token where any script
 * of the page can read it, or a lifetime, a storage place, a revocation, a model or a proof that is not said. 2: could not
 * measure. The rules are those of `identity-engineer`, from RFC 9700, RFC 7636, RFC 8252 and RFC 8628; the hour is its own
 * "minutes, not hours", and no RFC sets it. It does not read the code, nor look for the files named as proof.
 */
import { isObject, json, oneLine, runCheck, text, unread } from '../lib/check-frame.mjs';

const CODE = 'authorization-code';
const FLOWS = Object.freeze({ spa: [CODE], native: [CODE], 'web-server': [CODE], cli: [CODE, 'device'], device: ['device'], service: ['client-credentials', 'workload-identity', 'mtls'] });
const KINDS = ['access', 'refresh', 'id', 'session'];
/** The clients that can keep no secret: RFC 9700, section 2.2.2, asks one of the two only of them. Read on 2026-12-31. */
const PUBLIC = ['spa', 'native', 'cli', 'device'];
const BOUND = ['dpop', 'mtls'];
const LONGEST_ACCESS_MINUTES = 60;
const IN_BROWSER = /local\s*storage|session\s*storage|indexed\s*db/i;
/** "never localStorage" rules a place out: that part of the sentence is not where the token is. */
const RULED_OUT = /\b(?:never|not|no|without|instead of|rather than)\b(?:(?!\bbut\b|\s[-\u2013\u2014]\s)[^,;:.])*/gi;
const NO_ANSWER = /^(?:none|no|nothing|n\/?a|todo|tbd|to do|-+|\?+)\.?$/i;
const said = (v) => text(v) && !NO_ANSWER.test(v.trim());

function tokenProblems(t, i, type) {
  const name = `token ${i + 1}`;
  if (!isObject(t) || !KINDS.includes(t.kind)) return [`${name} is not one of ${KINDS.join(', ')}`];
  return [
    ...(Number.isFinite(t.lifetimeMinutes) && t.lifetimeMinutes > 0 ? [] : [`the ${t.kind} token has no lifetime`]),
    ...(t.kind === 'access' && t.lifetimeMinutes > LONGEST_ACCESS_MINUTES && !said(t.lifetimeBecause) ? [`the access token lives ${t.lifetimeMinutes} minutes: make it ${LONGEST_ACCESS_MINUTES} or less, or say why in lifetimeBecause`] : []),
    ...(said(t.storage) ? (IN_BROWSER.test(t.storage.replace(RULED_OUT, '')) ? [`the ${t.kind} token is kept where any script of the page can read it`] : []) : [`the ${t.kind} token does not say where it is kept`]),
    ...(said(t.revocation) ? [] : [`the ${t.kind} token does not say how it is revoked`]),
    ...(t.kind === 'refresh' && PUBLIC.includes(type) && t.rotates !== true && !BOUND.includes(t.senderConstrained) ? ['the refresh token neither rotates at each use nor is bound to its sender: a public client needs one of the two (RFC 9700, 2.2.2)'] : []),
  ];
}

function clientProblems(c) {
  if (!Object.hasOwn(FLOWS, c.type)) return [`its type is not one of ${Object.keys(FLOWS).join(', ')}`];
  return [
    ...(FLOWS[c.type].includes(c.flow) ? [] : [`a ${c.type} client uses ${FLOWS[c.type].join(' or ')}, and here it says ${text(c.flow) ? c.flow : 'nothing'}`]),
    ...(c.flow === CODE && c.pkce !== 'S256' ? ['no PKCE with S256'] : []),
    ...(Array.isArray(c.tokens) && c.tokens.length ? c.tokens.flatMap((t, i) => tokenProblems(t, i, c.type)) : ['it names no token']),
  ];
}

runCheck(([file, ...more]) => {
  if (!text(file) || file.startsWith('--') || more.length) return unread('usage: check-sign-in-design.mjs <design.json>');
  const doc = json(file);
  if (!Array.isArray(doc?.clients) || !doc.clients.length || !doc.clients.every(isObject)) return unread('the design names no client');
  const found = [
    ...doc.clients.flatMap((c, i) => clientProblems(c).map((p) => `${text(c.name) ? c.name : `client ${i + 1}`}: ${p}`)),
    ...(said(doc.authorisation?.model) && said(doc.authorisation?.because) ? [] : ['the model of the permissions, or why it was chosen, is not said']),
    ...(['single', 'pooled', 'siloed', 'hybrid'].includes(doc.tenancy) ? [] : ['the design does not say how customers are kept apart: single, pooled, siloed or hybrid']),
    ...(Array.isArray(doc.proof) && doc.proof.some(said) ? [] : ['no test proves the design is still in force']),
  ];
  found.forEach((f) => console.log(oneLine(f)));
  console.log(found.length ? `${found.length} to correct` : `${doc.clients.length} client(s): no rule is broken; whether the code does this is not measured`);
  return found.length ? 1 : 0;
}, { unreadable: 'the design cannot be read', notJson: 'the design is not JSON' });
