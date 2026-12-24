/**
 * A strict stand-in for React Native, to draw the screens in Node.js with no DOM. It has only the
 * components, props, roles and styles that React Native 0.89.1 documents in its own types and that the
 * screens use, and it throws at anything else. It is not React Native: it shows that a screen asks for
 * nothing a native platform lacks, not that the result looks right there.
 * A new name goes here only after it was found in React Native's types.
 */
import { createElement, useState } from 'react';

const ROLES = new Set(['article', 'banner', 'button', 'cell', 'columnheader', 'contentinfo', 'definition', 'form', 'group', 'heading', 'link', 'list', 'listitem', 'main', 'navigation', 'region', 'row', 'rowgroup', 'rowheader', 'status', 'table', 'term']);
const SHARED = ['children', 'id', 'role', 'style', 'aria-label', 'aria-labelledby', 'aria-hidden', 'accessibilityLanguage'];
const PROPS = {
  View: [...SHARED, 'aria-live', 'aria-busy', 'tabIndex'],
  ScrollView: [...SHARED, 'contentContainerStyle', 'aria-busy', 'tabIndex'],
  Text: [...SHARED, 'onPress'],
  Pressable: [...SHARED, 'aria-expanded', 'disabled', 'onPress', 'onHoverIn', 'onHoverOut', 'onFocus', 'onBlur'],
  TextInput: [...SHARED, 'value', 'onChangeText', 'onSubmitEditing', 'submitBehavior', 'autoComplete', 'autoCapitalize', 'autoCorrect', 'spellCheck'],
};
const BOX = ['alignItems', 'alignSelf', 'backgroundColor', 'borderBottomColor', 'borderBottomWidth', 'borderColor', 'borderLeftWidth', 'borderRadius', 'borderTopColor', 'borderTopWidth', 'borderWidth', 'columnGap', 'flex', 'flexBasis', 'flexDirection', 'flexGrow', 'flexShrink', 'flexWrap', 'gap', 'justifyContent', 'left', 'marginRight', 'marginTop', 'maxWidth', 'minHeight', 'minWidth', 'padding', 'paddingBottom', 'paddingHorizontal', 'paddingTop', 'paddingVertical', 'position', 'rowGap', 'top', 'width', 'zIndex'];
const TEXT = [...BOX, 'color', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'textAlign', 'textDecorationLine'];
/** What is said with a word; every other text value is a colour, a percentage or `auto`. */
const WORDS = {
  position: ['absolute', 'relative'], flexDirection: ['row'], flexWrap: ['wrap'], alignItems: ['center', 'flex-start', 'stretch'], alignSelf: ['center'], justifyContent: ['center', 'space-between'],
  fontWeight: ['600', '700'], textAlign: ['center'], textDecorationLine: ['underline'], fontFamily: ['monospace'],
};

const flat = (style) => (Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : style || {});

function check(name, props) {
  for (const [prop, value] of Object.entries(props)) if (value !== undefined && !PROPS[name].includes(prop)) throw new Error(`${name} has no prop ${prop} on every platform`);
  if (props.role !== undefined && !ROLES.has(props.role)) throw new Error(`${name}: role ${props.role}`);
  for (const [key, value] of Object.entries(flat(props.style))) {
    if (!(name === 'Text' || name === 'TextInput' ? TEXT : BOX).includes(key)) throw new Error(`${name} has no style ${key}`);
    if (typeof value === 'string' && !(WORDS[key]?.includes(value) || /^(#[0-9a-f]{6}|\d+%|auto)$/.test(value))) throw new Error(`${name}: style ${key}: ${value}`);
  }
}

const TAGS = { View: 'x-view', ScrollView: 'x-view', Text: 'x-text', Pressable: 'x-view', TextInput: 'x-input' };
const component = (name) => function StandIn(props) {
  check(name, props);
  return createElement(TAGS[name], { id: props.id, role: props.role }, props.children);
};

export const View = component('View');
export const ScrollView = component('ScrollView');
export const Text = component('Text');
export const Pressable = component('Pressable');
export const TextInput = component('TextInput');
export const StyleSheet = { create: (styles) => styles };
/** The width of a phone, in the units of React Native. */
export const useWindowDimensions = () => useState({ width: 390, height: 844, scale: 3, fontScale: 1 })[0];
export const useColorScheme = () => useState('dark')[0];
