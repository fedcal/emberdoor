/**
 * The checks of the Django pack. Node standard library only.
 *
 *   check.mjs system    manage.py check: the settings, models, URLs and admin of the project fit together.
 *   check.mjs deploy    manage.py check --deploy --tag security: the settings that were read are fit for production.
 *
 * Observed with Django 6.1.4 on Python 3.15.3. The command ends with 0 when it found warnings, and with 1 both for an
 * error it found and for a project it could not load; it prints how many issues it identified, and that number is
 * compared with those that could be read. It opens no database unless it is asked to with --database.
 */

import fs from 'node:fs';
import path from 'node:path';

import { run, unknown } from '../shared/answer.mjs';
import { notOnPath, onPath, relative, start } from '../shared/tool.mjs';
import { readText, upwards } from '../node-typescript/project.mjs';

const LEVELS = new Map([['CRITICALS', 'high'], ['ERRORS', 'high'], ['WARNINGS', 'medium'], ['INFOS', 'low'], ['DEBUGS', 'low']]);
const ISSUE = /^(\S.*?): \(([\w.-]+\.\w+)\) (.+)$/;
const TOTAL = /^System check identified (no|\d+) issues? \((\d+) silenced\)\.$/;
const isFile = (file) => { try { return fs.statSync(file).isFile(); } catch { return false; } };

/** The Python of the project: its own environment first, then the one that is switched on, then PATH. */
function python(dir) {
  const inside = process.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python'];
  const homes = [...upwards(dir).flatMap((d) => ['.venv', 'venv'].map((name) => path.join(d, name))), ...(process.env.VIRTUAL_ENV ? [process.env.VIRTUAL_ENV] : [])];
  return homes.map((home) => path.join(home, ...inside)).find(isFile) ?? onPath('python3') ?? onPath('python');
}

const moduleFile = (dir, name) => [`${name.replaceAll('.', '/')}.py`, `${name.replaceAll('.', '/')}/__init__.py`].find((f) => isFile(path.join(dir, f)));

/** The settings that are read: the variable wins, because manage.py gives only a default. */
function settingsOf(dir, manage) {
  const name = process.env.DJANGO_SETTINGS_MODULE || /DJANGO_SETTINGS_MODULE["'\]]*\s*[,=]\s*["']([\w.]+)["']/.exec(manage)?.[1];
  return (name && moduleFile(dir, name)) ?? 'manage.py';
}

/** `shop.Order.total` and `<class 'shop.admin.OrderAdmin'>` name a class: its module, when it is in this folder. */
function placeOf(dir, object, settings) {
  const parts = (/^<class '([\w.]+)'>$/.exec(object)?.[1] ?? object).split('.');
  if (object === '?' || parts.length < 2) return settings;
  return moduleFile(dir, parts.slice(0, -1).join('.')) ?? moduleFile(dir, `${parts[0]}.models`) ?? settings;
}

function issuesIn(text) {
  let level = null;
  const issues = [];
  for (const line of text.split(/\r?\n/)) {
    const heading = /^([A-Z]+):$/.exec(line)?.[1];
    if (LEVELS.has(heading)) level = LEVELS.get(heading);
    const [, object, code, said] = ISSUE.exec(line) ?? [];
    if (object && level) issues.push({ object, code, said, severity: level });
  }
  return issues;
}

/** The last line of a Python traceback says why, and the last file of the project in it says where. */
function reasonOf({ code, stdout, stderr }) {
  const said = `${stdout}\n${stderr}`.split(/\r?\n/).filter((l) => l.trim());
  const at = said.map((l) => /^\s*File "(.+)", line (\d+)/.exec(l)).filter((m) => m && path.isAbsolute(m[1])).map(([, file, line]) => [relative(file), line])
    .filter(([file]) => !file.startsWith('..') && !path.isAbsolute(file) && !file.includes('site-packages/') && file !== 'manage.py').at(-1);
  return `exit ${code}: ${(said.at(-1) ?? 'it printed nothing').slice(0, 300)}${at ? `, at ${at.join(':')}` : ''}`;
}

/** What the project silences: { notes, hidden }. Django says how many issues it hid, and the settings name the checks. */
function silenced(dir, settings, count) {
  const text = readText(path.join(dir, settings)).text ?? '';
  const list = /^[ \t]*SILENCED_SYSTEM_CHECKS\s*\+?=\s*[[(]([^\])]*)[\])]/m.exec(text)?.[1] ?? '';
  const names = [...list.replace(/#.*$/gm, '').matchAll(/["']([^"']+)["']/g)].map((m) => m[1]).join(', ');
  if (!count && !names) return { notes: [], hidden: false };
  const where = names ? `SILENCED_SYSTEM_CHECKS in ${settings} silences ${names}` : 'the project sets SILENCED_SYSTEM_CHECKS';
  return { notes: [`${where}: ${count ? `Django hid ${count} issue${count === 1 ? '' : 's'}` : 'it hid no issue in this run'}`], hidden: count > 0 };
}

function check(args) {
  return (dir) => {
    const { text: manage, missing, problem } = readText(path.join(dir, 'manage.py'));
    if (manage === undefined) return unknown(missing ? 'there is no manage.py here: check the folder that holds it, with --at' : problem);
    const program = python(dir);
    if (!program) return unknown(notOnPath('python3'));
    const result = start(program, ['manage.py', 'check', ...args, '--no-color'], { env: { PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8' } });
    if (result.problem) return unknown(`manage.py check: ${result.problem}`);
    const text = `${result.stdout}\n${result.stderr}`;
    const total = text.split(/\r?\n/).map((l) => TOTAL.exec(l)).filter(Boolean).at(-1);
    if (!total || ![0, 1].includes(result.code)) return unknown(`Django could not check the project (${reasonOf(result)})`);
    const settings = settingsOf(dir, manage);
    const issues = issuesIn(text);
    const counted = total[1] === 'no' ? 0 : Number(total[1]);
    const findings = issues.map((i) => ({ file: placeOf(dir, i.object, settings), text: i.object === '?' ? i.said : `${i.object}: ${i.said}`, code: i.code, severity: i.severity }));
    const reasons = counted === issues.length ? [] : [`Django counted ${counted} and ${issues.length} could be read`];
    if (result.code === 1 && !issues.length && !reasons.length) reasons.push('Django ended with an error and named none');
    const { notes, hidden } = silenced(dir, settings, Number(total[2]));
    return { findings, unknown: reasons, notes, ...(hidden ? { heuristic: true } : {}) };
  };
}

run({ system: check([]), deploy: check(['--deploy', '--tag', 'security']) });
