/**
 * Enough of React and of React Native to press what a piece draws and to draw it again, in Node.js with no DOM and no
 * further package. A test bundles the pieces with `react`, `react/jsx-runtime` and `react-native` all pointing here.
 * State belongs to a place in the tree (the types and keys that lead to it), as in React, so the `path` of a drawn node
 * tells whether React would keep it or make a new one. It is not React: there is no effect hook, there is one context value, the state of what is
 * no longer drawn is kept, and the order and number of hooks are not checked.
 */
let context = null;
let running = null;

export const Fragment = 'Fragment';
export const jsx = (type, props, key) => ({ type, props: props ?? {}, key });
export const jsxs = jsx;
export const createElement = (type, { key, ...props } = {}, ...children) => jsx(type, children.length ? { ...props, children: children.length === 1 ? children[0] : children } : props, key);
export const createContext = () => ({});
export const useContext = () => context;
export const Children = { map: (children, one) => [children].flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false).map(one) };

export function useState(first) {
  const { states, path, at } = running;
  const slot = `${path}#${at.next}`;
  at.next += 1;
  if (!states.has(slot)) states.set(slot, typeof first === 'function' ? first() : first);
  return [states.get(slot), (value) => states.set(slot, typeof value === 'function' ? value(states.get(slot)) : value)];
}

/** For the adapter of the window, which a test may bundle with the pieces: nothing subscribes here. */
export const useSyncExternalStore = (subscribe, read) => read();
export const useRef = (current) => ({ current });
export const useLayoutEffect = () => {};
export const StyleSheet = { create: (styles) => styles };

export const View = 'View';
export const Text = 'Text';
export const Pressable = 'Pressable';
export const TextInput = 'TextInput';
export const ScrollView = 'ScrollView';
export const ActivityIndicator = 'ActivityIndicator';
export const Modal = 'Modal';

const nameOf = (type) => (typeof type === 'function' ? type.name : type);

/** The nodes that the platform would have for `element`, each with its `path`. A text is a node of its own. */
function drawn(element, path, states) {
  if (element === null || element === undefined || typeof element === 'boolean') return [];
  if (Array.isArray(element)) return element.flatMap((one, i) => drawn(one, `${path}/${one?.key ?? i}`, states));
  if (typeof element !== 'object') return [{ text: String(element), path }];
  const { type, props } = element;
  const here = `${path}>${nameOf(type)}:${element.key ?? ''}`;
  if (typeof type === 'function') {
    const before = running;
    running = { states, path: here, at: { next: 0 } };
    const made = type(props);
    running = before;
    return drawn(made, here, states);
  }
  const children = drawn(props.children, here, states);
  return type === Fragment ? children : [{ type, props, path: here, children }];
}

const all = (nodes) => nodes.flatMap((node) => [node, ...all(node.children ?? [])]);

/**
 * `Piece` with `props`, under the interface `value`. `find(predicate)` draws again, with what was pressed or measured
 * since, and returns the nodes that answer to it.
 */
export function mount(Piece, props, value) {
  const states = new Map();
  const find = (predicate) => {
    context = value;
    return all(drawn(jsx(Piece, props), '', states)).filter(predicate);
  };
  return { find, words: () => find((node) => node.text !== undefined).map((node) => node.text).join('\n') };
}

/** The styles of a node as one object. */
export const styleOf = (node) => [node.props.style].flat(Infinity).reduce((sum, one) => ({ ...sum, ...one }), {});
