/** Screens B-01 (the card of Jira), E-48 and E-49 as a person goes through them. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { answers } from '../tasks/jira-pages.mjs';
import { drawing, pages } from '../tasks/jira-connect.mjs';
import { fileOf, SITE } from '../tasks/jira.mjs';

const TOKEN = 'ATATT3xFfGF0aaaaaaaaaaaaaaaaaaaaaaa';
let made;
before(async () => { made = await drawing(); });
after(() => made.remove());

/** The page is drawn at every step on the way, not only where it ends: a step that cannot be drawn leaves an empty window. */
const withApp = (options, body) => async () => { const app = await pages(made.draw, options); try { await body(app); assert.deepEqual(app.broken, []); } finally { app.close(); } };
/** Every sentence is there, one after the other or not. */
const says = ({ text }, ...all) => { for (const one of all) assert.ok(text.includes(one), `the page does not say "${one}":\n${text}`); };
const silentAbout = ({ text }, ...all) => { for (const one of all) assert.ok(!text.includes(one), `the page says "${one}"`); };
async function connected(app) {
  await app.session.show('jira');
  app.session.typeSignIn('email', 'luca@example.com');
  app.session.typeSignIn('place', 'env');
  app.session.typeSignIn('name', 'TEST_JIRA_KEY');
  await app.session.connectJira();
}

test('nothing is asked of Jira by opening the app, the connections or the page', withApp({}, async ({ session, asked, card, texts }) => {
  await session.show('connect');
  assert.ok(card().includes('Non collegata'));
  await session.show('jira');
  says(texts(), 'Collega Jira', 'L’app non ti chiede mai la chiave', SITE, 'Scrivi l’email e il nome: qui compaiono i passi.', 'Prima scrivi la tua email di Atlassian.', 'Dalle un nome e una scadenza breve.', 'Che cosa ricorda l’app');
  assert.equal(asked(), 0);
}));

test('the steps follow what is typed, and a command has the email only when no shell reads a sign in it', withApp({}, async ({ session, texts, copied, link }) => {
  await session.show('jira');
  session.typeSignIn('email', 'luca');
  says(texts(), 'Non sembra un’email completa.');
  session.typeSignIn('email', 'luca@example.com');
  says(texts(), 'secret-tool store --label=jira-example service jira-example account luca@example.com', 'Nel comando la chiave non c’è.');
  await session.copyKeyCommand();
  assert.deepEqual(copied, ['secret-tool store --label=jira-example service jira-example account luca@example.com']);
  says(texts(), 'Copiato');
  session.typeSignIn('email', "anna.d'elia@example.com");
  says(texts(), 'La tua email ha un carattere che il terminale legge come un ordine', 'Come account scrivi la tua email, con \\ davanti');
  silentAbout(texts(), 'secret-tool store --label');
  session.typeSignIn('place', 'env');
  says(texts(), 'scrivi la variabile JIRA_EXAMPLE_KEY, con la chiave come valore.');
  session.typeSignIn('name', '1x');
  says(texts(), 'Non iniziare con un numero.', 'Prima scrivi il nome della chiave.');
  assert.equal(link().copied, false);
}));

test('a key that is pasted leaves the field at once: it is in no state, no page and no request', withApp({}, async ({ session, texts, sent }) => {
  await session.show('jira');
  for (const field of ['email', 'name']) {
    session.typeSignIn(field, TOKEN);
    says(texts(), 'Quella sembrava la chiave, non il suo nome.', 'L’ho tolta dal campo e non l’ho salvata.');
    assert.ok(!JSON.stringify([session.getState(), sent, texts().markup]).includes('ATATT'));
  }
  session.typeSignIn('name', 'jira-work');
  silentAbout(texts(), 'Quella sembrava la chiave');
}));

test('a yes keeps the name, asks Jira, and shows who answered; the card says the same', withApp({}, async (app) => {
  const { session, texts, it, card, link } = app;
  await connected(app);
  assert.equal(it.said.dialogs.length, 1);
  assert.deepEqual([link().view, link().fresh, session.getState().status.key, session.getState().focus.id], ['linked', true, 'jira.status.linked', 'title']);
  says(texts(), `${SITE}, progetto PRE`, 'Mia', 'luca@example.com', 'Adesso', 'TEST_JIRA_KEY', 'Controllata', 'Porta qui le attività', 'Lo dice Jira, per il progetto PRE.', 'Leggere le attività', 'Può', 'Scollega Jira');
  silentAbout(texts(), 'Non può', 'Che cosa fa da sola');
  await session.show('connect');
  assert.match(card(), /Collegata\nHa risposto Mia, [\s\S]*Nel file del progetto[\s\S]*PRE[\s\S]*Apri Jira/);
  await session.show('jira');
  silentAbout(texts(), 'Adesso', 'Controllata');
  session.useAnotherKey();
  says(texts(), 'Collega Jira', 'Nome della variabile');
  assert.equal(link().form.names.env, 'TEST_JIRA_KEY');
}));

test('a no changes nothing and asks nothing, and what was typed stays', withApp({}, async (app) => {
  app.it.said.answers.push(false);
  await connected(app);
  assert.deepEqual([app.asked(), app.link().view, app.link().form.email, app.session.getState().status.key], [0, 'connect', 'luca@example.com', 'jira.status.cancelled']);
}));

const FAILED = [
  ['refused', { faults: { 'GET /myself': answers({}, 401) } }, ['Jira non accetta la chiave', 'Può essere scaduta, revocata, o di un altro account.', 'Riprova'], /Non funziona più\nOggi alle [\s\S]* Jira non ha accettato la chiave\. Le attività già lette restano qui[\s\S]*Vedi che cosa fare/],
  ['silent', { faults: { 'GET /myself': (res) => res.destroy() } }, ['Jira non ha risposto', `Ho chiesto a ${SITE}, senza risposta.`, 'Riprova'], /Da controllare\nJira non ha risposto\.[\s\S]*Controlla adesso/],
  ['program', { list: [] }, ['Manca il plugin che legge Jira', 'Apri Plugin', '/plugin install emberdoor-pmo@emberdoor', 'Controlla di nuovo'], /Da controllare\nManca il plugin che legge Jira\.[\s\S]*Vedi che cosa fare/],
  ['unfinished', { faults: { 'GET /myself': answers({}, 429) } }, ['Il controllo non è finito', 'Quello che hai scritto resta qui.', 'Riprova'], /Da controllare\nIl controllo non è finito\./],
];
for (const [shown, options, words, card] of FAILED) {
  test(`the check failed: ${shown}`, withApp(options, async (app) => {
    await connected(app);
    assert.deepEqual([app.link().shown, app.link().view, app.link().form.email, app.session.getState().status.key], [shown, 'connect', 'luca@example.com', `jira.${shown}.title`]);
    says(app.texts(), ...words);
    await app.session.show('connect');
    assert.match(app.card(), card);
  }));
}

test('a second try after a failed one goes well', withApp({ faults: { 'GET /myself': answers({}, 401) } }, async (app) => {
  await connected(app);
  assert.equal(app.link().shown, 'refused');
  delete app.it.site.jira.faults['GET /myself'];
  await app.session.connectJira();
  assert.deepEqual([app.link().view, app.link().shown], ['linked', null]);
}));

test('no key under that name: Jira was asked nothing, and the place where it was looked for is said', withApp({ ends: () => ({ code: 2, stdout: JSON.stringify({ state: 'not-read', reason: 'not-signed-in', detail: 'key-not-found' }), stderr: '', reason: null }) }, async (app) => {
  await app.session.show('jira');
  app.session.typeSignIn('email', 'luca@example.com');
  app.session.typeSignIn('place', 'env');
  app.session.typeSignIn('name', 'NOT_THERE');
  await app.session.connectJira();
  says(app.texts(), 'Con questo nome non c’è nessuna chiave', 'Ho cercato NOT_THERE fra le variabili di ambiente.', 'Jira non ha ricevuto nulla.');
  await app.session.show('connect');
  assert.match(app.card(), /Non funziona più\nCon questo nome non c’è nessuna chiave\. Le attività/);
}));

test('an account that does not see the project is connected, and nothing is said of its rights', withApp({ faults: { 'GET /mypermissions': answers({}, 404) } }, async (app) => {
  await connected(app);
  says(app.texts(), 'Questo account non vede il progetto PRE', 'Collegata, ma senza progetto', 'Mia', 'Usa un’altra chiave');
  silentAbout(app.texts(), 'Che cosa può fare', 'Porta qui le attività');
}));

const may = (all) => ({ 'GET /mypermissions': answers({ permissions: { BROWSE_PROJECTS: { havePermission: true }, ...all } }) });
const no = { havePermission: false };
test('an account that can only read, and rights that Jira did not say', async () => {
  await withApp({ faults: may({ TRANSITION_ISSUES: no, ASSIGN_ISSUES: no, ADD_COMMENTS: no, CREATE_ISSUES: no }) }, async (app) => {
    await connected(app);
    says(app.texts(), 'In PRE questo account può solo leggere.', 'Non può');
  })();
  await withApp({ faults: may({}) }, async (app) => {
    await connected(app);
    says(app.texts(), 'Jira non ha detto tutto.', 'Non noto');
  })();
});

test('disconnecting forgets both, says how to take the key away, and the page begins again after that', withApp({}, async (app) => {
  const { session, texts, it, link } = app;
  await connected(app);
  it.said.answers.push(false);
  await session.forgetJira();
  assert.equal(link().view, 'linked');
  await session.forgetJira();
  says(texts(), 'Jira non è più collegata.', 'L’app ha dimenticato l’email e il nome della chiave.', 'La chiave è ancora nella variabile TEST_JIRA_KEY', 'revocala anche nella pagina di Atlassian', 'Torna a Collegamenti');
  await session.show('connect');
  assert.ok(app.card().includes('Non collegata'));
  await session.show('jira');
  assert.deepEqual([link().view, link().gone, link().form.email], ['connect', null, '']);
}));

const OTHER = 'other.atlassian.net';
const keepOther = (it, value = { email: 'mia@example.com', key: 'store:jira-other' }) => it.given.dataStore.write('jira', OTHER, { format: 1, id: OTHER, value });
const remembered = async (it, site) => (await it.given.dataStore.read('jira', site)).state;

test('a site that the project does not name is listed on both pages, and disconnected there; what was typed stays', withApp({}, async (app) => {
  const { session, texts, it, link } = app;
  await keepOther(it);
  await session.show('jira');
  session.typeSignIn('email', 'luca@example.com');
  says(texts(), 'Siti che l’app ricorda ancora', OTHER, 'mia@example.com, chiave jira-other', 'Un altro tuo progetto può usarli.');
  it.said.answers.push(false);
  await session.forgetOtherJira(link().said.others[0]);
  assert.deepEqual([await remembered(it, OTHER), session.getState().status.key], ['found', 'jira.status.cancelled']);
  await session.forgetOtherJira(link().said.others[0]);
  assert.deepEqual([await remembered(it, OTHER), link().view, link().form.email, session.getState().focus.id], ['absent', 'connect', 'luca@example.com', 'title']);
  says(texts(), `${OTHER} è scollegato.`, 'secret-tool clear service jira-other account mia@example.com', 'revocala anche nella pagina di Atlassian');
  silentAbout(texts(), 'mia@example.com, chiave jira-other', 'Jira non è più collegata.');
  await session.show('connect');
  await session.show('jira');
  silentAbout(texts(), 'Siti che l’app ricorda ancora');
}));

test('beside a connected account the others are listed too, and that account stays', withApp({}, async (app) => {
  const { session, texts, it, link } = app;
  await keepOther(it);
  await connected(app);
  says(texts(), 'Mia', 'Siti che l’app ricorda ancora', OTHER);
  await session.forgetOtherJira(link().said.others[0]);
  assert.deepEqual([link().view, await remembered(it, SITE), await remembered(it, OTHER)], ['linked', 'found', 'absent']);
  says(texts(), 'Mia', `${OTHER} è scollegato.`);
}));

test('one that this app cannot read can be taken away too, and nothing is said of its key', withApp({}, async ({ session, texts, it, link }) => {
  await keepOther(it, { email: 'x' });
  await session.show('jira');
  says(texts(), OTHER, 'Quello che è stato tenuto non si legge.');
  await session.forgetOtherJira(link().said.others[0]);
  assert.equal(await remembered(it, OTHER), 'absent');
  says(texts(), `${OTHER} è scollegato.`);
  silentAbout(texts(), 'secret-tool');
}));

test('a project that does not name Jira, or not where, leads to the sites that are still remembered', async () => {
  for (const file of ['{}', fileOf({ site: 'https://jira.example.com' }), fileOf({ project: null })]) {
    await withApp({ file }, async ({ session, texts, card, it, link }) => {
      await keepOther(it);
      await session.readJira();
      await session.show('connect');
      assert.equal(card().includes('Vedi i siti che ricorda'), file === '{}', 'the other cards lead to the page already');
      await session.show('jira');
      says(texts(), 'Siti che l’app ricorda ancora', OTHER);
      await session.forgetOtherJira(link().said.others[0]);
      says(texts(), `${OTHER} è scollegato.`, 'secret-tool clear service jira-other');
    })();
  }
});

test('the file names another site since the page was read: what was disconnected is that site, and the page is about the new one', async () => {
  let file = fileOf();
  await withApp({ more: { delivery: { text: async () => file } } }, async (app) => {
    await connected(app);
    file = fileOf({ site: `https://${OTHER}` });
    await app.session.forgetJira();
    assert.equal(await remembered(app.it, SITE), 'absent');
    assert.deepEqual([app.link().view, app.link().said.site, app.link().form.names.store], ['connect', OTHER, 'jira-other']);
    says(app.texts(), `${SITE} è scollegato.`);
    silentAbout(app.texts(), 'Jira non è più collegata.');
  })();
});

test('the file names a listed site by the time it is disconnected, and that one could not be read: the page can still be drawn', async () => {
  let file = fileOf();
  await withApp({ more: { delivery: { text: async () => file } } }, async ({ session, texts, it, link }) => {
    await keepOther(it, { email: 'x' });
    await session.show('jira');
    file = fileOf({ site: `https://${OTHER}` });
    await session.forgetOtherJira(link().said.others[0]);
    assert.equal(link().view, 'gone');
    says(texts(), 'Jira non è più collegata.');
  })();
});

test('disconnecting while a check goes on: the page stays where it says so, also when the check ends after that', withApp({}, async (app) => {
  const { session, link } = app;
  await connected(app);
  const checking = session.checkJira();
  await session.forgetJira();
  await checking;
  assert.deepEqual([link().view, link().checking, session.getState().status.key], ['gone', false, 'jira.gone.lead']);
}));

test('on Windows the page asks for nothing, and without a site or a project it leads to the configuration', async () => {
  const windows = { workbench: { describe: async () => ({ platform: 'win32' }) } };
  for (const [options, words, card] of [
    [{ more: windows }, ['Su Windows Jira non funziona ancora', 'Non ancora disponibile', 'Torna a Collegamenti'], 'Su Windows Jira non funziona ancora'],
    [{ file: fileOf({ site: 'https://jira.example.com' }) }, ['Prima serve il sito', 'Manca il sito', 'Scrivi il sito nella configurazione'], 'Non collegata'],
    [{ file: fileOf({ project: null }) }, ['Prima serve il progetto di Jira', 'Scrivi il progetto nella configurazione'], 'Non collegata'],
    [{ file: '{}' }, ['Prima serve il sito'], 'Il file del progetto non nomina Jira.'],
  ]) {
    await withApp(options, async ({ session, texts, card: cardNow }) => {
      await session.show('jira');
      const page = texts();
      says(page, ...words);
      assert.ok(!page.ids.includes('email'), 'nothing to fill in');
      await session.show('connect');
      assert.ok(cardNow().includes(card), cardNow());
    })();
  }
});

test('after the app was opened again the card says when Jira last answered, and that it was not asked since', withApp({ signIn: { email: 'luca@example.com', key: 'env:TEST_JIRA_KEY' } }, async ({ session, it, card, link, asked }) => {
  const yesterday = new Date(Date.now() - 86_400_000).toISOString();
  await it.site.memory.store.write('jira-answered', SITE, { format: 1, id: SITE, value: { at: yesterday } });
  await session.readJira();
  await session.show('connect');
  assert.match(card(), /Da controllare\nL’app sa quale chiave usare, ma oggi non ha ancora chiesto a Jira\. L’ultima risposta è di ieri alle /);
  assert.equal(asked(), 0);
  await session.checkJira();
  assert.deepEqual([asked(), link().card.card, session.getState().view], [1, 'connected', 'connect']);
}));

test('every state is whole in English too', async () => {
  for (const options of [{}, ...FAILED.map(([, given]) => given)]) {
    await withApp({ ...options, language: 'en' }, async (app) => {
      await app.session.show('jira');
      app.texts();
      await connected(app);
      app.texts();
      app.texts('connect');
      await keepOther(app.it);
      await app.session.readJira();
      app.texts();
      await app.session.forgetOtherJira(app.link().said.others[0]);
      app.texts();
    })();
  }
});
