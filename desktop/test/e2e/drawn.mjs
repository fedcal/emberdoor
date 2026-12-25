/** What a test of a page looks at in the window: what is cut, where the keyboard is, and the size and the theme it is drawn for. */
import { WIDTHS } from '../../src/ui/layout.mjs';
import { goTo } from './launch.mjs';

/**
 * What is wider or higher than its place and hidden there, or past the edge of the window. A narrow table says the names of its
 * columns beside each value: their own row, one point wide, is then there only to be heard.
 */
export const CUT = `(() => {
  const page = document.getElementById('page');
  const wrong = page.scrollWidth > page.clientWidth ? ['the page scrolls sideways: ' + page.scrollWidth + ' in ' + page.clientWidth] : [];
  for (const e of page.querySelectorAll('*')) {
    if (e.closest('[aria-hidden=true]') || e.closest('[role=rowgroup]')?.getBoundingClientRect().width <= 1) continue;
    const r = e.getBoundingClientRect(), style = getComputedStyle(e);
    if (r.width === 0 || r.height === 0) continue;
    const name = (e.id || e.textContent.slice(0, 30)) + ' ';
    if (r.left < -1 || r.right > innerWidth + 1) wrong.push(name + 'is past the edge');
    if (style.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1) wrong.push(name + 'is cut sideways');
    if (style.overflowY === 'hidden' && e.scrollHeight > e.clientHeight + 1) wrong.push(name + 'is cut below');
  }
  return wrong;
})()`;

/** Where the keyboard is: its id, and whether anything lies over it. */
const AT = `(() => {
  const e = document.activeElement;
  if (!document.getElementById('page').contains(e)) return null;
  const r = e.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, Math.max(r.top, 0) + Math.min(r.height, innerHeight) / 2);
  return { id: e.id, free: top === e || e.contains(top) };
})()`;

export async function setSize(s, width, height, zoom = 1) {
  await s.app.evaluate(({ BrowserWindow }, [w, h, z]) => { const [one] = BrowserWindow.getAllWindows(); one.setMinimumSize(1, 1); one.setContentSize(w, h); one.webContents.setZoomFactor(z); }, [width, height, zoom]);
  // The page is drawn for its new size a moment after the window has it: until then the menu of before stands beside it.
  await s.page.waitForFunction(([wanted, narrow]) => Math.abs(innerWidth - wanted) <= 20 && Boolean(document.getElementById('open-menu')) === narrow, [width / zoom, width / zoom < WIDTHS.medium], { timeout: 5000 });
}

export async function setTheme(s, theme) {
  await goTo(s.page, 'settings');
  await s.page.locator(`#theme-${theme}`).click();
  await s.page.locator(`html[data-theme=${theme}]`).waitFor();
}

/** Every place where Tab stops, from where the keyboard is to the end of the page. */
export async function stopsOf(s) {
  const stops = [];
  for (let i = 0; i < 60; i += 1) {
    await s.page.keyboard.press('Tab');
    const at = await s.script(AT);
    if (!at) break;
    stops.push(at);
  }
  return stops;
}
