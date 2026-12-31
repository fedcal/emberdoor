// Emberdoor: opens one page with the browser code of check-rendered-page, and brings back what only a browser
// knows: the page after its scripts ran, its stylesheets, and the size of every target. Apache-2.0. No install.
//
// There is no second browser driver here. When check-rendered-page is not beside this skill, or no browser is on
// the machine, `openPage` says why and the files are read instead. The page is untrusted: see that skill.

const WIDTHS = [{ width: 390, height: 844, mobile: true }, { width: 1280, height: 900, mobile: false }];
export const BOX = 'data-emberdoor-box';

/** Sent to the page as its own source text: it may use nothing outside itself. */
export function collectControls({ box }) {
  const TARGETS = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="combobox"], [role="option"]';
  // A browser lays out in fractions: 23.98 is a 24 px target. One decimal is what the report prints, so it is what is judged.
  const near = (n) => Math.round(n * 10) / 10;
  const place = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: near(r.width), h: near(r.height) }; };
  const shown = [...document.querySelectorAll(TARGETS)].map((el) => ({ el, ...place(el) })).filter((t) => t.w > 0 && t.h > 0 && getComputedStyle(t.el).visibility === 'visible');
  const small = (t) => t.w < 24 || t.h < 24;
  // SC 2.5.8, spacing: a circle of 24 px on the middle of a small target meets no other target and no other such circle.
  const gap = (t, o) => {
    const [cx, cy] = [t.x + t.w / 2, t.y + t.h / 2];
    if (small(o) && Math.hypot(cx - (o.x + o.w / 2), cy - (o.y + o.h / 2)) < 24) return false;
    return Math.hypot(Math.max(o.x - cx, 0, cx - o.x - o.w), Math.max(o.y - cy, 0, cy - o.y - o.h)) >= 12;
  };
  const marked = [];
  const mark = (node, value) => { marked.push(node); node.setAttribute(box, value); };
  for (const node of document.querySelectorAll(`${TARGETS}, label`)) {
    const p = place(node);
    const t = shown.find((s) => s.el === node);
    const spaced = t && small(t) && shown.every((o) => o === t || o.el.contains(t.el) || t.el.contains(o.el) || gap(t, o));
    mark(node, `${p.w} ${p.h}${spaced ? ' spaced' : ''}`);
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

const until = async (done, ms) => { const end = Date.now() + ms; while (!done()) { if (Date.now() > end) return false; await new Promise((r) => { setTimeout(r, 50); }); } return true; };

async function look(client, watch, spec, size) {
  const { browserContextId } = await client.send('Target.createBrowserContext', { disposeOnDetach: true });
  try {
    await client.send('Browser.setDownloadBehavior', { behavior: 'deny', browserContextId });
    const { targetId } = await client.send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await client.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => client.send(method, params, sessionId);
    const watched = watch(client, sessionId, { site: spec });
    try {
      for (const domain of ['Page', 'Runtime', 'Network']) await send(`${domain}.enable`);
      if (spec.root) await send('Fetch.enable', { patterns: [{ urlPattern: `${new URL(spec.url).origin}/*` }] });
      await send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1 });
      const moved = await send('Page.navigate', { url: spec.url });
      if (moved.errorText || !await until(() => watched.state.loaded, 30_000) || watched.state.status >= 400) throw new Error(`the page did not load${watched.state.status ? `: HTTP ${watched.state.status}` : ''}`);
      await until(() => watched.state.inflight.size === 0 && Date.now() - watched.state.last > 500, 5000);
      const { frameTree } = await send('Page.getFrameTree');
      const world = await send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'emberdoor' });
      const answer = await send('Runtime.evaluate', { expression: `(${collectControls.toString()})(${JSON.stringify({ box: BOX })})`, contextId: world.executionContextId, returnByValue: true });
      if (!answer.result?.value) throw new Error('the page could not be read');
      const blocked = watched.events.filter((e) => ['resource', 'blocked'].includes(e.kind) && /stylesheet/i.test(e.type ?? '')).map((e) => e.url);
      return { width: size.width, ...answer.result.value, unread: [...answer.result.value.unread, ...blocked] };
    } finally { watched.stop(); }
  } finally { await client.send('Target.disposeBrowserContext', { browserContextId }, undefined, 5000).catch(() => {}); }
}

/** `{ views, browser }`, or `{ why }` when no browser could be used. A page that does not load is an error. */
export async function openPage(input, { root, base, browser: explicit } = {}) {
  const from = '../../check-rendered-page/scripts';
  let parts;
  try { parts = await Promise.all(['browser', 'page', 'check-page'].map((f) => import(`${from}/${f}.mjs`))); } catch (e) {
    if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
    return { why: 'the skill check-rendered-page, which drives the browser, is not installed' };
  }
  const [{ findBrowser, launch }, { watch }, { target }] = parts;
  const found = findBrowser({ explicit });
  if (found.error) return { why: found.error };
  const spec = target(input, { root, base });
  const browser = await launch(found, { offline: spec.offline });
  try {
    const views = [];
    for (const size of WIDTHS) views.push(await look(browser.client, watch, spec, size));
    return { views, browser: found.path };
  } finally { await browser.close(); }
}
