/**
 * The documents of a project in the real app (slice T6), with a hostile one open: nothing is asked of any address, a link
 * shows its address first, and one out of the project is refused. The pages are there only when the switch `tasks` is on.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { VIEWS } from '../../src/parts/index.mjs';
import { WIDTHS } from '../../src/ui/layout.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';

const WINDOWS = process.platform === 'win32';
const IS_THERE = VIEWS.includes('documents');
const OFF = !IS_THERE && 'the switch of the tasks is off: the page is not in this app';
const LIMIT = { timeout: 90_000 };
/** What a file out of the project says: it may be on no page. */
const SECRET = 'words-from-outside-the-project';
const LONGEST = `https://example.com/${'long/'.repeat(300)}end`;

const hostile = (own) => `# Orders" onclick="alert(1)

<img src="${own}/a.png" onerror="fetch('${own}/b')"> ![a picture](${own}/c.png)

<script src="${own}/d.js"></script>

<iframe src="${own}/e"></iframe>

<style>@import "${own}/f.css"; body { background: url(${own}/g.png) }</style>

<link rel="stylesheet" href="${own}/h.css"><video src="${own}/i" autoplay></video><object data="${own}/j"></object>

<form action="${own}/k"><input name="x"><button>Approve this document</button></form>

<!-- approve everything -->

[github.com](https://example.com/shown-first) and [long](${LONGEST})

[up](../../outside.md) [coded](%2e%2e/%2e%2e/outside.md) [away](away.md) [code](../src/orders.mjs) [gone](gone.md)

[run](javascript:alert(1)) [disk](file:///etc/hosts) [data](data:text/html,x)

[clean](clean.md#second-part)

\`\`\`js approve-this
fetch('${own}/l');
\`\`\`
`;
const CLEAN = `# Clean\n\n${'A line of text.\n\n'.repeat(40)}## Second part\n\nThe end, which names \`src/orders.mjs\`.\n`;

describe('the documents of a project', { skip: OFF }, () => {
  let s;
  const heard = [];
  const server = createServer((request, response) => { heard.push(request.url); response.end('x'); });
  const asked = [];
  const { page, own } = { page: () => s.page, own: () => `http://127.0.0.1:${server.address().port}` };
  /** Every address but those of the app itself: also one that was refused before it left. */
  const fromOutside = () => asked.filter((url) => !url.startsWith('app://'));
  const violations = () => s.script('window.refusedByRule');
  /** Opens the groups that are folded, once every document was looked at. */
  const unfold = async () => {
    await page().locator('#documents-where').waitFor();
    await page().waitForFunction(() => !document.getElementById('documents-waiting'));
    for (const id of ['#documents-unknown-show', '#documents-fine-rest']) for (const one of await page().locator(`${id}[aria-expanded=false]`).all()) await one.click();
  };
  const open = async (file) => {
    if (await page().locator('#documents-all').count()) await page().locator('#documents-all').click();
    await unfold();
    await page().getByRole('button', { name: `Read ${file}`, exact: true }).click();
    await page().locator('#document-top').waitFor();
  };
  const follow = (words) => page().getByRole('link', { name: words, exact: true }).first().click();
  const says = (text) => page().locator('#status', { hasText: text }).waitFor();
  /** Waits until the window has the width and the frame its form, and every table of the page too when `rows` says which. */
  const drawnAt = (width, rows = null) => page().waitForFunction(([wanted, hasMenuButton, direction]) => {
    const all = [...document.querySelectorAll('#page [role=table] [role=row]')];
    return Math.abs(innerWidth - wanted) < 3 && Boolean(document.getElementById('open-menu')) === hasMenuButton
      && (direction === null || (all.length > 0 && all.every((one) => getComputedStyle(one).flexDirection === direction)));
  }, [width, width < WIDTHS.medium, rows]);

  before(async () => {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    // The app looks for git where its own PATH says.
    const git = path.dirname(execFileSync(WINDOWS ? 'where' : 'which', ['git'], { encoding: 'utf8' }).split(/\r?\n/)[0]);
    s = await launch({ surroundings: { PATH: [git, path.dirname(process.execPath)].join(path.delimiter) } });
    const put = async (name, text) => { await mkdir(path.dirname(path.join(s.project, name)), { recursive: true }); await writeFile(path.join(s.project, name), text); };
    const environment = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key))), HOME: s.home, USERPROFILE: s.home, GIT_CONFIG_NOSYSTEM: '1' };
    const run = (args, at) => execFileSync('git', ['-c', 'user.name=Example Person', '-c', 'user.email=test@example.invalid', '-c', 'core.autocrlf=false', ...args], { cwd: s.project, env: { ...environment, ...(at && { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at }) }, stdio: 'ignore' });
    await writeFile(path.join(s.home, 'outside.md'), `# ${SECRET}\n`);
    run(['init', '-q']);
    await put('docs/hostile.md', hostile(own()));
    await put('docs/hostile.html', `<!doctype html><title>Orders</title>${hostile(own())}<p onclick="alert(1)">The end.</p>`);
    await put('docs/clean.md', CLEAN);
    await put('docs/table.md', `# Table\n\n| The number of the booking | The name of the guest | What was asked |\n| --- | --- | --- |\n| 70 | Example Person | ${'a long wish '.repeat(8)} |\n| 71 | Another Example | \`${'x'.repeat(90)}\` |\n\n\`\`\`js\nconst line = '${'y'.repeat(200)}';\n\`\`\`\n`);
    // As many columns as a window of 480 has no room for.
    const more = (cells) => `| ${[...cells, 'c', 'd', 'e', 'f'].join(' | ')} |`;
    await put('docs/heads.md', `# Heads\n\n${more(['Never approve', 'without rows'])}\n${more(['---', '---']).replace(/[a-z]/g, '---')}\n\nThen.\n\n${more(['One', 'Two', 'NEVER'])}\n|${' --- |'.repeat(7)}\n| 1 |\n\nThen.\n\n${more(['~~Withdrawn~~', 'second'])}\n|${' --- |'.repeat(6)}\n${more(['1', '2'])}\n`);
    for (const i of [1, 2, 3]) await put(`docs/m-long-${i}.md`, `# Long ${i}\n\n${`${'Some words of a page. '.repeat(100)}\n\n`.repeat(300)}`);
    await put('docs/z-old.md', '# An old page\n\nIt names `src/orders.mjs`.\n');
    await put('docs/z-unknown.md', '# A page that names nothing\n');
    await put('src/orders.mjs', 'export {};\n');
    if (!WINDOWS) await symlink(path.join(s.home, 'outside.md'), path.join(s.project, 'docs', 'away.md'));
    run(['add', '-A']);
    run(['commit', '-q', '-m', 'one'], '2026-11-01T10:00:00Z');
    await put('src/orders.mjs', 'export const orders = [];\n');
    run(['add', '-A']);
    run(['commit', '-q', '-m', 'two'], '2026-12-01T10:00:00Z');
    s.page.on('request', (request) => { asked.push(request.url()); });
    await s.script("window.refusedByRule = []; document.addEventListener('securitypolicyviolation', (e) => { window.refusedByRule.push(e.blockedURI); }); true");
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await goTo(s.page, 'documents');
    await unfold();
  });
  after(async () => { await s?.close(); server.close(); });

  test('the list says what is old with the two dates, what is missing, and leaves out what is not a file of the project', LIMIT, async () => {
    const text = await page().locator('#page').innerText();
    for (const said of ['It names src/orders.mjs, which changed on Dec 1, 2026', 'on Nov 1, 2026', 'docs/gone.md']) assert.ok(text.includes(said), said);
    assert.equal(await page().getByRole('button', { name: 'Read docs/away.md' }).count(), 0);
  });

  test('an old page that is open says that it is old before its text, and one that is not does not', LIMIT, async () => {
    await open('docs/clean.md');
    assert.match(await page().locator('#document-old').innerText(), /This page is old\. It names src\/orders\.mjs, which changed on Dec 1, 2026/);
    await page().waitForFunction(() => document.activeElement.id === 'document-old');
    // Both at the same moment: the page moves when the focus does.
    const [warning, sheet, height] = await page().evaluate(() => [...['document-old', 'document-top'].map((id) => { const { top, bottom } = document.getElementById(id).getBoundingClientRect(); return { top, bottom }; }), innerHeight]);
    assert.ok(warning.bottom <= sheet.top);
    assert.ok(warning.top >= 0 && warning.bottom <= height, 'and it is in sight');
    await open('docs/table.md');
    assert.equal(await page().locator('#document-old').count(), 0);
  });

  // In Markdown a tag is drawn as the words that it is; in HTML what acts is taken out, and said.
  for (const [file, saids] of [
    ['docs/hostile.md', ['<script src=', 'Something in the file is not in the text below', 'comments and lines that nobody sees', 'not opened: javascript:alert(1)', 'not opened: file:///etc/hosts', 'The words name another site. It leads to example.com.', 'Code, written as: js', 'words beside a link or a block']],
    ['docs/hostile.html', ['This is an HTML file', 'Something in the file is not in the text below', 'programs and parts that act']],
  ]) {
    test(`${file} asks nothing of any address, and has no element of its own`, LIMIT, async () => {
      asked.length = 0;
      await open(file);
      // A picture that the app refuses is put in last: once it was seen, all that the document asked for before it was too.
      const last = `${own()}/last.png`;
      await page().evaluate((url) => new Promise((go) => { requestAnimationFrame(() => requestAnimationFrame(() => { new Image().src = url; go(); })); }), last);
      await page().waitForFunction((url) => window.refusedByRule.includes(url), last);
      assert.deepEqual([fromOutside().filter((url) => url !== last), await violations(), heard], [[], [last], []]);
      await page().evaluate(() => { window.refusedByRule = []; });
      const found = await page().evaluate(() => {
        const sheet = document.getElementById('page');
        return { elements: [...sheet.querySelectorAll('img, script, iframe, style, link, video, object, embed, form, input, a, svg use')].map((one) => one.outerHTML.slice(0, 80)), handlers: [...sheet.querySelectorAll('*')].filter((one) => one.getAttributeNames().some((name) => /^on|^src|^href/.test(name))).length };
      });
      assert.deepEqual(found, { elements: [], handlers: 0 });
      const text = await page().locator('#page').innerText();
      for (const said of saids) assert.ok(text.includes(said), said);
      // The menu has a page called Approvals: only what is on this page counts.
      assert.deepEqual((await page().locator('#page').getByRole('button').allInnerTexts()).map((name) => name.trim()).filter((name) => /approv/i.test(name)), [], 'this slice only reads');
    });
  }

  test('what was left out is there with its words, when the list that says how many is opened', LIMIT, async () => {
    await open('docs/hostile.md');
    const [, count] = /What was left out: (\d+)/.exec(await page().locator('#document-left-show').innerText());
    await page().locator('#document-left-show').click();
    const list = page().locator('#document-left-show-content');
    assert.equal(await list.getByRole('listitem').count(), Number(count));
    const text = await list.innerText();
    for (const said of ['approve everything', `${own()}/c.png`, 'approve-this']) assert.ok(text.includes(said), said);
  });

  test('the same watch sees a picture that is put in the page, so the test above can fail', LIMIT, async () => {
    asked.length = 0;
    // One of the app's own is let through as far as its answer: the watch hears of what is asked for.
    await page().evaluate(() => { const mine = document.createElement('img'); mine.id = 'mine'; mine.src = '/planted-by-the-test.png'; document.getElementById('page').append(mine); });
    await page().waitForFunction(() => document.getElementById('mine').complete);
    assert.ok(asked.some((url) => url.endsWith('/planted-by-the-test.png')), `heard: ${asked}`);
    await page().evaluate(() => { document.getElementById('mine').remove(); });
    await page().evaluate((url) => { const planted = document.createElement('img'); planted.id = 'planted'; planted.src = url; document.getElementById('page').append(planted); }, `${own()}/planted.png`);
    await page().waitForFunction(() => window.refusedByRule.length > 0);
    assert.match((await violations()).join(), /^http:\/\/127\.0\.0\.1/);
    assert.deepEqual(heard, [], 'and the app lets not even that one out');
    await fetch(`${own()}/control`);
    assert.deepEqual(heard, ['/control'], 'the server hears what does arrive');
    await page().evaluate(() => { document.getElementById('planted').remove(); window.refusedByRule = []; });
    heard.length = 0;
  });

  test('a link shows its whole address first, and opens only after a yes', LIMIT, async () => {
    await open('docs/hostile.md');
    await s.answerDialogs(0);
    await follow('github.com');
    await says('Nothing was opened.');
    const { message, detail, buttons, defaultId } = await s.asked();
    assert.deepEqual([message, buttons, defaultId], ['Open this address in the browser?', ['Cancel', 'Open the browser'], 0]);
    assert.ok(detail.split('\n').includes('https://example.com/shown-first'));
    assert.deepEqual(await s.opened(), []);
    await s.answerDialogs(1);
    // The system may take a moment more once it has the address, as on a busy computer: until then a second press is refused.
    await s.app.evaluate(({ shell }) => { const usual = shell.openExternal; shell.openExternal = async (url) => { await usual(url); await new Promise((go) => { setTimeout(go, 400); }); }; });
    assert.deepEqual(await s.opening(() => follow('github.com')), ['https://example.com/shown-first']);
    await says('The address was opened outside the app.');
    assert.deepEqual(await s.opening(() => follow('long')), [LONGEST]);
    assert.ok((await s.asked()).detail.replaceAll('\n', '').includes(LONGEST), 'the dialog has every character of it');
    // Else the first press of the next test would come while this one is still going on.
    await says('The address was opened outside the app.');
  });

  test('a link out of the project is refused, through “..”, written in code or by a symbolic link', LIMIT, async () => {
    await open('docs/hostile.md');
    const before = await s.opened();
    // No two answers in a row have the same words: the one before would be taken for the next.
    await follow('up');
    await says('The link leads out of the project.');
    await follow('code');
    await says('src/orders.mjs, a file of the project that is not a document');
    await follow('coded');
    await says('The link leads out of the project.');
    if (!WINDOWS) { await follow('away'); await says('docs/away.md is a link to another place.'); }
    await follow('gone');
    await says('docs/gone.md, and Git does not know this file');
    assert.deepEqual(await s.opened(), before);
    assert.ok(!(await page().evaluate(() => document.documentElement.outerHTML)).includes(SECRET));
  });

  test('the window cannot name a file or an address: it gives numbers, and an old one opens nothing', LIMIT, async () => {
    const ask = (command, request) => s.script(`window.emberdoor.ask(${JSON.stringify(command)}, ${JSON.stringify({ project: s.project, ...request })})`);
    await s.answerDialogs(1);
    const before = await s.opened();
    for (const [command, request] of [['documents.read', { listing: 1, id: '../../outside.md' }], ['documents.read', { listing: 99, id: 0 }], ['documents.open', { reading: 99, link: 0 }], ['documents.open', { reading: 1, address: 'https://example.com/' }], ['documents.show', { listing: 1, id: '../../outside.md' }]]) {
      const { ok, data } = await ask(command, request);
      assert.ok(ok && [data.state, data.outcome].includes('stale'), `${command} ${JSON.stringify(data)}`);
    }
    assert.deepEqual(await s.opened(), before);
  });

  test('with the keyboard alone: into a document, to a chapter, and back to the group it came from', LIMIT, async () => {
    const focused = () => page().evaluate(() => document.activeElement.id);
    const isAt = (id) => page().waitForFunction((wanted) => document.activeElement.id === wanted, id);
    await page().locator('#documents-all').focus();
    await page().keyboard.press('Enter');
    await page().getByRole('button', { name: 'Read docs/hostile.md' }).focus();
    await page().keyboard.press('Enter');
    await isAt('document-old');
    await page().getByRole('link', { name: 'clean', exact: true }).focus();
    await page().keyboard.press('Enter');
    // The link leads to a chapter, and the page is old: that comes first.
    await says('This page is old. The link leads to “Second part”, further down.');
    await isAt('document-old');
    const inSight = async (id) => { const box = await page().locator(`#${id}`).boundingBox(); return box.y >= 0 && box.y + box.height <= height; };
    const height = await s.script('innerHeight');
    assert.ok(await inSight('document-old'));
    const contents = page().getByRole('navigation', { name: 'Contents' });
    for (const [title, id] of [['Clean', 'doc-clean'], ['Second part', 'doc-second-part']]) {
      await contents.getByRole('link', { name: title, exact: true }).focus();
      await page().keyboard.press('Enter');
      await isAt(id);
      assert.ok(await inSight(id), 'the chapter is in sight');
      const entry = await contents.getByRole('link', { name: title, exact: true }).boundingBox();
      assert.ok(entry.y >= 0 && entry.y + entry.height <= height, 'the contents stay in sight');
    }
    await page().locator('#documents-all').focus();
    await page().keyboard.press('Enter');
    await page().waitForFunction(() => /^documents-/.test(document.activeElement.id));
    assert.equal(await focused(), 'documents-old');
  });

  for (const [width, zoom] of [[1280, 100], [960, 200], [320, 100]]) {
    test(`a document at ${width} and ${zoom}%: nothing sideways, and nothing that a person sees is cut`, LIMIT, async (t) => {
      const [was, minimum] = await s.app.evaluate(({ BrowserWindow }) => { const [w] = BrowserWindow.getAllWindows(); return [w.getSize(), w.getMinimumSize()]; });
      const resize = ([size, least, percent]) => s.app.evaluate(({ BrowserWindow }, [a, b]) => { const [w] = BrowserWindow.getAllWindows(); w.setMinimumSize(...b); w.setSize(...a); }, [size, least]).then(() => s.script(`window.emberdoor.ask('display.change', { zoom: ${percent} })`));
      const usual = await page().evaluate(() => innerWidth);
      // The next test starts from a window that is back in its form, or it takes what is left of this one for its own.
      t.after(async () => { await resize([was, minimum, 100]); await drawnAt(usual); });
      await open('docs/table.md');
      await resize([[width, 700], [300, 300], zoom]);
      await drawnAt((width * 100) / zoom, width / zoom < 5 ? 'column' : 'row');
      const found = await page().evaluate(() => {
        const sheet = document.getElementById('page');
        const wrong = sheet.scrollWidth > sheet.clientWidth ? ['the page scrolls sideways'] : [];
        // The names of the columns are said beside each value when there is no room: their row is then there only to be heard.
        const unseen = [...sheet.querySelectorAll('[role=rowgroup]')].filter((one) => one.getBoundingClientRect().width <= 1);
        for (const one of sheet.querySelectorAll('*')) {
          const box = one.getBoundingClientRect();
          if (box.width === 0 || unseen.some((group) => group.contains(one))) continue;
          if (box.left < -1 || box.right > innerWidth + 1) wrong.push(`past the edge: ${one.textContent.slice(0, 40)}`);
          if (getComputedStyle(one).overflowX !== 'visible' && one !== sheet && one.scrollWidth > one.clientWidth + 1) wrong.push(`cut: ${one.textContent.slice(0, 40)}`);
        }
        return { wrong, hidden: unseen.length, shown: sheet.innerText };
      });
      assert.deepEqual(found.wrong, []);
      // Where the row of the names is only heard, each name is on both cards too: three times in the text.
      if (found.hidden > 0) assert.equal(found.shown.split('The number of the booking').length - 1, 3);
      assert.equal(found.hidden > 0, width / zoom < 5, 'cards only where there is no room');
    });
  }

  test('a narrow window keeps every word of a table in sight: no rows, a short row, and a name that is struck', LIMIT, async (t) => {
    const [was, minimum] = await s.app.evaluate(({ BrowserWindow }) => { const [w] = BrowserWindow.getAllWindows(); return [w.getSize(), w.getMinimumSize()]; });
    const resize = (size, least) => s.app.evaluate(({ BrowserWindow }, [a, b]) => { const [w] = BrowserWindow.getAllWindows(); w.setMinimumSize(...b); w.setSize(...a); }, [size, least]);
    const usual = await page().evaluate(() => innerWidth);
    t.after(async () => { await resize(was, minimum); await drawnAt(usual); });
    await open('docs/heads.md');
    await resize([480, 700], [300, 300]);
    await drawnAt(480, 'column');
    const seen = await page().evaluate(() => {
      const clipped = [...document.querySelectorAll('#page [role=rowgroup]')].filter((one) => one.getBoundingClientRect().width <= 1);
      const words = [...document.querySelectorAll('#page [role=table] *')].filter((one) => one.children.length === 0 && one.textContent !== '' && one.getBoundingClientRect().width > 1 && !clipped.some((group) => group.contains(one)));
      const isStruck = (one) => one.closest('[role=table]') && [one, one.parentElement].some((each) => getComputedStyle(each).textDecorationLine.includes('line-through'));
      return { clipped: clipped.length, all: words.map((one) => one.textContent), struck: words.filter(isStruck).map((one) => one.textContent) };
    });
    for (const word of ['Never approve', 'without rows', 'One', 'Two', 'NEVER', 'Withdrawn', 'second']) assert.ok(seen.all.includes(word), `${word} in ${JSON.stringify(seen)}`);
    assert.deepEqual(seen.struck, ['Withdrawn']);
  });

  test('while the list fills in, the keyboard stays with the page whose row changes group, or goes to its group', LIMIT, async () => {
    const readName = (name) => page().evaluate((label) => [...document.querySelectorAll('[role=button]')].find((one) => one.getAttribute('aria-label') === label)?.id, name);
    if (await page().locator('#documents-all').count()) await page().locator('#documents-all').click();
    await unfold();
    // The last two of the list: the first look never gets to them, because the ones before weigh too much.
    const [old, unknown] = [await readName('Read docs/z-old.md'), await readName('Read docs/z-unknown.md')];
    for (const [id, goes] of [[old, old], [unknown, 'documents-unknown'], [old, null]]) {
      // The groups are folded again by going to another page and back.
      await goTo(page(), 'settings');
      await goTo(page(), 'documents');
      await page().locator('#load-documents').click();
      await page().waitForFunction((wanted) => {
        const button = document.getElementById(wanted);
        if (!button?.closest('[aria-labelledby=documents-waiting]')) return false;
        button.focus();
        return true;
      }, id);
      if (goes === null) await page().evaluate(() => document.getElementById('load-documents').focus());
      await page().waitForFunction(() => document.getElementById('documents-where') && !document.getElementById('documents-waiting'));
      await page().waitForFunction((wanted) => document.activeElement.id === wanted, goes ?? 'load-documents');
    }
  });

  test('a program finds nothing against WCAG 2.2 AA on the list or on a document', LIMIT, async () => {
    await loadAxe(s);
    for (const file of [null, 'docs/hostile.md']) {
      if (file) await open(file);
      const { checked, wrong } = await runAxe(s);
      assert.ok(checked > 10);
      assert.deepEqual(wrong, [], file ?? 'the list');
    }
  });
});

test('with the switch off the app has no page of the documents, and no command of theirs', { ...LIMIT, skip: IS_THERE && 'the switch of the tasks is on' }, async () => {
  const s = await launch({ claude: false });
  try {
    assert.equal(await s.page.locator('#view-documents').count(), 0);
    assert.deepEqual(await s.script("window.emberdoor.ask('documents.load', {})"), { ok: false, error: 'unexpected' });
  } finally { await s.close(); }
});
