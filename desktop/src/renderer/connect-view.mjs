import { connectionOf } from './connection.mjs';
import { badge, h, message } from './dom.mjs';

const TONE = { connected: 'success', 'not-connected': 'warning', unchecked: 'neutral' };

const wordsOf = (app) => (text) => text[app.state.settings.language];

/** A titled list of items: sentences, then the commands or names to copy, which are never translated. */
function part(app, { part: name, items }, heading) {
  if (items.length === 0) return null;
  const say = wordsOf(app);
  const entry = ({ texts, code }) => h('li', {}, texts.map((text) => h('p', {}, say(text))), code.map((line) => h('pre', { class: 'command', lang: 'en' }, h('code', {}, line))));
  return h('div', { class: 'part', 'data-part': name }, h(heading, {}, app.t(`connect.part.${name}`)), h(name === 'steps' ? 'ol' : 'ul', {}, items.map(entry)));
}

function guideBody(app, guide) {
  const { t, act } = app;
  const link = ({ id, title, read }) => h('li', {},
    h('button', { type: 'button', id: `link-${guide.id}-${id}`, lang: 'en', onclick: () => act('guides.open', { id }, () => {}) }, title),
    h('p', { class: 'help' }, t('connect.link.read', { date: read })));
  return h('div', { class: 'guide', id: `guide-${guide.id}` },
    guide.sections.map((s) => part(app, s, 'h4')),
    guide.links.length > 0 && h('div', { class: 'part' }, h('h4', {}, t('connect.links')), h('ul', { class: 'links' }, guide.links.map(link))));
}

function platform(app, guide) {
  const { t, state } = app;
  const open = state.openGuide === guide.id;
  const { state: connection, why } = connectionOf(guide.id, state);
  const name = wordsOf(app)(guide.name);
  const verb = open ? 'connect.hide' : 'connect.show';
  return h('article', { 'data-platform': guide.id, 'data-connection': connection },
    h('h3', {}, name),
    h('p', {}, badge(TONE[connection], t(`connect.state.${connection}`))),
    h('p', { class: 'help' }, t(`connect.why.${why}`)),
    h('p', {}, wordsOf(app)(guide.summary)),
    h('button', {
      type: 'button', id: `toggle-${guide.id}`, 'aria-expanded': String(open), 'aria-controls': open ? `guide-${guide.id}` : null,
      'aria-label': t(`${verb}.name`, { name }), onclick: () => app.change({ openGuide: open ? null : guide.id }),
    }, t(verb)),
    open && guideBody(app, guide));
}

export function connectView(app) {
  const { t, state: { guides } } = app;
  if (!guides) return message('warning', t('connect.unreadable'));
  const say = wordsOf(app);
  return [
    guides.fixture && message('info', t('connect.fixture')),
    h('p', {}, t('connect.explain')),
    h('p', {}, say(guides.common.costs)),
    h('section', { 'aria-labelledby': 'platforms' }, h('h2', { id: 'platforms' }, t('connect.platforms')), guides.guides.map((guide) => platform(app, guide))),
    h('section', { 'aria-labelledby': 'unavailable' }, h('h2', { id: 'unavailable' }, t('connect.unavailable')),
      h('ul', { class: 'checks' }, guides.unavailable.map(({ id, name, reason }) => h('li', { 'data-unavailable': id }, h('strong', {}, say(name)), h('p', {}, say(reason)))))),
    h('section', { 'aria-labelledby': 'before' }, h('h2', { id: 'before' }, t('connect.before')), guides.common.sections.map((s) => part(app, s, 'h3'))),
    h('p', { class: 'help' }, t('connect.checkedOn', { date: guides.checkedOn })),
  ];
}
