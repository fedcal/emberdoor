/**
 * A strict stand-in for React Native, to draw the screens in Node.js with no DOM. It has only the
 * components, props, roles and styles that React Native 0.89.1 documents in its own types and that the
 * screens use, and it throws at anything else. It is not React Native: it shows that a screen asks for
 * nothing a native platform lacks, not that the result looks right there.
 * A new name goes here only after it was found in React Native's types.
 */
import { createElement, useState } from 'react';

const ROLES = new Set(['alert', 'article', 'banner', 'button', 'cell', 'checkbox', 'columnheader', 'contentinfo', 'definition', 'form', 'group', 'heading', 'img', 'link', 'list', 'listitem', 'main', 'navigation', 'progressbar', 'radio', 'radiogroup', 'region', 'row', 'rowgroup', 'rowheader', 'status', 'table', 'term']);
const SHARED = ['children', 'id', 'role', 'style', 'aria-label', 'aria-labelledby', 'aria-hidden', 'accessibilityLanguage'];
const PROPS = {
  View: [...SHARED, 'aria-live', 'aria-busy', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext', 'tabIndex', 'onLayout', 'ref'],
  ScrollView: [...SHARED, 'contentContainerStyle', 'aria-busy', 'tabIndex'],
  Text: [...SHARED, 'onPress'],
  Pressable: [...SHARED, 'aria-checked', 'aria-expanded', 'disabled', 'onPress', 'onHoverIn', 'onHoverOut', 'onFocus', 'onBlur'],
  Modal: ['children', 'visible', 'transparent', 'animationType', 'onRequestClose', 'onDismiss'], // `onDismiss` is called on iOS and by the web, so nothing may depend on it alone.
  ActivityIndicator: [...SHARED, 'animating', 'color', 'size', 'hidesWhenStopped'],
  TextInput: [...SHARED, 'value', 'multiline', 'onChangeText', 'onSubmitEditing', 'submitBehavior', 'autoComplete', 'autoCapitalize', 'autoCorrect', 'spellCheck'],
};
const BOX = ['alignItems', 'alignSelf', 'opacity', 'backgroundColor', 'borderBottomColor', 'borderBottomWidth', 'borderColor', 'borderLeftColor', 'borderLeftWidth', 'borderRadius', 'borderRightColor', 'borderRightWidth', 'borderStyle', 'borderTopColor', 'borderTopLeftRadius', 'borderTopRightRadius', 'borderTopWidth', 'borderWidth', 'bottom', 'boxShadow', 'columnGap', 'flex', 'flexBasis', 'flexDirection', 'flexGrow', 'flexShrink', 'flexWrap', 'gap', 'height', 'justifyContent', 'left', 'marginRight', 'marginTop', 'maxWidth', 'minHeight', 'minWidth', 'overflow', 'padding', 'paddingBottom', 'paddingHorizontal', 'paddingLeft', 'paddingRight', 'paddingTop', 'paddingVertical', 'pointerEvents', 'position', 'right', 'rowGap', 'top', 'transform', 'width', 'zIndex'];
const TEXT = [...BOX, 'color', 'fontFamily', 'fontSize', 'fontStyle', 'fontWeight', 'letterSpacing', 'lineHeight', 'textAlign', 'textDecorationLine'];
/** What is said with a word; every other text value is a colour, a percentage or `auto`. */
const WORDS = {
  position: ['absolute', 'relative'], flexDirection: ['row', 'column'], flexWrap: ['wrap', 'nowrap'], alignItems: ['center', 'flex-start', 'stretch'], alignSelf: ['center', 'flex-start', 'stretch'], justifyContent: ['center', 'flex-start', 'space-between'], borderStyle: ['dashed'], overflow: ['hidden'], pointerEvents: ['none'],
  fontWeight: ['300', '400', '500', '600', '700'], textAlign: ['center', 'left', 'right'], textDecorationLine: ['underline', 'line-through'], fontStyle: ['italic'], fontFamily: ['monospace'],
};

/** A shadow is a list of these, and a transform a list of one name each. */
const SHADOW = ['offsetX', 'offsetY', 'blurRadius', 'spreadDistance', 'color', 'inset'];
const LISTS = { boxShadow: (one) => Object.keys(one).every((key) => SHADOW.includes(key)), transform: (one) => ['rotate', 'scale'].includes(Object.keys(one).join()) };

const flat = (style) => (Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : style || {});

/** What a button looks like can depend on whether it is pressed: both are looked at. */
function check(name, props) {
  for (const [prop, value] of Object.entries(props)) if (value !== undefined && !PROPS[name].includes(prop)) throw new Error(`${name} has no prop ${prop} on every platform`);
  if (props.contentContainerStyle) check('View', { style: props.contentContainerStyle });
  if (props.role !== undefined && !ROLES.has(props.role)) throw new Error(`${name}: role ${props.role}`);
  if (typeof props.style === 'function') { for (const pressed of [false, true]) check(name, { ...props, style: props.style({ pressed }) }); return; }
  for (const [key, value] of Object.entries(flat(props.style))) {
    if (!(name === 'Text' || name === 'TextInput' ? TEXT : BOX).includes(key)) throw new Error(`${name} has no style ${key}`);
    if (Array.isArray(value) && !(LISTS[key] && value.length > 0 && value.every(LISTS[key]))) throw new Error(`${name}: style ${key}`);
    if (typeof value === 'string' && !(WORDS[key]?.includes(value) || /^(#[0-9a-f]{6}|rgba\(\d+, \d+, \d+, [\d.]+\)|transparent|[\d.]+%|auto)$/.test(value))) throw new Error(`${name}: style ${key}: ${value}`);
  }
}

const TAGS = { View: 'x-view', ScrollView: 'x-view', ActivityIndicator: 'x-view', Text: 'x-text', Pressable: 'x-view', TextInput: 'x-input' };
const component = (name) => function StandIn(props) {
  check(name, props);
  return createElement(TAGS[name], { id: props.id, role: props.role }, props.children);
};

export const View = component('View');
export const ScrollView = component('ScrollView');
export const Text = component('Text');
export const Pressable = component('Pressable');
export const TextInput = component('TextInput');
export const ActivityIndicator = component('ActivityIndicator');
export function Modal(props) { check('Modal', props); return props.visible ? props.children : null; }
export const StyleSheet = { create: (styles) => styles };
export const useColorScheme = () => useState('dark')[0];
/** `size` can be set by a test, to draw a narrow window and a wide one. */
export const size = { width: 1280, height: 800 };
export const useWindowDimensions = () => size;
