// What a person asked about movement and glass, and the light that follows the pointer.
// The two choices are kept in this browser; astro.config.mjs sets them again before the first paint.
const root = document.documentElement;
const system = matchMedia('(prefers-reduced-motion: reduce)');
const listeners: ((moves: boolean) => void)[] = [];

export const still = () => system.matches || root.dataset.motion === 'off';
export const onMotion = (f: (moves: boolean) => void) => listeners.push(f);
const tell = () => listeners.forEach((f) => f(!still()));
system.addEventListener('change', tell);

const keep = (name: string, off: boolean) => {
  try {
    if (off) localStorage.setItem(`emberdoor-${name}`, 'off');
    else localStorage.removeItem(`emberdoor-${name}`);
  } catch {
    // Storage is refused: the choice holds for this page only.
  }
};

export function controls(bar: HTMLElement) {
  bar.querySelectorAll<HTMLButtonElement>('button').forEach((button) => {
    const name = button.dataset.look ?? '';
    const paint = () => button.setAttribute('aria-pressed', String(root.dataset[name] === 'off'));
    button.addEventListener('click', () => {
      const off = root.dataset[name] !== 'off';
      if (off) root.dataset[name] = 'off';
      else delete root.dataset[name];
      keep(name, off);
      paint();
      if (name === 'motion') tell();
    });
    paint();
  });
  bar.hidden = false;
}

/** The light inside a sheet, and the depth of the picture, follow a mouse. Touch and keyboard have the edge light. */
export function pointer() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  addEventListener('pointermove', (event) => {
    if (still() || !(event.target instanceof Element)) return;
    const sheet = event.target.closest<HTMLElement>('.sheet--press');
    if (sheet) {
      const box = sheet.getBoundingClientRect();
      sheet.style.setProperty('--mx', `${Math.round(event.clientX - box.left)}px`);
      sheet.style.setProperty('--my', `${Math.round(event.clientY - box.top)}px`);
    }
    const welcome = event.target.closest<HTMLElement>('.welcome');
    if (welcome) {
      welcome.style.setProperty('--px', (event.clientX / innerWidth - 0.5).toFixed(3));
      welcome.style.setProperty('--py', (event.clientY / innerHeight - 0.5).toFixed(3));
    }
  }, { passive: true });
}

/** A table wider than its page scrolls inside its own box: the arrow keys need a stop there in every browser. */
export function tables() {
  const all = [...document.querySelectorAll<HTMLElement>('.sl-markdown-content table')];
  const stops = () => all.forEach((table) => {
    if (table.scrollWidth > table.clientWidth) table.tabIndex = 0;
    else table.removeAttribute('tabindex');
  });
  stops();
  addEventListener('resize', stops, { passive: true });
}

/** With motion switched off here, the change of page does not move either. */
export function pages() {
  for (const name of ['pageswap', 'pagereveal']) {
    addEventListener(name, (event) => {
      if (still()) (event as Event & { viewTransition?: { skipTransition(): void } }).viewTransition?.skipTransition();
    });
  }
}
