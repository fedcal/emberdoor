// Emberdoor: the part of the page check that runs inside the page, in an isolated world, so that the
// page's scripts cannot replace what it calls. Apache-2.0.
//
// `collect` is sent to the browser as its own source text, with `nameOf` beside it: it may use nothing else outside itself.
// It returns facts only. judge.mjs decides what they mean.

/** A short path to an element, for a person to find it. Sent to the page beside the function that uses it. */
export function nameOf(el) {
  const one = (n) => {
    if (n.id) return `${n.localName}#${n.id}`;
    const classes = [...n.classList].slice(0, 2).map((c) => `.${c}`).join('');
    const twins = n.parentElement ? [...n.parentElement.children].filter((c) => c.localName === n.localName) : [];
    return `${n.localName}${classes}${twins.length > 1 ? `:nth-of-type(${twins.indexOf(n) + 1})` : ''}`;
  };
  const parts = [];
  for (let n = el; n && n !== document.body && n !== document.documentElement && parts.length < 4; n = n.parentElement) {
    parts.unshift(one(n));
    if (n.id) break;
  }
  return parts.join(' > ') || el.localName;
}

export async function collect(options) {
  const { width, allow = [], maxElements = 4000, maxSteps = 150, settleMs = 150 } = options;
  const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const height = () => window.innerHeight;
  const style = (el) => getComputedStyle(el);
  const root = document.documentElement;
  const chain = (el) => { const out = []; for (let n = el; n && n.nodeType === 1; n = n.parentElement) out.push(n); return out; };

  const allowedBy = (el) => {
    const hit = allow.find((a) => { try { return el.closest(a.selector); } catch { return false; } });
    return hit ? `--allow '${hit.selector}=${hit.reason}'` : null;
  };

  const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
  const linesOf = (el) => ownText(el).flatMap((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
  });

  const alphaOf = (colour) => {
    if (colour === 'transparent') return 0;
    const m = /\/\s*([\d.]+%?)\s*\)$/.exec(colour) || /^rgba\((?:[^,]+,){3}\s*([\d.]+%?)\)$/.exec(colour);
    if (!m) return 1;
    return m[1].endsWith('%') ? parseFloat(m[1]) / 100 : parseFloat(m[1]);
  };
  const opacityOf = (el) => chain(el).reduce((o, n) => o * parseFloat(style(n).opacity || '1'), 1);

  /** Why the text of `el` cannot be seen right now, or null. */
  const invisible = (el) => {
    const s = style(el);
    if (s.visibility !== 'visible') return 'visibility: hidden';
    if (opacityOf(el) < 0.05) return 'opacity 0';
    const clipsText = chain(el).some((n) => (style(n).backgroundClip || style(n).webkitBackgroundClip) === 'text');
    const fill = s.webkitTextFillColor || s.color;
    if (!clipsText && alphaOf(fill) < 0.05 && !(parseFloat(s.webkitTextStrokeWidth) > 0) && s.textShadow === 'none') return 'transparent text colour';
    return null;
  };

  /** Text that is meant to be out of sight, told from the markup. */
  const excusedAs = (el) => {
    if (el.closest('[aria-hidden="true"], [inert]')) return 'marked aria-hidden or inert';
    if (el.closest('dialog:not([open]), details:not([open]) > :not(summary), [popover]')) return 'a closed dialog, popover or details';
    if (el.closest('[role="dialog"], [role="menu"], [role="tooltip"], [role="listbox"]')) return 'a dialog, menu, tooltip or list at rest';
    for (const n of chain(el)) {
      const r = n.getBoundingClientRect();
      const s = style(n);
      if (r.width <= 2 && r.height <= 2 && s.overflow !== 'visible') return 'for screen readers only (1 px box)';
      if (/inset\((?:50%|100%)/.test(s.clipPath) || s.clip.startsWith('rect(0px, 0px, 0px, 0px)') || s.clip.startsWith('rect(1px, 1px, 1px, 1px)')) return 'for screen readers only (clipped away)';
    }
    return null;
  };
  const outOfFlow = (el) => chain(el).some((n) => ['absolute', 'fixed'].includes(style(n).position));

  const paintsAt = (node, x, y) => {
    const s = style(node);
    if (['img', 'video', 'canvas', 'iframe', 'svg'].includes(node.localName)) return true;
    if (alphaOf(s.backgroundColor) > 0.5 || s.backgroundImage.includes('url(')) return true;
    return linesOf(node).some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
  };

  /** The element that hides the point of `el`, or null when the point is clear. */
  const coverAt = (el, x, y) => {
    const hit = document.elementFromPoint(x, y);
    if (!hit || el.contains(hit) || hit.contains(el)) return null;
    for (let n = hit; n && !n.contains(el); n = n.parentElement) {
      if (paintsAt(n, x, y) && opacityOf(n) > 0.5 && style(n).visibility === 'visible') return n;
    }
    return null;
  };

  const watched = [];
  const known = new Set();
  /** Starts to watch the elements with text that are new since the last call, and says how many there were. */
  const gather = () => {
    const fresh = [...document.body?.querySelectorAll('*') ?? []]
      .filter((el) => !known.has(el) && !['script', 'style', 'noscript', 'template', 'option'].includes(el.localName) && !(el instanceof SVGElement))
      .filter((el) => ownText(el).length > 0);
    for (const el of fresh) {
      known.add(el);
      if (watched.length < maxElements) watched.push({ el, seen: false, shown: false, how: '', clear: new Map(), coveredBy: null });
    }
    return fresh.length;
  };
  gather();

  /** The part of a line that its clipping and scrolling ancestors let through, or null when none. */
  const painted = (el, line) => chain(el).reduce((part, n) => {
    if (!part || n === document.body || n === root || style(n).overflow === 'visible') return part;
    const box = n.getBoundingClientRect();
    const left = Math.max(part.left, box.left);
    const right = Math.min(part.right, box.right);
    const top = Math.max(part.top, box.top);
    const bottom = Math.min(part.bottom, box.bottom);
    return right - left > 1 && bottom - top > 1 ? { left, right, top, bottom, width: right - left, height: bottom - top } : null;
  }, line);

  const look = (item) => {
    const lines = linesOf(item.el);
    if (lines.length === 0) return;
    const inView = lines.map((line, i) => ({ r: painted(item.el, line), i })).filter(({ r }) => {
      if (!r) return false;
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      return x >= 0 && x < width && y >= 0 && y < height();
    });
    if (inView.length === 0) return;
    item.seen = true;
    const why = invisible(item.el);
    if (why) { item.how = why; return; }
    item.shown = true;
    for (const { r, i } of inView) {
      const y = r.top + r.height / 2;
      const cover = [0.15, 0.5, 0.85].map((f) => r.left + r.width * f).filter((x) => x >= 0 && x < width)
        .map((x) => coverAt(item.el, x, y)).find(Boolean);
      if (!cover) item.clear.set(i, true);
      else { item.clear.set(i, item.clear.get(i) === true); item.coveredBy = nameOf(cover); }
    }
  };
  const isCovered = (item) => [...item.clear.values()].includes(false);

  // pointer-events: none would hide an overlay from the hit test. Changing it paints nothing.
  const probe = document.createElement('style');
  probe.textContent = '*, *::before, *::after { pointer-events: auto !important; scroll-behavior: auto !important; }';
  root.append(probe);

  const scrollTo = async (y) => { window.scrollTo({ top: y, left: 0, behavior: 'instant' }); await wait(settleMs); };
  const step = Math.max(200, Math.floor(height() * 0.6));
  /** Down the page once; false when it is too long to reach the end. */
  const walk = async () => {
    for (let y = 0, steps = 0; steps < maxSteps; y += step, steps += 1) {
      await scrollTo(y);
      watched.forEach(look);
      if (y + height() >= root.scrollHeight) return true;
    }
    return false;
  };
  let whole = await walk();
  // Some pages add their text while they are scrolled: what the first walk brought in is looked at in a second.
  if (whole && gather() > 0) whole = await walk();

  // A slow transition is not a defect: go back to each suspect, wait longer and look again.
  const suspects = watched.filter((i) => (i.seen && !i.shown) || isCovered(i)).slice(0, 40);
  for (const item of suspects) {
    item.el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    await wait(item.shown ? settleMs : 900);
    look(item);
  }
  await scrollTo(0);
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });

  const rootClipsX = [root, document.body].some((n) => n && ['hidden', 'clip'].includes(style(n).overflowX));
  const moving = (el) => chain(el).some((n) => n.getAnimations().some((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity));

  /** The first thing that cuts a line of `el` in two, or null. */
  const cutOf = (el) => {
    const lines = linesOf(el);
    // Called with the page at the top: what sticks out above it can never be scrolled into view.
    const above = Math.max(0, ...lines.map((r) => (r.top < -2 && r.bottom > 2 ? -r.top : 0)));
    if (above > Math.min(...lines.map((r) => r.height)) * 0.3) return { px: above, axis: 'above', by: 'the top of the window', excused: excusedAs(el) };
    let transformed = false;
    for (const n of chain(el)) {
      if (n === document.body || n === root) break;
      const s = style(n);
      const box = n.getBoundingClientRect();
      const clipsX = ['hidden', 'clip'].includes(s.overflowX);
      const clipsY = ['hidden', 'clip'].includes(s.overflowY);
      if (['auto', 'scroll'].includes(s.overflowX) || ['auto', 'scroll'].includes(s.overflowY)) return null;
      if ((clipsX || clipsY) && box.width > 2 && box.height > 2) {
        const inside = (r) => r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom;
        if (lines.some(inside)) {
          const worst = lines.reduce((w, r) => {
            const x = clipsX && inside(r) ? Math.max(r.right - box.right, box.left - r.left) : 0;
            const below = r.bottom - box.bottom;
            const y = clipsY && below > r.height * 0.3 ? below : 0;
            if (x > 2 && x > w.px) return { px: x, axis: 'sideways' };
            return y > w.px ? { px: y, axis: 'below its box' } : w;
          }, { px: 0, axis: '' });
          if (worst.px > 0) {
            const clamp = [el, n].some((e) => style(e).textOverflow === 'ellipsis' || !['none', ''].includes(style(e).webkitLineClamp || 'none'));
            const excused = clamp ? 'shortened on purpose (ellipsis or line clamp)' : transformed ? 'inside a moved track (a carousel)' : moving(el) ? 'in an endless animation' : excusedAs(el);
            return { ...worst, by: nameOf(n), excused };
          }
        }
      }
      if (s.transform !== 'none') transformed = true;
    }
    if (rootClipsX) {
      const px = Math.max(0, ...lines.map((r) => (r.left < width - 2 ? r.right - width : 0)));
      if (px > 2) return { px, axis: 'sideways', by: 'the edge of the page', excused: transformed ? 'inside a moved track (a carousel)' : excusedAs(el) };
    }
    return null;
  };

  const texts = watched.map((item) => {
    const covered = isCovered(item);
    const cut = item.shown ? cutOf(item.el) : null;
    if (!(item.seen && !item.shown) && !covered && !cut) return null;
    return {
      el: nameOf(item.el), text: ownText(item.el).map((n) => n.textContent).join(' ').slice(0, 200),
      seen: item.seen, shown: item.shown, how: item.how, covered, coveredBy: item.coveredBy, cut,
      outOfFlow: outOfFlow(item.el), excused: excusedAs(item.el), allowed: allowedBy(item.el),
    };
  }).filter(Boolean);

  const broken = [];
  const pictures = [...document.images];
  await Promise.race([Promise.all(pictures.map((i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; })))), wait(3000)]);
  for (const img of pictures) {
    if (!img.complete || img.naturalWidth > 0 || img.getClientRects().length === 0) continue;
    const ok = await Promise.race([img.decode().then(() => true, () => false), wait(1000).then(() => false)]);
    if (!ok) broken.push({ el: nameOf(img), src: img.getAttribute('src') ?? '', allowed: allowedBy(img) });
  }

  const scrollWidth = Math.max(root.scrollWidth, document.body?.scrollWidth ?? 0);
  let wide = [];
  if (scrollWidth > width + 1) {
    const reach = (el) => Math.max(el.getBoundingClientRect().right, ...linesOf(el).map((r) => r.right)) + window.scrollX;
    const held = (el) => chain(el).slice(1).some((n) => n !== document.body && n !== root && style(n).overflowX !== 'visible');
    const over = [...document.body.querySelectorAll('*')].filter((el) => el.getClientRects().length > 0 && style(el).position !== 'fixed' && reach(el) > width + 1 && !held(el));
    const set = new Set(over);
    wide = over.filter((el) => !chain(el).slice(1).some((n) => set.has(n))).slice(0, 10).map((el) => ({ el: nameOf(el), right: reach(el), allowed: allowedBy(el) }));
  }

  // An app often scrolls inside its own main area: the page is then never too wide, and what sticks out is there.
  const areas = [...(document.body?.querySelectorAll('*') ?? [])].filter((el) => {
    const s = style(el);
    return ['auto', 'scroll'].includes(s.overflowX) && s.visibility === 'visible' && ['none', '', undefined].includes(s.scrollSnapType) && el.scrollWidth > el.clientWidth + 1
      && el.clientWidth >= width * 0.8 && el.clientHeight >= 60 && !chain(el).slice(1).some((n) => n !== document.body && n !== root && ['auto', 'scroll', 'hidden'].includes(style(n).overflowX) && n.clientWidth < width * 0.8);
  });
  const inner = areas.slice(0, 20).map((area) => {
    const box = area.getBoundingClientRect();
    const edge = box.left + area.clientLeft + area.clientWidth;
    const reach = (el) => Math.max(el.getBoundingClientRect().right, ...linesOf(el).map((r) => r.right)) + area.scrollLeft;
    const held = (el) => { const up = chain(el).slice(1); return up.slice(0, up.indexOf(area)).some((n) => style(n).overflowX !== 'visible'); };
    const over = [...area.querySelectorAll('*')].filter((el) => el.getClientRects().length > 0 && style(el).position !== 'fixed' && reach(el) > edge + 1 && !held(el));
    const set = new Set(over);
    const outer = over.filter((el) => !chain(el).slice(1).some((n) => set.has(n)));
    // Slides: each part fits by itself and they stand side by side. A low box counts only for the running text in it.
    const parts = (el) => (el.getBoundingClientRect().width > area.clientWidth + 1 ? [...el.children] : [el]).filter((c) => c.getClientRects().length > 0);
    const slides = outer.length > 0 && outer.every((el) => { const p = parts(el); return p.length > 0 && p.every((c) => c.getBoundingClientRect().width <= area.clientWidth + 1) && (p[0] === el || (p.length > 1 && Math.abs(p[0].getBoundingClientRect().top - p[1].getBoundingClientRect().top) < 2)); });
    const prose = over.some((el) => ownText(el).some((t) => t.textContent.trim().length > 80) && !el.closest('table, pre, code, svg') && linesOf(el).some((r) => r.width > width));
    if (area.clientHeight < height() * 0.5 && !prose) return null;
    return { slides, el: nameOf(area), width: area.clientWidth, scrollWidth: area.scrollWidth, allowed: allowedBy(area), wide: outer.slice(0, 10).map((el) => ({ el: nameOf(el), right: reach(el), allowed: allowedBy(el) })) };
  }).filter(Boolean);

  const visibleMedia = [...document.querySelectorAll('img, svg, video, canvas, iframe')].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width * r.height > 100 && !invisible(el)?.startsWith('o') && style(el).visibility === 'visible' && (el.localName !== 'img' || el.naturalWidth > 0);
  }).length;
  probe.remove();

  const fills = (el) => {
    const r = el.getBoundingClientRect();
    return Math.min(r.width, width) * Math.min(r.height, height()) > width * height() * 0.5;
  };
  const frames = [...document.querySelectorAll('iframe, frame')].filter((el) => !allowedBy(el));
  const components = [...document.querySelectorAll('*')].filter((el) => el.shadowRoot && !allowedBy(el));
  const [large, small] = [(list) => list.filter(fills).length, (list) => list.filter((el) => !fills(el)).length];

  return {
    viewportWidth: width, scrollWidth, scrollHeight: root.scrollHeight,
    hasViewportMeta: Boolean(document.querySelector('meta[name="viewport"]')),
    refresh: [...document.querySelectorAll('meta')].filter((m) => /^refresh$/i.test(m.getAttribute('http-equiv') ?? '')).map((m) => m.getAttribute('content') ?? '').find((c) => /url/i.test(c)) ?? null,
    texts, images: broken, wide, inner,
    visibleChars: watched.filter((i) => i.shown).reduce((n, i) => n + ownText(i.el).reduce((m, t) => m + t.textContent.trim().length, 0), 0),
    visibleMedia,
    notMeasured: {
      'embedded frames that fill most of the window (their content is not read)': large(frames),
      'web components that fill most of the window (their content is not read)': large(components),
      'text elements beyond the first 4000': known.size - watched.length,
      'page taller than the walk (the lower part was not looked at)': whole ? 0 : 1,
    },
    notRead: { 'embedded frames': small(frames), 'web components': small(components) },
  };
}
