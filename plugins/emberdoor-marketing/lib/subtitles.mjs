// SRT and WebVTT cues, and what can be measured on them.
const TIME = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{3})/;
const seconds = (m) => Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;

/** { cues: [{ n, start, end, lines }] } or { error }. */
export function parseSubtitles(source) {
  const blocks = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const cues = [];
  for (const block of blocks) {
    if (/^(WEBVTT|NOTE|STYLE|REGION)\b/.test(block)) continue;
    const lines = block.split('\n');
    const at = lines.findIndex((l) => l.includes('-->'));
    if (at === -1) return { error: `a block without a time line: ${JSON.stringify(lines[0].slice(0, 40))}` };
    const [a, b] = lines[at].split('-->').map((p) => TIME.exec(p.trim()));
    if (!a || !b) return { error: `a time line that cannot be read: ${JSON.stringify(lines[at])}` };
    const text = lines.slice(at + 1).map((l) => l.replace(/<[^>]*>|\{\\[^}]*\}/g, '').trim()).filter(Boolean);
    cues.push({ n: cues.length + 1, start: seconds(a), end: seconds(b), lines: text });
  }
  return cues.length ? { cues } : { error: 'no cues' };
}

const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(3).padStart(6, '0')}`;

/** [{ cue, message }] for order, length of the video, reading speed, line length and lines. */
export function measureCues(cues, { duration, maxChars, maxLines, maxCps }) {
  const out = [];
  const say = (cue, message) => out.push({ cue: `cue ${cue.n} at ${clock(cue.start)}`, message });
  cues.forEach((cue, i) => {
    const shown = cue.end - cue.start;
    if (shown <= 0) say(cue, 'ends before it starts');
    const next = cues[i + 1];
    if (next && next.start < cue.end) say(cue, `overlaps cue ${next.n}`);
    if (duration !== undefined && cue.end > duration) say(cue, `ends at ${clock(cue.end)}, after the video (${clock(duration)})`);
    const characters = cue.lines.join(' ').length;
    if (shown > 0 && characters / shown > maxCps) say(cue, `${(characters / shown).toFixed(1)} characters a second, over ${maxCps}`);
    const longest = Math.max(0, ...cue.lines.map((l) => [...l].length));
    if (longest > maxChars) say(cue, `a line of ${longest} characters, over ${maxChars}`);
    if (cue.lines.length > maxLines) say(cue, `${cue.lines.length} lines, over ${maxLines}`);
  });
  return out;
}

const words = (s) => (s.normalize('NFC').toLowerCase().replace(/[’]/g, "'").match(/\d+(?:[.,]\d+)*|[\p{L}]+(?:'[\p{L}]+)*/gu) ?? []);

/** Words only in the script and only in the subtitles, by longest common subsequence. */
export function wordDifferences(script, spoken) {
  const a = words(script);
  const b = words(spoken);
  if (a.length * b.length > 4e7) return { tooLong: true };
  const table = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const missing = [];
  const added = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { i += 1; j += 1; }
    else if (j >= b.length || (i < a.length && table[i + 1][j] >= table[i][j + 1])) missing.push(a[i++]);
    else added.push(b[j++]);
  }
  return { missing, added };
}
