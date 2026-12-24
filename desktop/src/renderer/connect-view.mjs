import { connectionOf } from './connection.mjs';
import { badge, h, message } from './dom.mjs';

const TONE = { connected: 'success', 'not-connected': 'warning', unchecked: 'neutral' };
const PARTS = ['permissions', 'check', 'disconnect', 'paid', 'missing'];

function guideBody(app, guide, say) {
  const { t, act } = app;
  const part = (name, tag = 'ul') => guide[name].length > 0 && h('section', { class: 'guide-part' }, h('h4', {}, t(`connect.${name}`)), h(tag, {}, guide[name].map((text) => h('li', {}, say(text)))));
  const link = ({ id, name }) => h('button', { type: 'button', id: `link-${id}`, onclick: () => act('guides.open', { id }, () => {}) }, say(name));
  return h('div', { class: 'guide', id: `guide-${guide.id}` },
    part('steps', 'ol'), PARTS.map((name) => part(name)),
    guide.links.length > 0 && h('div', {}, h('h4', {}, t('connect.links')), h('div', { class: 'actions' }, guide.links.map(link))));
}

function platform(app, guide) {
  const { t, state } = app;
  const say = (text) => text[state.settings.language];
  const open = state.openGuide === guide.id;
  const { state: connection, why } = connectionOf(guide.id, state);
  const name = say(guide.name);
  const verb = open ? 'connect.hide' : 'connect.show';
  return h('article', { 'data-platform': guide.id, 'data-connection': connection },
    h('h3', {}, name),
    h('p', {}, badge(TONE[connection], t(`connect.state.${connection}`))),
    h('p', { class: 'help' }, t(`connect.why.${why}`)),
    h('button', {
      type: 'button', id: `toggle-${guide.id}`, 'aria-expanded': String(open), 'aria-controls': open ? `guide-${guide.id}` : null,
      'aria-label': t(`${verb}.name`, { name }), onclick: () => app.change({ openGuide: open ? null : guide.id }),
    }, t(verb)),
    open && guideBody(app, guide, say));
}

export function connectView(app) {
  const { t, state: { guides } } = app;
  if (!guides) return message('warning', t('connect.unreadable'));
  return [
    h('p', {}, t('connect.explain')),
    guides.fixture && message('info', t('connect.fixture')),
    h('h2', { class: 'hidden' }, t('connect.view')),
    guides.guides.map((guide) => platform(app, guide)),
  ];
}
