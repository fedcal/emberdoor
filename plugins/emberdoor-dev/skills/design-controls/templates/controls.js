/* Emberdoor reference: the keyboard and the states of a menu of actions, a combobox, a busy button and messages.
   Apache-2.0. No dependency. A classic script, so that index.html also works when it is opened from a folder.

   The first part decides and touches no page: (where am I, which key) -> what happens. Tests read it as it is, and
   another framework can keep it. The key maps follow the ARIA Authoring Practices, patterns "Menu Button" and "Combobox". */
(() => {
  const printable = (key, e = {}) => key.length === 1 && key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey;
  const starts = (labels, from, text) => {
    const wanted = text.toLocaleLowerCase();
    const order = labels.map((_, i) => (from + i) % labels.length);
    return order.find((i) => labels[i].toLocaleLowerCase().startsWith(wanted)) ?? -1;
  };

  /** Keys in an open menu. Disabled items keep their place: a person can find them and read why. */
  function menuKey(key, { active, labels, typed = '' }, e = {}) {
    const last = labels.length - 1;
    if (key === 'ArrowDown') return { active: active >= last ? 0 : active + 1 };
    if (key === 'ArrowUp') return { active: active <= 0 ? last : active - 1 };
    if (key === 'Home') return { active: 0 };
    if (key === 'End') return { active: last };
    if (key === 'Escape') return { close: true, back: true };
    if (key === 'Tab') return { close: true, native: true };
    if (key === 'Enter' || key === ' ') return { act: true };
    if (printable(key, e)) {
      const text = typed + key;
      const same = [...text].every((c) => c === text[0]);
      const found = starts(labels, same ? active + 1 : Math.max(active, 0), same ? text[0] : text);
      return { active: found === -1 ? active : found, typed: text };
    }
    return { native: true };
  }

  /** Keys in the field of a combobox. -1 means that the person is in the text, not on a suggestion. */
  function comboboxKey(key, { open, active, count, text }, e = {}) {
    // While Japanese or Chinese is being composed, every key belongs to the text. 229: Safari sends it for the Enter that ends it.
    if (e.isComposing || e.keyCode === 229) return { native: true };
    if (key === 'ArrowDown') {
      if (!open) return { open: true, active: e.altKey ? -1 : 0 };
      return { active: count === 0 || active >= count - 1 ? -1 : active + 1 };
    }
    if (key === 'ArrowUp') {
      if (e.altKey) return { open: false, active: -1 };
      if (!open) return { open: true, active: 'last' };
      return { active: active === -1 ? count - 1 : active - 1 };
    }
    if (key === 'Enter') return open ? { open: false, pick: active >= 0 ? active : undefined, active: -1 } : { native: true };
    if (key === 'Escape') return open ? { open: false, active: -1 } : text ? { clear: true } : { native: true };
    if (key === 'Tab') return { open: false, active: -1, native: true };
    if (['Home', 'End', 'ArrowLeft', 'ArrowRight'].includes(key)) return { active: -1, native: true };
    return { native: true };
  }

  /** Below when there is room, above when there is more room there; and how high the list may be on that side. */
  const GAP = 8; // between the control and the list, and between the list and the edge of the window
  const roomFor = ({ top, bottom }, height, windowHeight) => {
    const [above, below] = [top - GAP, windowHeight - bottom - GAP];
    return below < height && above > below ? { side: 'top', room: above } : { side: 'bottom', room: below };
  };

  // ---------- From here on, the page ----------

  const place = (anchor, popup) => {
    popup.style.maxHeight = ''; // back to the height of the stylesheet, to measure it
    const { side, room } = roomFor(anchor.getBoundingClientRect(), popup.offsetHeight, innerHeight);
    popup.dataset.side = side;
    if (popup.offsetHeight > room) popup.style.maxHeight = `${Math.max(room, 0)}px`;
    popup.dataset.align = 'start';
    if (popup.getBoundingClientRect().right > document.documentElement.clientWidth) popup.dataset.align = 'end';
  };
  const outside = (root, close) => document.addEventListener('pointerdown', (e) => { if (!root.contains(e.target)) close(); });

  /** `<div class="anchor"><button aria-haspopup="menu" aria-expanded="false">…</button><div role="menu" hidden>…</div></div>` */
  function menu(root) {
    const button = root.querySelector('[aria-haspopup="menu"]');
    const popup = root.querySelector('[role="menu"]');
    const items = [...popup.querySelectorAll('[role="menuitem"]')];
    const labels = items.map((i) => i.textContent.trim());
    let typed = '';
    let timer;
    const close = (back) => { popup.hidden = true; button.setAttribute('aria-expanded', 'false'); if (back) button.focus(); };
    const open = (index) => { typed = ''; popup.hidden = false; button.setAttribute('aria-expanded', 'true'); place(button, popup); items.at(index).focus(); };
    items.forEach((i) => { i.tabIndex = -1; });
    button.addEventListener('click', () => (popup.hidden ? open(0) : close(true)));
    button.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      open(e.key === 'ArrowDown' ? 0 : -1);
    });
    popup.addEventListener('keydown', (e) => {
      const next = menuKey(e.key, { active: items.indexOf(document.activeElement), labels, typed }, e);
      if (!next.native) e.preventDefault();
      if (next.typed) { typed = next.typed; clearTimeout(timer); timer = setTimeout(() => { typed = ''; }, 500); }
      if (next.active !== undefined) items[next.active]?.focus();
      if (next.act && !e.repeat) document.activeElement.click(); // the row is not a button: it needs to be told
      if (next.close) close(next.back);
    });
    popup.addEventListener('click', (e) => {
      const item = e.target.closest('[role="menuitem"]');
      if (!item || item.getAttribute('aria-disabled') === 'true') return;
      close(true);
      root.dispatchEvent(new CustomEvent('choose', { detail: item.dataset.action, bubbles: true }));
    });
    outside(root, () => close(false));
  }

  /**
   * An input with suggestions. `load(text)` returns a promise of `[{ label, group }]`. `texts` holds the sentences, so
   * that they can be translated: `loading`, `none(text)`, `found(count)`, `failed`, `unknown(text)`, and `missing` when
   * the field may not stay empty. Returns `check(sending)`: call it before the form is sent.
   */
  function combobox(root, { load, texts }) {
    const input = root.querySelector('[role="combobox"]');
    const popup = root.querySelector('.popup');
    const list = root.querySelector('[role="listbox"]');
    const note = root.querySelector('.popup-note');
    const status = root.querySelector('[role="status"]');
    // `options` are the rows on the screen, always: both change in `fill` and nowhere else.
    let state = { open: false, active: -1, options: [], chosen: input.value.trim(), asked: 0 };
    let slow; // one timer: it belongs to the newest question
    const rows = () => [...list.querySelectorAll('[role="option"]')];

    const draw = () => {
      popup.hidden = !state.open || (state.options.length === 0 && note.hidden); // never an empty box
      input.setAttribute('aria-expanded', String(state.open && state.options.length > 0));
      if (!popup.hidden) place(input, popup);
      rows().forEach((row, i) => { row.dataset.active = String(i === state.active); if (i === state.active) row.scrollIntoView({ block: 'nearest' }); });
      if (state.active >= 0) input.setAttribute('aria-activedescendant', rows()[state.active].id);
      else input.removeAttribute('aria-activedescendant');
    };
    const set = (change) => { state = { ...state, ...change }; draw(); };
    const row = (option, i) => {
      const li = document.createElement('li');
      li.id = `${list.id}-${i}`;
      li.className = 'item';
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(option.label === state.chosen));
      li.append(option.label, document.querySelector('#chosen').content.cloneNode(true));
      return li;
    };
    const fill = (options) => {
      const groups = Map.groupBy(options, (o) => o.group ?? '');
      let i = 0;
      list.replaceChildren(...[...groups].flatMap(([name, members], g) => {
        const items = members.map((o) => row(o, i++));
        if (!name) return items;
        const group = document.createElement('li');
        group.setAttribute('role', 'group');
        group.setAttribute('aria-labelledby', `${list.id}-group-${g}`);
        const title = Object.assign(document.createElement('div'), { id: `${list.id}-group-${g}`, className: 'group-name', textContent: name });
        const inner = document.createElement('ul');
        inner.setAttribute('role', 'none');
        inner.append(...items);
        group.append(title, inner);
        return [group];
      }));
      state = { ...state, options, active: -1 };
    };
    const tell = (text, busy = false) => {
      note.hidden = !text;
      note.querySelector('.spinner').hidden = !busy;
      note.querySelector('span:last-child').textContent = text;
      list.hidden = Boolean(text);
    };
    const show = async (active) => {
      const asked = state.asked + 1; // a slow answer to an old question is thrown away
      const text = input.value.trim();
      clearTimeout(slow);
      slow = setTimeout(() => { fill([]); tell(texts.loading, true); draw(); status.textContent = texts.loading; }, 300);
      set({ open: true, active: -1, asked });
      let options = null;
      try { options = await load(text); } catch { /* told to the person below */ }
      if (asked !== state.asked) return;
      clearTimeout(slow);
      fill(options ?? []);
      const problem = options === null ? texts.failed : options.length === 0 ? texts.none(text) : '';
      tell(problem);
      status.textContent = problem || texts.found(options.length);
      set({ active: !options?.length ? -1 : active === 'last' ? options.length - 1 : active });
    };
    const close = () => {
      clearTimeout(slow);
      fill([]);
      tell('');
      status.textContent = '';
      set({ open: false, asked: state.asked + 1 });
    };
    const take = (label) => { input.value = label; error(input, ''); set({ chosen: label }); };
    const pick = (i) => { take(state.options[i].label); close(); };
    const named = (options, text) => options.find((o) => o.label.toLocaleLowerCase() === text.toLocaleLowerCase());

    /** True when the field may be sent. A name typed in full counts as chosen. The error stands at the field. */
    const check = async (sending = false) => {
      const text = input.value.trim();
      if (text && text !== state.chosen) {
        let found = named(state.options, text);
        let problem = texts.unknown(text);
        if (!found) try { found = named(await load(text), text); } catch { problem = texts.failed; }
        if (input.value.trim() !== text) return false; // changed in the meantime: this answer is about another text
        if (!found) { error(input, problem); return false; }
        take(found.label);
      }
      if (!text && !sending) return !input.hasAttribute('aria-invalid'); // nothing was put right: an error that is there stays
      const missing = text ? '' : texts.missing ?? '';
      error(input, missing);
      return !missing;
    };

    input.addEventListener('input', () => { error(input, ''); set({ chosen: '' }); show(-1); }); // the old error was about the old text
    input.addEventListener('click', () => { if (!state.open) show(-1); });
    input.addEventListener('keydown', (e) => {
      const next = comboboxKey(e.key, { open: state.open, active: state.active, count: state.options.length, text: input.value }, e);
      if (!next.native) e.preventDefault();
      if (next.pick !== undefined) return pick(next.pick);
      if (next.clear) return take('');
      if (next.open === true) return show(next.active);
      if (next.open === false) return close();
      return next.active === undefined ? undefined : set({ active: next.active });
    });
    list.addEventListener('pointerdown', (e) => e.preventDefault()); // the focus stays in the field
    list.addEventListener('click', (e) => { const i = rows().indexOf(e.target.closest('[role="option"]')); if (i >= 0) pick(i); });
    input.addEventListener('blur', async () => {
      const typed = Boolean(input.value.trim());
      const checked = check(); // before the rows go: it reads them first
      close();
      // The person is already elsewhere, so a new error is also announced. That of an empty field was, when the form was sent.
      if (!await checked && typed && document.activeElement !== input) status.textContent = document.getElementById(input.getAttribute('aria-errormessage')).textContent;
    });
    return { check };
  }

  /** Shows, changes or takes away the error of a field. The field keeps what the person typed. */
  function error(input, text) {
    const box = document.getElementById(input.getAttribute('aria-errormessage'));
    box.querySelector('span').textContent = text;
    box.hidden = !text;
    if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    const others = (input.getAttribute('aria-describedby') ?? '').split(' ').filter((id) => id && id !== box.id);
    input.setAttribute('aria-describedby', [...others, ...(text ? [box.id] : [])].join(' '));
  }

  /** Runs `work` once, however often the button is pressed. The button stays where it is, with its words and the focus. */
  async function busy(button, work) {
    if (button.getAttribute('aria-busy') === 'true') return undefined;
    button.setAttribute('aria-busy', 'true');
    button.setAttribute('aria-disabled', 'true');
    try { return await work(); } finally { button.removeAttribute('aria-busy'); button.removeAttribute('aria-disabled'); }
  }

  const cameFrom = new WeakMap();
  /** Changes what a region holds. If the focus was in there it goes back to where the person was, never to nowhere. */
  function replaceIn(region, ...content) {
    const inside = region.contains(document.activeElement);
    if (!inside) cameFrom.set(region, document.activeElement);
    region.replaceChildren(...content);
    if (!inside) return;
    const back = cameFrom.get(region);
    if (back !== document.body) back?.focus();
    if (document.activeElement === document.body) { region.tabIndex = -1; region.focus(); } // what caused it is gone
  }

  /**
   * Puts a message in a region that is already on the page, so that it is announced. It stays until the person closes
   * it or another one takes its place: no message leaves on a timer.
   */
  function say(region, { kind, word, text, action }) {
    const box = document.querySelector('#message').content.cloneNode(true).firstElementChild;
    box.dataset.kind = kind;
    box.querySelector('use').setAttribute('href', `#icon-${kind}`);
    box.querySelector('strong').textContent = `${word}:`;
    box.querySelector('p span').textContent = text;
    const [extra, close] = box.querySelectorAll('button');
    if (action) { extra.textContent = action.label; extra.addEventListener('click', () => { replaceIn(region); action.run(); }); } else extra.remove();
    close.addEventListener('click', () => replaceIn(region));
    replaceIn(region, box);
  }

  globalThis.EmberdoorControls = { menuKey, comboboxKey, roomFor, menu, combobox, error, busy, say };
})();
