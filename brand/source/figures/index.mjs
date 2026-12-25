/**
 * The figures of the agents: text of SVG and CSS, with no dependency. Approved, drawing and movements, on
 * 2026-12-25. The movement is on by default: see "The figures of the agents" in docs/design/desktop-app.md.
 */
export { MOVEMENTS, poseAfter, STATES, walkAfter } from './events.mjs';
export { desk, face, marksOf, portrait, sheet } from './figure.mjs';
export { figureMotion } from './motion.mjs';
export { figureStyle } from './style.mjs';
export { TRADES, tradeOf } from './trades.mjs';
