// Integrated loudness and true peak, from the ffmpeg the person already has. Nothing is
// installed or bundled; arguments are a list, never a shell line, and the run has a time limit.
import { spawnSync } from 'node:child_process';

/** Reads the summary that ffmpeg's ebur128 filter prints with peak=true. */
export function parseEbur128(log) {
  const summary = log.slice(log.lastIndexOf('Summary:'));
  const integrated = /\bI:\s*(-?\d+(?:\.\d+)?) LUFS/.exec(summary)?.[1];
  const peak = /\bPeak:\s*(-?\d+(?:\.\d+)?) dBFS/.exec(summary)?.[1];
  return integrated === undefined || peak === undefined ? null : { integrated: Number(integrated), truePeak: Number(peak) };
}

export function measureLoudness(file, command = 'ffmpeg', timeout = 120000) {
  const r = spawnSync(command, ['-hide_banner', '-nostats', '-i', file, '-vn', '-filter_complex', 'ebur128=peak=true', '-f', 'null', '-'],
    { encoding: 'utf8', timeout, maxBuffer: 32 * 1024 * 1024 });
  if (r.error) return { error: r.error.code === 'ENOENT' ? 'ffmpeg is not installed here; loudness needs it' : `ffmpeg did not run: ${r.error.message}` };
  if (r.status !== 0) return { error: `ffmpeg ended with status ${r.status}` };
  return parseEbur128(r.stderr) ?? { error: 'ffmpeg printed no loudness summary' };
}
