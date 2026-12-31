// Emberdoor: opens one page with the browser code of check-rendered-page, and brings back what only a browser
// knows: the page after its scripts ran, its stylesheets, and the size of every target. Apache-2.0. No install.
//
// There is no second browser driver here. When check-rendered-page is not beside this skill, or no browser is on
// the machine, `openPage` says why and the files are read instead. The page is untrusted: see that skill.

const WIDTHS = [{ width: 390, height: 844, mobile: true }, { width: 1280, height: 900, mobile: false }];
export const BOX = 'data-emberdoor-box';

/** Sent to the page as its own source text: it may use nothing outside itself. */
export function collectControls({ box, selector, rows }) {
  const near = (n) => Math.round(n * 10) / 10;
  const marked = [];
  const mark = (node, value) => { marked.push(node); node.setAttribute(box, value); };
  const pressed = [...document.querySelectorAll(selector)];
  for (const node of document.querySelectorAll(`${selector}, label`)) {
    const r = node.getBoundingClientRect();
    mark(node, `${near(r.width)} ${near(r.height)}${rows[pressed.indexOf(node)]?.spaced ? ' spaced' : ''}`);
  }
  const unread = [];
  const text = (sheet) => {
    let rules;
    try { rules = [...sheet.cssRules]; } catch { unread.push(sheet.href ?? 'a stylesheet of another site'); return ''; }
    return rules.map((r) => (r.styleSheet ? text(r.styleSheet) : r.cssText)).join('\n');
  };
  const sheets = [...document.styleSheets, ...(document.adoptedStyleSheets ?? [])].filter((s) => !s.disabled && !/^print$/.test(s.media?.mediaText ?? '')).map((s) => ({ file: '', text: text(s) }));
  const html = document.documentElement.outerHTML;
  marked.forEach((node) => node.removeAttribute(box));
  return { html, sheets, unread, shadows: [...document.querySelectorAll('*')].filter((e) => e.shadowRoot).length };
}

async function look(client, { visit, selector, min, readTargets }, spec, size) {
  return visit(client, spec, size, {}, async ({ watched, evaluate }) => {
    const value = await evaluate(collectControls, { box: BOX, selector, rows: await evaluate(readTargets, { selector, min }) });
    const blocked = watched.events.filter((e) => ['resource', 'blocked'].includes(e.kind) && /stylesheet/i.test(e.type ?? '')).map((e) => e.url);
    return { width: size.width, ...value, unread: [...value.unread, ...blocked] };
  });
}

/** `{ views, browser }`, or `{ why }` when no browser could be used. A page that does not load is an error. */
export async function openPage(input, { root, base, browser: explicit } = {}) {
  const from = '../../check-rendered-page/scripts';
  let parts;
  try { parts = await Promise.all(['browser', 'page', 'check-page', 'targets'].map((f) => import(`${from}/${f}.mjs`))); } catch (e) {
    if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
    return { why: 'the skill check-rendered-page, which drives the browser, is not installed' };
  }
  const [{ findBrowser, launch }, { visit }, { target }, { TARGETS: selector, MIN_TARGET: min, readTargets }] = parts;
  const found = findBrowser({ explicit });
  if (found.error) return { why: found.error };
  const spec = target(input, { root, base });
  const browser = await launch(found, { offline: spec.offline });
  try {
    const views = [];
    for (const size of WIDTHS) views.push(await look(browser.client, { visit, selector, min, readTargets }, spec, size));
    return { views, browser: found.path };
  } finally { await browser.close(); }
}
