// Emberdoor: does each form field ask for the right keyboard and offer to fill itself? Apache-2.0. Node >= 22, no dependency.
//
// Reads `<input>` tags in HTML, JSX, Vue, Svelte, Astro and Angular templates (also inline ones). What a field is for is
// taken from its name, id, label and binding, in English, Italian, Spanish, French or German, so a line is a candidate for
// a person to judge. A component such as `<TextField name="email">` is "cannot tell": what it draws is not in this file.

import { readTag } from '../../audit-accessibility/scripts/static-scan.mjs';

const NUMERIC = ['numeric', 'decimal'];
/** What a field is for, how its names say so, and what must be on it. `keyboard` accepts any of the pairs. */
const KINDS = [
  { kind: 'one-time code', name: /\b(otp|one time (code|password)|verification code|security code|2fa|mfa|sms code|pin code|passcode|codice (di )?(verifica|sicurezza|otp)|codigo de (verificacion|seguridad)|code de (verification|securite)|bestatigungscode|sicherheitscode)\b/, keyboard: { inputmode: NUMERIC }, wants: 'inputmode="numeric"', fill: 'one-time-code', personal: false },
  { kind: 'email', name: /\b(e ?mail|posta( elettronica)?|pec|correo( electronico)?|courriel)\b/, keyboard: { type: ['email'], inputmode: ['email'] }, wants: 'type="email"', fill: 'email', personal: true },
  { kind: 'telephone', name: /\b(tel|telephone|phone|mobile|cell ?phone|telefono|cellulare|movil|telefon|telefonnummer|handynummer|mobilnummer)( (number|no))?\b/, keyboard: { type: ['tel'], inputmode: ['tel'] }, wants: 'type="tel"', fill: 'tel', personal: true },
  { kind: 'postal code', name: /\b(zip|post(al)? ?code|cap|codice postale|codigo postal|code postal|plz|postleitzahl)\b/, keyboard: null, fill: 'postal-code', personal: true },
  { kind: 'address', name: /\b(street|address( line)? ?[123]?|address|indirizzo|direccion|adresse|anschrift|strasse)\b/, not: /\b(ip|web|mac|url|site) address\b|\b(indirizzo|direccion|adresse) (ip|web|mac|url)\b|\b(ip|mac|web) adresse\b/, keyboard: null, fill: 'street-address or address-line1', personal: true },
  { kind: 'number', name: /\b(quantity|qty|amount|age|number of [a-z]+|how many|quantita|importo|numero di (?!telefono|cellulare)[a-z]+|cantidad|importe|edad|quantite|montant|anzahl|menge|betrag)\b/, keyboard: { type: ['number', 'range'], inputmode: NUMERIC }, wants: 'inputmode="numeric" (or type="number" for a quantity)', fill: null },
];
const OTHER_TYPES = /^(hidden|submit|button|reset|image|file|checkbox|radio|color|date|datetime-local|month|week|time|password|search|url)$/;

const plainName = (k) => k.toLowerCase().replace(/^(v-bind:|:|\[(attr\.)?|bind:)|\]$/g, '');
const isBound = (k) => /^(v-bind:|:|\[)/.test(k);
const words = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[^A-Za-z0-9]+/g, ' ').toLowerCase().trim();

/** An attribute as written: `{ value }`, `{ unknown: true }` for an expression, or null. */
function read(attributes, wanted, computed) {
  for (const [k, raw] of attributes) {
    if (plainName(k) !== wanted) continue;
    const literal = /^(["'`])([^"'`]*)\1$/.exec(raw.trim());
    if (literal) return { value: literal[2].toLowerCase() };
    return isBound(k) || computed.has(k) ? { unknown: true } : { value: raw.trim().toLowerCase() };
  }
  return null;
}

function labelFor(text, id, at) {
  if (id) for (const m of text.matchAll(/<label\b([^>]*)>([\s\S]{0,200}?)<\/label>/gi)) if (new RegExp(`\\b(for|htmlFor)=["'{]*${id.replace(/[^\w-]/g, '\\$&')}["'}]`).test(m[1])) return m[2];
  const open = text.lastIndexOf('<label', at);
  return open >= 0 && !text.slice(open, at).includes('</label') ? text.slice(open, at) : '';
}

function purpose(attributes, text, at) {
  const get = (...names) => names.flatMap((n) => [...attributes].filter(([k]) => plainName(k) === n).map(([, v]) => v));
  const own = get('name', 'id', 'formcontrolname', 'v-model', 'value', 'ngmodel', '(ngmodel)', '[(ngmodel)]', 'data-testid');
  const said = [...get('aria-label', 'placeholder'), labelFor(text, get('id')[0], at).replace(/<[^>]*>/g, ' ')];
  for (const source of [...own, ...said]) {
    const w = words(source);
    const hit = KINDS.find((k) => k.name.test(w) && !k.not?.test(w));
    if (hit) return hit;
  }
  return null;
}

/** A tag that draws a field somewhere else: `TextField`, `Input`, `ion-input`, `v-text-field`, `InputText`, `Field`. */
const COMPONENT = /<((?:[A-Z][\w.]*|[a-z]+(?:-[a-z]+)+))(?=[\s/>])/g;
const DRAWS_FIELD = /(input|text-?field|field|text-?box)(text|mask|number)?$/i;
/** `{ findings, unsure, fields }` for one file of markup. `at` turns a place in the text into a line. */
export function checkFields(text, at) {
  const out = { findings: [], unsure: [], fields: 0 };
  for (const m of text.matchAll(/<input(?=[\s/>])/g)) {
    const computed = new Set();
    const attributes = readTag(text, m.index + m[0].length, computed);
    const spread = computed.has('...') || attributes.has('v-bind');
    const [type, mode, fill] = ['type', 'inputmode', 'autocomplete'].map((n) => read(attributes, n, computed));
    if (type?.value && OTHER_TYPES.test(type.value)) continue;
    out.fields += 1;
    const kind = purpose(attributes, text, m.index);
    if (!kind) continue;
    const line = at(m.index);
    if (spread || type?.unknown || mode?.unknown || fill?.unknown) { out.unsure.push({ line, text: `a field for ${kind.kind} whose attributes are computed: look at the page` }); continue; }
    const keyboard = !kind.keyboard || kind.keyboard.type?.includes(type?.value) || kind.keyboard.inputmode?.includes(mode?.value);
    if (!keyboard) out.findings.push({ line, rule: 'keyboard', text: `a field for ${kind.kind} with ${type?.value ? `type="${type.value}"` : 'no type'}${mode?.value ? ` and inputmode="${mode.value}"` : ''}: a phone shows the letters. Write ${kind.wants}` });
    if (kind.fill && !fill?.value) out.findings.push({ line, rule: 'autofill', text: `a field for ${kind.kind} with no autocomplete: write autocomplete="${kind.fill}"${kind.personal ? ', or "off" when it asks about somebody else [WCAG 2.2 SC 1.3.5 (AA), for data about the person who fills it in]' : ''}` });
  }
  for (const m of text.matchAll(COMPONENT)) {
    if (!DRAWS_FIELD.test(m[1]) || /form-?field$/i.test(m[1])) continue;
    const computed = new Set();
    const attributes = readTag(text, m.index + m[0].length, computed);
    out.fields += 1;
    const kind = purpose(attributes, text, m.index);
    if (!kind) continue;
    const [type, mode, fill] = ['type', 'inputmode', 'autocomplete'].map((n) => read(attributes, n, computed)?.value);
    const keyboard = !kind.keyboard || kind.keyboard.type?.includes(type) || kind.keyboard.inputmode?.includes(mode);
    if (!keyboard || (kind.fill && !fill)) out.unsure.push({ line: at(m.index), text: `a field for ${kind.kind} drawn by the component ${m[1]}, which does not say its ${[...(keyboard ? [] : ['keyboard']), ...(kind.fill && !fill ? ['autocomplete'] : [])].join(' and ')} here: look at the page or in the component` });
  }
  out.unsure.sort((a, b) => a.line - b.line);
  return out;
}
