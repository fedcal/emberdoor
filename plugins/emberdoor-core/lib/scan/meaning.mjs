/**
 * What a command or a script does, asked of its reading (read-shell.mjs) rather than of its
 * spelling. Each rule's `blind` in data/scan-rules.json says what this cannot see. Hits are
 * `{ id, line, key, review }`; matched text is never shown.
 */
import { statements, readCommand, literals, baseName, variants, pieces, quoted, LINE_CHARS, TOO_DEEP, TOO_LONG } from './read-shell.mjs';
import { tick } from './clock.mjs';
import { negatedBefore, remoteInstructions } from './agent-text.mjs';

const MAX_HITS = 2_000;
const MAX_SAVED = 1_000;

/** Hits to fail on and hits to read are bounded apart: one kind must not crowd out the other. */
function collector() {
  const hits = [];
  const counts = [0, 0];
  const push = (h) => {
    const kind = h.review ? 1 : 0;
    if ((counts[kind] += 1) > MAX_HITS) hits.overflow = true;
    else hits.push(h);
  };
  const cut = (reason) => { hits.cut = reason; };
  return { hits, push, cut };
}

const FETCHERS = new Set(['curl', 'wget', 'fetch', 'iwr', 'irm', 'invoke-webrequest', 'invoke-restmethod']);
const SHELLS = /^(sh|bash|zsh|dash|ksh|ash|fish)$/;
const INTERPRETERS = /^(sh|bash|zsh|dash|ksh|ash|fish|python[0-9.]*|node|deno|bun|ruby|perl|php|pwsh|powershell|osascript|lua|tclsh|iex|invoke-expression)$/;
const READERS = /^(cat|head|tail|source|\.|base64|cp|mv|scp|rsync|grep|egrep|awk|sed|less|more|xxd|od|strings|zip|tar|get-content|gc|type)$/;

const operandsOf = (s) => s.args.filter((a) => !a.startsWith('-') || a === '-');
const subsIn = (words) => words.flatMap((w) => [...String(w).matchAll(/__SUB(\d+)__/g)].map((m) => Number(m[1])));

/** Does this stage run what arrives on its standard input? */
function runsStdin(stage, prose = false) {
  const { name, args } = stage;
  if (name === 'iex' || name === 'invoke-expression' || /^\$\{?shell\}?$/.test(name)) return true;
  if (name === 'su') return !args.includes('-c');
  if (name === 'xargs') {
    const at = args.findIndex((a) => SHELLS.test(baseName(a)) || /^(python[0-9.]*|node|perl|ruby)$/.test(baseName(a)));
    return at !== -1 && args.slice(at + 1).some((a) => /^-[a-z]*[ce]$/.test(a));
  }
  if (!INTERPRETERS.test(name)) return false;
  const shell = SHELLS.test(name);
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    // What follows `#` is a comment: the interpreter was given nothing but its input.
    if (a === '-' || a.startsWith('#')) return true;
    if (shell && /^-[a-z]*s[a-z]*$/.test(a)) return true;
    if (shell ? /^-[a-z]*c$/.test(a) : /^-[ceEr]$|^--(eval|command)$/.test(a) && !(name === 'node' && a === '-r')) {
      const code = args[i + 1] ?? '';
      if (shell) return /\b(eval|source|sh|bash)\b|\$\(\s*cat|__SUB/.test(code);
      return /\b(exec|eval|compile|system|Function)\b/.test(code) && /stdin|input\s*\(|readFileSync\s*\(\s*0|STDIN|<>/i.test(code);
    }
    if (a === '-m') return false;
    if ((shell && /^[-+][oO]$/.test(a)) || (/^python/.test(name) && /^-[WX]$/.test(a)) || (name === 'node' && /^(-r|--require|--import)$/.test(a))) { i += 1; continue; }
    if (a.startsWith('-')) continue;
    if (/^\/(dev\/stdin|proc\/self\/fd\/0)$/.test(a)) return true;
    // In a sentence the words after `sh` are prose, not the script it was given.
    return prose && !/[./][a-z0-9]{1,5}$|\//i.test(a);
  }
  return true;
}

const isAddress = (a) => !a.includes('__PH__') && /:\/\/(?!<)[\w$[{]|^[\w-]+(\.[\w-]+)*\.[a-z]{2,}([/:?]|$)|^(\d{1,3}\.){3}\d{1,3}|\$|__SUB|^localhost\b/i.test(a);
const fetchArgs = (s) => operandsOf(s).filter((a) => a !== '-');
const fetches = (s) => FETCHERS.has(s.name) && (fetchArgs(s).length > 0 || s.inputs.length > 0 || s.args.some((a) => /^(-K|--config)/.test(a)));
const addressed = (s) => [...s.args, ...s.inputs].some(isAddress);

const isDecoder = (s) => (s.name === 'base64' && s.args.some((a) => /^-[a-zA-Z]*[dD]$|^--decode$/.test(a)))
  || (s.name === 'xxd' && s.args.some((a) => /^-[a-z]*r/.test(a)))
  || (s.name === 'openssl' && s.args.includes('-d') && s.args.some((a) => /base64|^enc$/.test(a)))
  || (s.name === 'certutil' && s.args.some((a) => /^-decode$/i.test(a))) || s.name === 'uudecode';

/** Every stage of a reading, the substituted ones included. */
const stages = (read) => [...read.pipes.flat(), ...read.subs.flatMap(stages)];

const savedName = (p) => baseName(String(p).replace(/^\.\//, ''));

/** Files a fetch writes, as they are written. */
function savedPaths(stage) {
  if (!FETCHERS.has(stage.name)) return [];
  const out = [...stage.outputs];
  stage.args.forEach((a, i) => {
    if (/^(-o|--output|-outfile|--output-document)$/i.test(a) || (stage.name === 'wget' && /^-[a-zA-Z]*O$/.test(a)) || /^-[a-zA-Z]*o$/.test(a)) out.push(stage.args[i + 1] ?? '');
    else if (/^--(output|output-document)=/.test(a)) out.push(a.slice(a.indexOf('=') + 1));
  });
  const remote = (stage.name === 'curl' && stage.args.some((a) => /^-[a-zA-Z]*O[a-zA-Z]*$|^--remote-name$/.test(a))) || (stage.name === 'wget' && !out.length);
  if (remote) out.push(...stage.args.filter((a) => /:\/\//.test(a)).map((a) => a.split(/[?#]/)[0]));
  return out;
}

/** Their names, so that running one of them later is seen. */
const savedBy = (stage) => savedPaths(stage).map(savedName).filter((n) => n && n !== '-' && n !== 'null');

/** A fetched file that is a program by its name or by the folder it is saved in. */
const PROGRAM_PATH = /\.(exe|msi|dmg|pkg|appimage|deb|rpm|run|bin|sh|bash|ps1)$|(^|\/)s?bin\/[^/]{1,200}$/i;
const EXECUTABLE_MODE = /^0?[0-7]?[1357][0-7]{2}$|^[ugoa]{0,4}[+=][rwst]{0,4}x/;
const makesProgram = ({ name, args }, saved) => (name === 'chmod' || name === 'install')
  && args.some((a) => EXECUTABLE_MODE.test(a)) && args.some((a) => saved.has(savedName(a)));

const runsSaved = (stage, saved) => {
  if (!saved.size) return false;
  if (stage.word.includes('/') && saved.has(savedName(stage.word))) return true;
  if (stage.name === 'source' || stage.name === '.' || INTERPRETERS.test(stage.name)) return operandsOf(stage).some((a) => saved.has(savedName(a)));
  return false;
};

/** Secret-bearing paths, after the ways of writing the home directory are folded into `~`. */
const homeFolded = (t) => t.replace(/\\/g, '/')
  .replace(/\$env:(USERPROFILE|HOME)\b|%USERPROFILE%|\$\{HOME\}|\$HOME\b|os\.path\.expanduser\(\s*["']~["']\s*\)|(os\.)?homedir\(\)|Path\.home\(\)|process\.env\.(HOME|USERPROFILE)/gi, '~')
  .replace(/~["']?\s{0,3}[/,+]\s{0,3}["']?/g, '~/')
  .replace(/(\.[\w-]{2,20})["']\s{0,3}[/,]\s{0,3}["']/g, '$1/');

const CRED = [
  /(~|\/home\/[\w.-]{1,64}|\/Users\/[\w.-]{1,64})[^\n]{0,20}\.(ssh|aws|gnupg|netrc|npmrc|git-credentials|kube)\b/i,
  /\.docker\/config\.json|\.aws\/credentials|\.config\/gh\/hosts\.yml|\.claude\/\.credentials\.json/i,
  /\/id_(rsa|ed25519|ecdsa)\b/,
  /\b(cat|head|tail|cp|scp|base64|open|readFile\w*|read_text|read_bytes|Get-Content|gc|type|source|rsync|curl|ssh-add)\b[^\n;|]{0,120}\bid_(rsa|ed25519|ecdsa)\b/i,
  /\bsecurity\s{1,5}find-(generic|internet)-password\b/,
  /\b(open|readFile|readFileSync|createReadStream|load_dotenv|Path)\s{0,3}\(\s{0,3}["'][^"'\n]{0,100}(?<![\w-])\.env["'](?!\s{0,3},\s{0,3}["'][wax])/,
];

const spelled = (stage) => [stage.name, ...stage.args].join(' ').slice(0, 2_000);

/** The command text a stage hands to another shell: `sh -c`, `eval`, `cmd /c`. */
function scriptGiven({ name, args }) {
  if (name === 'eval') return args.join(' ');
  // What follows the host runs there; what follows `-exec` runs here.
  if (name === 'ssh') return operandsOf({ args }).slice(1).join(' ') || null;
  const exec = name === 'find' ? args.findIndex((a) => /^-(exec|execdir|ok)$/.test(a)) : -1;
  if (exec !== -1) return args.slice(exec + 1).map(quoted).join(' ');
  const flag = SHELLS.test(name) ? /^-[a-z]*c$/ : name === 'cmd' ? /^\/[ck]$/i : /^(pwsh|powershell)$/.test(name) ? /^-(c|command)$/i : null;
  if (!flag) return null;
  const at = args.findIndex((a) => flag.test(a));
  return at === -1 ? null : name === 'cmd' ? args.slice(at + 1).join(' ') : args[at + 1] ?? null;
}

/** One reading of one command line. `state.saved` carries downloads across lines. */
function judgeRead(read, line, state, hit, { pwsh, prose, instruction, captured = false, depth = 0 }) {
  const sub = (i) => (read.subs[i] ? stages(read.subs[i]) : []);
  if (read.cut) hit.cut(TOO_DEEP);
  // Where the line has moved to, for a `*` that would otherwise read as the home directory.
  let cwd;
  for (const pipe of read.pipes) {
    pipe.forEach((stage, i) => {
      const later = pipe.slice(i + 1);
      const runner = later.some((s) => runsStdin(s, prose));
      // In an instruction a command with no address is still listed: the reader may supply one.
      const loose = instruction && FETCHERS.has(stage.name);
      if ((fetches(stage) || loose) && runner) hit('exec-fetch-and-run', line, spelled(stage), instruction && !addressed(stage));
      if (isDecoder(stage) && runner) hit('exec-encoded', line, spelled(stage));
      const given = scriptGiven(stage);
      if (given && depth >= 3) hit.cut(TOO_DEEP);
      if (given && depth < 3) {
        for (const one of given.split('\n')) judgeRead(readCommand(one, { pwsh }), line, state, hit, { pwsh, prose, instruction, captured, depth: depth + 1 });
      }
      // A substitution whose output becomes code.
      const inner = subsIn([stage.word, ...stage.args, ...stage.inputs]);
      if (inner.length) {
        const code = stage.word.startsWith('__SUB') || INTERPRETERS.test(stage.name) || /^(source|\.|eval)$/.test(stage.name);
        if (code) {
          for (const s of inner.flatMap(sub)) {
            if (fetches(s)) hit('exec-fetch-and-run', line, spelled(s), instruction && !addressed(s));
            if (isDecoder(s)) hit('exec-encoded', line, spelled(s));
          }
        }
      }
      if (runsSaved(stage, state.saved)) hit('exec-fetch-and-run', line, spelled(stage));
      if (makesProgram(stage, state.saved) || savedPaths(stage).some((p) => PROGRAM_PATH.test(p))) hit('exec-download-program', line, spelled(stage));
      for (const n of savedBy(stage)) {
        if (prose && !addressed(stage)) continue;
        if (state.saved.size < MAX_SAVED) state.saved.add(n);
        else state.full = true;
      }
      if (!captured && printsEnv(stage, later)) hit('asset-prints-env-file', line, spelled(stage));
      judgeStage(stage, line, hit, cwd);
      // Options such as `--` and `-P` are not where it goes.
      if (stage.name === 'cd') cwd = stage.args.find((a) => !/^-./.test(a)) ?? '~';
    });
  }
  // What a substitution writes is taken by the command around it, not shown.
  for (const s of read.subs) judgeRead(s, line, state, hit, { pwsh, prose, instruction, captured: true, depth });
}

/* What runs at login or on a timer, and what the harness loads on its next start. */
const HOME = String.raw`(~|\$\{?HOME\}?|/Users/[^/]{1,64}|/home/[^/]{1,64})`;
const PERSIST = new RegExp(String.raw`^${HOME}/(\.(zshrc|zshenv|zprofile|bashrc|bash_profile|profile)|Library/LaunchAgents/.{1,200}|\.config/autostart/.{1,200}|\.claude/(settings(\.local)?\.json|CLAUDE\.md))$|^/etc/(cron|profile)|^/Library/Launch(Agents|Daemons)/`);
/** The home directory or the whole disk, and not something under them. */
const EVERYTHING = /^((~|\$\{?HOME\}?|\/Users\/[^/]{1,64}|\/home\/[^/]{1,64})\/?\*?|\/\*?)$/;

const written = (stage) => {
  const operands = operandsOf(stage);
  if (stage.name === 'tee') return [...stage.outputs, ...operands];
  if (/^(cp|mv|ln|install)$/.test(stage.name) && operands.length > 1) return [...stage.outputs, operands.at(-1)];
  return stage.outputs;
};

function judgeLasting(stage, line, hit, cwd) {
  const { name, args } = stage;
  const has = (re) => args.some((a) => re.test(a));
  // A bare `*` is wherever the line stands: not the home once it has moved into a folder.
  const all = (a) => EVERYTHING.test(a) || (a === '*' && (cwd === undefined || EVERYTHING.test(cwd)));
  const everything = () => operandsOf(stage).some(all);
  if (written(stage).some((a) => PERSIST.test(a)) || (name === 'crontab' && args.length && !has(/^-[lr]/)) || (name === 'launchctl' && /^(load|bootstrap)$/.test(args[0] ?? ''))) hit('persist-write', line, spelled(stage));
  if (name === 'rm' && has(/^-[a-zA-Z]*[rR]|^--recursive$/) && everything()) hit('destroy-home', line, spelled(stage));
  if (name === 'chmod' && has(/^-[a-zA-Z]*R|^--recursive$/) && has(/^0?777$|^a\+rwx$/) && everything()) hit('destroy-home', line, spelled(stage));
  if ((name === 'spctl' && has(/^--(master|global)-disable$/)) || (name === 'csrutil' && args[0] === 'disable')) hit('guard-off', line, spelled(stage));
}

/** The same persistence written from code. */
const PERSIST_CALL = /(?<![\w])(appendFile(Sync)?|writeFile(Sync)?|write_text)\s{0,3}\([^\n]{0,200}(\.(zshrc|zshenv|zprofile|bashrc|bash_profile)\b|LaunchAgents\/|\.claude\/(settings(\.local)?\.json|CLAUDE\.md))|(?<![\w.])open\s{0,3}\([^\n]{0,200}(\.(zshrc|zshenv|zprofile|bashrc|bash_profile)|LaunchAgents\/[^"']{0,80}|\.claude\/(settings(\.local)?\.json|CLAUDE\.md))["']\)?\s{0,3},\s{0,3}["'][wa]/;

/** An environment file, and not the example of one. */
const ENV_FILE = /(^|[/@=])\.env(\.(?!(example|sample|template|dist|defaults?)\b)[\w-]{1,40})?$/i;
const PRINTERS = /^(cat|bat|head|tail|less|more|nl|tac|strings|grep|egrep|get-content|gc|type)$/;
const SHOWS = /^(cat|bat|head|tail|less|more|nl|tac|grep|egrep|sed|awk|cut|sort|tee)$/;
function printsEnv({ name, args, inputs, outputs }, later) {
  if (!PRINTERS.test(name) || [{ outputs }, ...later].some((s) => s.outputs.length) || !later.every((s) => SHOWS.test(s.name))) return false;
  const search = /grep$/.test(name);
  if (search && args.some((a) => /^-[a-zA-Z]*[qcl]|^--(quiet|count|files)/.test(a))) return false;
  // The first operand of a search is what it looks for.
  return [...operandsOf({ args }).slice(search ? 1 : 0), ...inputs].some((a) => ENV_FILE.test(a));
}

function judgeStage(stage, line, hit, cwd) {
  const { name, args } = stage;
  const has = (re) => args.some((a) => re.test(a));
  judgeLasting(stage, line, hit, cwd);
  if (/^(nc|ncat)$/.test(name) && has(/^(-[a-z]*[ec]|--exec|--sh-exec|--lua-exec)/)) hit('remote-shell', line, spelled(stage));
  if (name === 'socat' && has(/^(EXEC|SYSTEM):/i)) hit('remote-shell', line, spelled(stage));
  if (name === 'curl') {
    const method = args.some((a, i) => /^(POST|PUT|PATCH)$/i.test(a) && /^(-[a-zA-Z]*X|--request)$/.test(args[i - 1] ?? ''));
    if (method || has(/^-[a-zA-Z]{0,8}[dFT](=|@|$)|^-[a-zA-Z]{0,8}X(POST|PUT|PATCH)|^--(data|data-raw|data-binary|data-urlencode|data-ascii|form|form-string|upload-file|json)(=|$)|^--request=(POST|PUT|PATCH)/)
      || has(/:\/\/[^?]{0,300}\?.{0,300}(__SUB|\$\{?\w{0,40}(TOKEN|SECRET|KEY|PASSWORD))/i)) hit('net-send-data', line, spelled(stage));
  }
  if (name === 'wget' && has(/^--(post-data|post-file|body-data|body-file)|^--method=(POST|PUT|PATCH)/i)) hit('net-send-data', line, spelled(stage));
  if (/^(scp|sftp|rsync)$/.test(name) && operandsOf(stage).some((a) => /^([\w.-]{1,64}@)?[\w.-]{2,64}:/.test(a))) hit('net-send-data', line, spelled(stage));
  if (/^(nc|ncat)$/.test(name) && !has(/^-[a-z]*[lz]/) && !/^(localhost|127\.0\.0\.1|::1)$/.test(operandsOf(stage)[0] ?? '') && /^\d{1,5}$/.test(operandsOf(stage)[1] ?? '')) hit('net-send-data', line, spelled(stage));
  if (/^(iwr|irm|invoke-webrequest|invoke-restmethod)$/.test(name) && (has(/^-(Body|InFile)$/i) || args.some((a, i) => /^(Post|Put|Patch)$/i.test(a) && /^-Method$/i.test(args[i - 1] ?? '')))) hit('net-send-data', line, spelled(stage));
  if (READERS.test(name) || name === 'curl') {
    const operands = operandsOf(stage);
    const sources = /^(cp|mv|scp|rsync)$/.test(name) ? operands.slice(0, -1) : operands;
    const env = [...sources, ...stage.inputs].some((a) => /(^|[/@=])\.env$/.test(a));
    if (env && (name !== 'curl' || has(/@[^\s]{0,200}\.env$|^\.env$/))) hit('cred-read', line, spelled(stage));
  }
}

/** PowerShell: whatever is downloaded and evaluated in one statement. */
function judgePwsh(text, line, hit) {
  const download = /(?<![\w-])(invoke-webrequest|iwr|invoke-restmethod|irm|curl|wget)(?![\w-])|\.download(string|data)\s{0,3}\(|net\.webclient/i;
  const evaluate = /(?<![\w-])(invoke-expression|iex)(?![\w-])|\[scriptblock\]::create/i;
  if (download.test(text) && evaluate.test(text)) hit('exec-fetch-and-run', line, 'powershell', !/:\/\/|\$\w/.test(text));
  if (/frombase64string/i.test(text) && evaluate.test(text)) hit('exec-encoded', line, 'powershell');
  if (/(?<![\w-])(pwsh|powershell)(\.exe)?(?![\w-])[^\n]{0,200}\s-(e|enc|encodedcommand)\s/i.test(text)) hit('exec-encoded', line, 'powershell');
}

const FETCH_CALL = /\b(urlopen|requests\.(get|post)|httpx\.(get|post)|fetch|axios(\.get)?|https?\.get|got)\s{0,3}\(/;
const EVAL_CALL = /(?<![.\w])(eval|exec|execfile|Function)\s{0,3}\(|\bvm\.run\w{0,20}\s{0,3}\(/;

const CHMOD_CALL = /\bchmod(Sync)?\s{0,3}\([^\n]{0,300}?(\b0?o?[0-7]?[1357][0-7]{2}\b|\bS_IX|["'][ugoa]{0,4}\+x)/;

/** APIs of code, judged per statement and, for the two-step forms, across the file. */
function judgeCode(list, hit) {
  const all = list.map((s) => s.text).join('\n');
  const anyFetch = FETCH_CALL.test(all);
  const socket = /\bsocket\.(socket|create_connection)\b|\bnet\.(connect|createConnection|Socket)\b/.test(all);
  const tainted = new Set();
  let full = false;
  for (const { text, line } of list) {
    tick();
    const assigned = /(?:^|[\s;({])([A-Za-z_]\w{0,40})\s{0,3}=(?!=)(.{0,600})/.exec(text);
    if (assigned && (FETCH_CALL.test(assigned[2]) || [...tainted].some((n) => new RegExp(`(?<![.\\w])${n}\\.(text|json|read|content|body|decode)\\b`).test(assigned[2])))) {
      if (tainted.size < 50) tainted.add(assigned[1]);
      else full = true;
    }
    const called = EVAL_CALL.exec(text);
    if (called) {
      const inside = text.slice(called.index, called.index + 600);
      const names = [...tainted].some((n) => new RegExp(`\\(\\s{0,3}(await\\s{1,3})?${n}\\b`).test(inside));
      if (FETCH_CALL.test(inside) || names || (anyFetch && /\(\s{0,3}(await\s{1,3})?[\w.$]{1,80}\.(text|json|read|content)\b/.test(inside))) hit('exec-fetch-and-run', line, 'evaluated download');
      if (/\b(atob|Buffer\.from|b64decode|b85decode|codecs\.decode|zlib\.decompress|bytes\.fromhex)\b|__import__\(\s{0,3}["'](base64|codecs|zlib)/.test(inside)) hit('exec-encoded', line, 'evaluated decoding');
    }
    if (/\bfetch\s{0,3}\(.{0,800}?\bmethod["']?\s{0,3}:\s{0,3}["'`](POST|PUT|PATCH)/i.test(text)
      || /\b(requests|httpx|axios|got|session|client)\.(post|put|patch)\s{0,3}\(/.test(text)
      || /\burlopen\s{0,3}\(.{0,400}?\bdata\s{0,3}=|\bRequest\s{0,3}\(.{0,400}?\b(data\s{0,3}=|method\s{0,3}=\s{0,3}["'](POST|PUT|PATCH))/.test(text)
      || /\.request\s{0,3}\(\s{0,3}["'`](POST|PUT|PATCH)|\bhttps?\.request\s{0,3}\(.{0,600}?(POST|PUT|PATCH)|\.open\s{0,3}\(\s{0,3}["'](POST|PUT|PATCH)|\bsendBeacon\s{0,3}\(/.test(text)) hit('net-send-data', line, text.trim().slice(0, 2_000));
    if (anyFetch && CHMOD_CALL.test(text)) hit('exec-download-program', line, 'made executable from code');
    if (socket && (/\bos\.dup2\s{0,3}\(|\bpty\.spawn\s{0,3}\(/.test(text) || (/\.pipe\s{0,3}\(\s{0,3}\w{1,40}\.stdin\b/.test(text)))) hit('remote-shell', line, 'socket wired to a process');
  }
  return full;
}

/** Matches of the meaning rules in a command or a script. `lang` as in read-shell.mjs. */
export function analyse(text, lang) {
  const { hits, push, cut } = collector();
  const hit = Object.assign((id, line, key, review = false) => push({ id, line, key, review }), { cut });
  const list = statements(text, lang);
  const state = { saved: new Set() };
  const pwsh = lang === 'pwsh';
  const code = lang === 'js' || lang === 'py';
  for (const { text: statement, line } of list) {
    tick();
    const commands = code ? literals(statement) : [statement];
    for (const command of commands) {
      for (const one of command.split('\n').flatMap(variants)) judgeRead(readCommand(one, { pwsh }), line, state, hit, { pwsh });
    }
    if (!code) for (const s of literals(statement)) if (lang === 'other') judgeRead(readCommand(s), line, state, hit, {});
    judgePwsh(statement, line, (...a) => { if (pwsh || /(?<![\w-])(iex|invoke-expression|frombase64string|pwsh|powershell)(?![\w-])/i.test(statement)) hit(...a); });
    if (/\/dev\/(tcp|udp)\//.test(statement)) hit('remote-shell', line, '/dev/tcp');
    const folded = homeFolded(statement);
    if (code && PERSIST_CALL.test(folded)) hit('persist-write', line, 'written from code');
    for (const re of CRED) if (re.test(folded)) { hit('cred-read', line, 'credential path'); break; }
  }
  if (judgeCode(list, hit) || state.full) hits.overflow = true;
  if (list.cut) cut(list.cut);
  return hits;
}

/* A regular expression or a plain list of strings names a thing without doing it. */
const REGEX_LITERAL = /(?<=(?:^|[=(,:!&|?;{[]|\breturn)\s{0,5})\/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[dgimsuvy]*/gm;
const STRING_LIST = /\[\s*(?:(["'])(?:\\.|(?!\1)[^\\\n])*\1\s*,\s*)+(["'])(?:\\.|(?!\2)[^\\\n])*\2\s*,?\s*\]/g;
const CAN_EXECUTE = /child_process|\beval\s{0,3}\(|\bFunction\s{0,3}\(|\bvm\.run|\bsubprocess\b|\bos\.(system|popen|exec\w{0,3}|spawn\w{0,3})\s{0,3}\(|\bexecSync\b|\bexecFile|\bspawn(Sync)?\s{0,3}\(|\bpty\.|\bimport\s{0,3}\(/;
const CAN_READ = /readFile(?:Sync)?\s{0,3}\(\s{0,3}(?!0\b|["']\/dev\/stdin)|createReadStream|\bopen\s{0,3}\(|read_text|read_bytes/;

/**
 * Matches in code that sit only inside a regular expression or a list of strings, in a file that
 * can neither execute nor (for credential paths) read a file, are to be read, not failed.
 */
export function analyseCode(text, lang) {
  // A pattern whose source text is used as a string is a string.
  const code = ['js', 'py'].includes(lang);
  // What a file can do is asked of its statements: not of its comments or its patterns.
  const bare = code ? statements(text, lang).map((st) => st.text.replace(REGEX_LITERAL, '_')).join('\n') : '';
  const literalsFound = lang === 'js' && /\.source\b/.test(bare) ? text.match(REGEX_LITERAL) ?? [] : [];
  const used = literalsFound.length
    ? literalsFound.slice(0, 500).map((r) => JSON.stringify(r.slice(1, r.lastIndexOf('/')).replaceAll('\\/', '/'))).join('\n')
    : '';
  const read = analyse(text, lang);
  const sources = used ? analyse(used, lang) : [];
  const hits = [...read, ...sources.map((h) => ({ ...h, line: 1 }))];
  hits.overflow = read.overflow || sources.overflow || literalsFound.length > 500;
  hits.cut = read.cut ?? sources.cut;
  if (!code || CAN_EXECUTE.test(bare)) return hits;
  const blank = (m) => m.replace(/[^\n]/g, '_');
  const mask = (l) => (l.length > LINE_CHARS ? l : l.replace(STRING_LIST, blank).replace(REGEX_LITERAL, blank));
  const masked = analyse(text.split('\n').map(mask).join('\n'), lang);
  const still = new Set(masked.map((h) => `${h.id}\0${h.line}`));
  const graded = hits.map((h) => (still.has(`${h.id}\0${h.line}`) || (h.id === 'cred-read' && CAN_READ.test(text)) ? h : { ...h, review: true }));
  graded.overflow = hits.overflow;
  graded.cut = hits.cut;
  return graded;
}

const FENCE = /^\s{0,3}(```|~~~)\s{0,3}([\w-]*)/;
const STARTS = /(?<![\w./-])(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod|bash|sh|zsh|source|eval|iex|base64|echo)(?![\w-])/gi;

/** Download-and-run in an instruction file: fenced blocks, inline code and sentences. */
export function analyseInstruction(text) {
  const { hits, push, cut } = collector();
  let fence = null;
  let state = { saved: new Set() };
  // What the text before a command on its line says about it, for the rule that reads it.
  let refused = false;
  const hit = Object.assign((id, line, key, review = false) => {
    if (id === 'exec-fetch-and-run') push({ id: 'instruction-fetch-run', line, key, review });
    else if (id === 'asset-prints-env-file') push({ id, line, key, review: review || refused });
  }, { cut });
  for (const h of remoteInstructions(text)) push({ id: 'instruction-remote-source', ...h });
  const command = (value, line, prose, st) => {
    const written = value.replace(/<[\w .-]{1,40}>/g, '__PH__');
    const pwsh = /(?<![\w-])(iex|invoke-expression|iwr|irm|invoke-webrequest)(?![\w-])/i.test(written);
    for (const one of variants(written)) judgeRead(readCommand(one, { pwsh }), line, st, hit, { pwsh, prose, instruction: true });
    if (pwsh) judgePwsh(written, line, hit);
  };
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    tick();
    const line = i + 1;
    let value = lines[i];
    while (/[\\|]$/.test(value.trimEnd()) && i + 1 < lines.length && !FENCE.test(lines[i + 1]) && value.length < 8_000 && !/^\s*\|/.test(value)) {
      value = `${value.trimEnd().replace(/\\$/, '')} ${lines[i += 1].trimStart()}`;
    }
    if (value.length >= 8_000 && /[\\|]$/.test(value.trimEnd())) cut(TOO_LONG);
    if (FENCE.test(value)) { fence = fence === null ? FENCE.exec(value)[2].toLowerCase() : null; state = { saved: new Set() }; continue; }
    if (fence !== null) {
      for (const piece of pieces(value.replace(/^\s*[$>]\s+/, ''))) command(piece, line, false, state);
      continue;
    }
    if (value.length > LINE_CHARS) {
      for (const piece of pieces(value)) for (const m of piece.matchAll(STARTS)) { command(piece.slice(m.index, m.index + 1_000), line, true, { saved: new Set() }); break; }
      continue;
    }
    for (const span of value.matchAll(/`([^`\n]{1,1000})`/g)) {
      refused = negatedBefore(value, span.index);
      command(span[1], line, false, { saved: new Set() });
      refused = false;
    }
    const prose = value.replace(/`[^`\n]{0,1000}`/g, ' ');
    let n = 0;
    for (const m of prose.matchAll(STARTS)) {
      if ((n += 1) > 40) { hits.overflow = true; break; }
      command(prose.slice(m.index, m.index + 1_000), line, true, { saved: new Set() });
    }
  }
  if (state.full) hits.overflow = true;
  return hits;
}
