// The animated logo: one SVG that plays once and stops on the logo. With reduced motion only the logo is there.
import { MARK } from '../../../brand/source/marks.mjs';
import { document, room, scene } from './art.mjs';

const swap = (text, from, to) => { if (!text.includes(from)) throw new Error(`the scene changed, "${from}" is not there: update the animated logo`); return text.replace(from, to); };
const STYLE = `<style>@media (prefers-reduced-motion:no-preference){.mark{animation:mark .9s cubic-bezier(.2,.8,.2,1) both}.node{animation:node 1.1s .55s cubic-bezier(.2,.8,.2,1) both}.glow{animation:mark 1.2s .8s ease-out both}.ring{animation:mark .9s cubic-bezier(.2,.7,.2,1) both}.r1{animation-delay:1.3s}.r2{animation-delay:1.45s}.r3{animation-delay:1.6s}}@keyframes mark{from{opacity:0}}@keyframes node{from{opacity:0;transform:translateY(9px)}}</style>`;

export function animated() {
  const size = 620; const k = size / 32; const cx = 540; const floor = 800; const { x, y } = MARK.echo;
  // The picture is complete without the style: the style only says how each part arrives.
  const still = scene('an', { cx, floor, size, echoes: 3, step: 1.24 });
  const rings = [3, 2, 1].reduce((s, i) => swap(s, `<g transform="translate(${cx} ${floor})`, `<g class="ring r${i}" transform="translate(${cx} ${floor})`), still);
  const lit = swap(rings, 'fill="url(#an-f)"', 'class="glow" fill="url(#an-f)"').replace('fill="url(#an-h)"', 'class="glow" fill="url(#an-h)"');
  const at = `<g transform="translate(${cx - x * k} ${floor - y * k})`; const node = swap(lit, 'fill="url(#anm-c)"', 'class="node" fill="url(#anm-c)"');
  return document(1080, 1080, STYLE + room('ar', 1080, 1080, { x: cx, y: 660 }) + swap(node, at, at.replace('<g ', '<g class="mark" ')), 'Logo');
}
export const animatedPage = (svg) => `<!DOCTYPE html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Logo animato</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:20px;background:#0b0c0f;color:#e6e8ed;font:1rem/1.5 system-ui,sans-serif}svg{width:min(92vw,80vh);height:auto;border-radius:24px}button{font:inherit;min-height:44px;padding:0 20px;border-radius:12px;border:1px solid #7f838e;background:#272a31;color:inherit;cursor:pointer}button:focus-visible{outline:3px solid #f0b48a;outline-offset:3px}</style></head>
<body><div id="stage">${svg}</div><button type="button">Rivedi</button>
<script>const stage=document.getElementById('stage');document.querySelector('button').addEventListener('click',()=>{const copy=stage.firstElementChild.cloneNode(true);stage.replaceChildren(copy)});</script></body></html>
`;
