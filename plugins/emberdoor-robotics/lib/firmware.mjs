/**
 * Firmware: what the source shows without a tool, what the user's tool says, and the record of a build
 * (REQ-CONS-IND-045, -055). Node standard library only. It states counts; it never says that a coding guideline is met.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { full, isObject, lineOf, own, read, under, withoutComments } from './common.mjs';

const SOURCE = ['**/*.{c,cc,cpp,cxx,h,hpp,ino,S}'];
const PROJECT = ['**/{platformio.ini,sdkconfig,sdkconfig.defaults,west.yml,prj.conf,Cargo.toml,sketch.yaml}', '**/*.{ioc,uvprojx,ewp}'];
const HANDLER = /(?:\bISR\s*\(\s*(\w+)[^)]*\)|\bvoid\s+(?:IRAM_ATTR\s+|ICACHE_RAM_ATTR\s+)(\w+)\s*\([^)]*\)|\b(?:void\s+)(\w+_IRQHandler|HAL_\w+Callback)\s*\([^)]*\))\s*\{/g;
const WAITS = /\b(delay|delayMicroseconds|HAL_Delay|vTaskDelay|k_sleep|k_msleep|osDelay|malloc|calloc|realloc|free|printf|puts|Serial\s*\.\s*print\w*|xSemaphoreTake|xQueueSend|xQueueReceive)\s*\(/g;

function bodyFrom(code, open) {
  let depth = 0;
  for (let i = open; i < code.length; i += 1) { if (code[i] === '{') depth += 1; else if (code[i] === '}') { depth -= 1; if (!depth) return code.slice(open, i + 1); } }
  return code.slice(open);
}

export function reviewFirmwareSource(text, file) {
  const code = withoutComments(text, file);
  const out = [];
  for (const m of code.matchAll(HANDLER)) {
    const name = m[1] ?? m[2] ?? m[3];
    const open = m.index + m[0].length - 1;
    const body = bodyFrom(code, open);
    for (const w of body.matchAll(WAITS)) out.push({ file, line: lineOf(code, open + w.index), text: `the interrupt handler ${name} calls ${w[1].replace(/\s/g, '')}, which can wait or is not safe there` });
    for (const v of body.matchAll(/(?:^|[;{}])\s*(\w+)\s*(?:=[^=]|\+\+|--|\+=|-=|\|=|&=)/g)) {
      const declared = new RegExp(`^(?!.*\\bvolatile\\b)(?!.*\\batomic).*\\b(?:u?int\\d*(?:_t)?|bool|char|long|short|unsigned|float|size_t)\\s+${v[1]}\\s*(?:=|;)`, 'm').exec(code.slice(0, m.index));
      if (declared) out.push({ file, line: lineOf(code, declared.index), text: `"${v[1]}" is written in the interrupt handler ${name} and is not volatile` });
    }
  }
  const seen = new Set();
  return out.filter((x) => { const k = `${x.line}|${x.text}`; return seen.has(k) ? false : seen.add(k); });
}

function reviewProject(text, file) {
  if (!/platformio\.ini$/.test(file)) return [];
  const lines = text.split(/\r?\n/);
  return lines.flatMap((l, i) => (/^\s*platform\s*=\s*[\w-]+\s*$/.test(l) ? [{ file, line: i + 1, text: 'the platform has no version (platform = name@1.2.3), so a later build may use another toolchain' }] : []));
}

/** Findings of the user's tool by its own severity words: SARIF, cppcheck XML, or lines "file:1:2: warning: ...". */
export function countFindings(output) {
  const by = {};
  const add = (k) => { by[k] = (by[k] ?? 0) + 1; };
  try {
    const doc = JSON.parse(output);
    if (!Array.isArray(doc?.runs)) return null;
    for (const r of doc.runs) for (const x of r.results ?? []) add(x.level ?? 'warning');
    return by;
  } catch { /* not SARIF */ }
  if (/<results\b/.test(output)) { for (const m of output.matchAll(/<error\b[^>]*\bseverity="(\w+)"/g)) if (m[1] !== 'information') add(m[1]); return by; }
  for (const m of output.matchAll(/^[^\s:][^:\n]*:\d+(?::\d+)?:\s*(fatal error|error|warning|note|style|performance|portability|information)\b/gm)) if (m[1] !== 'note') add(m[1]);
  return by;
}

/** An analysis reads source. A command that can reach a machine is not started, whatever else the line holds. */
const refused = (kit, root, command) => { const [hit] = kit.commandReaches(root, command); return hit ? `("${hit.program}" ${hit.what}), so it was not started` : null; };

export function analyse({ kit, cfg, root, spawn }) {
  const command = cfg.robotics?.staticAnalysis?.command;
  if (!full(command)) return { unmeasured: 'robotics.staticAnalysis.command is not set, so no analysis tool ran' };
  const no = refused(kit, root, command);
  if (no) return { unmeasured: `robotics.staticAnalysis.command reaches hardware ${no}` };
  const r = spawn(command, { cwd: root, shell: true, encoding: 'utf8', timeout: 540_000, maxBuffer: 40_000_000 });
  if (r.error || r.status === null || r.status === 126 || r.status === 127) return { unmeasured: `the analysis tool is absent or did not run (${r.error?.code ?? r.signal ?? `exit ${r.status}`}): its checks could not be measured` };
  const counts = countFindings(r.stdout ?? '') ?? {};
  const more = countFindings(r.stderr ?? '') ?? {};
  for (const [k, n] of Object.entries(more)) counts[k] = (counts[k] ?? 0) + n;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (r.status !== 0 && !total) return { unmeasured: `the analysis tool ended with exit code ${r.status} and no finding this check can read` };
  return { counts, total, exitCode: r.status };
}

/** The tool's own counts, kept as record b11 of the robotics pack. */
export function recordAnalysis({ kit, root }, tool) {
  const doc = { ranOn: kit.localToday(), commit: kit.git(root, ['rev-parse', 'HEAD'])?.trim() ?? null, workingTreeChanged: (kit.git(root, ['status', '--porcelain=v1']) ?? '').trim() !== '', exitCode: tool.exitCode, counts: tool.counts, note: 'Counts in the words of the tool. No conformity to a coding guideline is stated.' };
  kit.writeFile(root, path.join(kit.stateBase(root), 'robotics', 'static-analysis.json'), `${JSON.stringify(doc, null, 2)}\n`);
}

export function reviewFirmware(project, spawn, base = '') {
  const { kit, root } = project;
  const found = kit.files(root, SOURCE);
  const files = own(under(found.files, base));
  const projects = own(under(kit.files(root, PROJECT).files, base));
  const handlers = files.map((f) => ({ f, text: read(project, f) }));
  const unmeasured = handlers.filter((h) => h.text === null).map((h) => `${h.f} cannot be read`);
  if (found.partial) unmeasured.push('some folders could not be read');
  if (!files.length) unmeasured.push('no C or C++ source was found');
  const findings = [...handlers.filter((h) => h.text).flatMap((h) => reviewFirmwareSource(h.text, h.f)), ...projects.flatMap((f) => reviewProject(read(project, f) ?? '', f))];
  return { files: files.length, projects, findings, tool: analyse({ ...project, spawn }), unmeasured };
}

const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
/** Adds one build to firmware-build.json: what the tool says it is, and the digests of the configuration and of the result. */
export function recordBuild(project, spawn, { artefact, config, tool, name = '' }) {
  const { kit, root } = project;
  for (const [what, f] of [['the built file', artefact], ['--config', config]]) if (!full(f) || !fs.existsSync(path.join(root, f)) || !fs.statSync(path.join(root, f)).isFile()) return { unmeasured: `${what} is not a file of this project` };
  if (!full(tool) || !/^[\w./+-]+$/.test(tool)) return { unmeasured: '--tool is the name of the compiler, for example arm-none-eabi-gcc' };
  const no = refused(kit, root, `${tool} --version x`);
  if (no) return { unmeasured: `--tool reaches hardware ${no}` };
  const r = spawn(tool, ['--version'], { cwd: root, encoding: 'utf8', timeout: 30_000 });
  const version = (r.stdout || r.stderr || '').split('\n').find((l) => l.trim())?.trim().slice(0, 200);
  if (r.error || r.status !== 0 || !version) return { unmeasured: `${tool} did not say its version (${r.error?.code ?? `exit ${r.status}`})` };
  const commit = kit.git(root, ['rev-parse', 'HEAD'])?.trim();
  if (!commit) return { unmeasured: 'there is no commit to tie this build to' };
  const file = path.join(root, 'firmware-build.json');
  const { value, problem } = kit.readJson(root, file);
  if (problem || (value !== null && !(isObject(value) && Array.isArray(value.builds)))) return { unmeasured: `firmware-build.json ${problem ?? 'holds no list "builds"'}` };
  const changed = (kit.git(root, ['status', '--porcelain=v1']) ?? '').split('\n').filter((l) => l && !/firmware-build\.json$/.test(l)).length > 0;
  const build = { ...(name ? { name } : {}), toolchain: version, commit, workingTreeChanged: changed, config: sha(path.join(root, config)), configFile: config, artefact: sha(path.join(root, artefact)), artefactFile: artefact, builtOn: kit.localToday() };
  const before = (value?.builds ?? []).find((b) => b.commit === commit && b.config === build.config && b.toolchain === version && (b.name ?? '') === name && !b.workingTreeChanged && !changed);
  kit.writeFile(root, file, `${JSON.stringify({ ...(value ?? {}), builds: [...(value?.builds ?? []), build] }, null, 2)}\n`);
  return { build, differs: Boolean(before && before.artefact !== build.artefact) };
}
