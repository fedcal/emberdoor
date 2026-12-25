/**
 * The pictures of the window that come as nodes, and what makes them move. The policy of the page refuses a style block
 * with text in it and every way of parsing HTML: nodes are made one by one, and a sheet goes in as a sheet.
 */
import { createElement, useLayoutEffect, useRef } from 'react';

/** React's name of an attribute: `stroke-width` is `strokeWidth` there. Those of our own stay as they are. */
const nameOf = (name) => (name === 'class' ? 'className' : /^(?:data|aria)-/.test(name) ? name : name.replace(/-([a-z])/g, (all, letter) => letter.toUpperCase()));
const elementOf = (node, i) => (typeof node === 'string' ? node
  : createElement(node.tag, { key: i, ...Object.fromEntries(Object.entries(node.attributes).map(([name, value]) => [nameOf(name), value])) }, ...node.children.map(elementOf)));

export const Drawing = ({ nodes }) => nodes.map(elementOf);

const adopted = new Set();
/** Once for each sheet, for as long as the window is open. */
function adopt(text) {
  if (adopted.has(text)) return;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(text);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  adopted.add(text);
}

export function useDrawings({ sheet, motion }) {
  const root = useRef(null);
  const moving = useRef(null);
  useLayoutEffect(() => {
    adopt(sheet);
    moving.current = motion(root.current);
    return () => moving.current.stop();
  }, [sheet, motion]);
  useLayoutEffect(() => { moving.current.scan(); });
  return root;
}
