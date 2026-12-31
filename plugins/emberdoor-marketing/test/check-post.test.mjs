import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { limit, published } from '../lib/channels.mjs';
import { figuresIn, proofIn } from '../lib/claim-rule.mjs';
import { saysModelMade } from '../lib/disclosure.mjs';
import { createReport, exitCode, isDay } from '../lib/report.mjs';
import { checkRights } from '../lib/rights.mjs';
import { COUNTERS } from '../lib/text.mjs';
import { checkPost, limitRows, mp4, ON, PLUGIN, png, postPackage, put, row, run, tmp } from './helpers.mjs';

const expect = (r, code, ...patterns) => {
  assert.equal(r.code, code, r.out + r.err);
  for (const p of patterns) assert.match(r.out, p);
};
const withMedia = (extra) => (p) => ({ ...p, media: [{ ...p.media[0], ...extra }] });
const withPost = (extra) => (p) => ({ ...p, posts: [{ ...p.posts[0], ...extra }] });

describe('a ready package', () => {
  test('exit 0, writes the text to paste, prints what is not covered', () => {
    const dir = postPackage();
    expect(checkPost(dir), 0, /Not covered:/, /does not prove who approved/);
    assert.equal(fs.readFileSync(path.join(dir, 'publish/linkedin.txt'), 'utf8'), 'We wrote a check. Try it.\n');
  });
  test('a later defect removes the file written before', () => {
    const dir = postPackage();
    checkPost(dir);
    put(dir, 'text/linkedin.txt', 'Changed [LINK]');
    expect(checkPost(dir), 1);
    assert.equal(fs.existsSync(path.join(dir, 'publish/linkedin.txt')), false);
  });
  test('no post.json is exit 2', () => expect(checkPost(tmp()), 2, /post\.json/));
});

describe('text length', () => {
  test('over the limit names channel, limit, length and date read', () => {
    expect(checkPost(postPackage({ text: 'a'.repeat(3001) })), 1, /linkedin text is 3001 .*limit of 3000 by 1; read 2026-12-24/);
  });
  test('X counts a link as 23 and an emoji as 2', () => {
    const text = `go https://example.com/a/very/long/path/that/would/be/more 🙂 example.org`;
    assert.equal(COUNTERS['x-weighted'](text), 'go '.length + 23 + 1 + 2 + 1 + 23);
    assert.equal(COUNTERS['x-weighted']('👨‍👩‍👧'), 2);
    expect(checkPost(postPackage({ text: `${'a'.repeat(260)} https://example.com`, change: withPost({ channel: 'x' }) })), 1, /x text is 284 \(x-weighted\)/);
  });
  test('TikTok counts UTF-16 units', () => {
    assert.equal(COUNTERS.utf16('https://example.com 🙂'), 22);
    const dir = postPackage({ text: '🙂'.repeat(1101), change: withPost({ channel: 'tiktok', media: [] }), approve: false });
    expect(checkPost(dir), 1, /tiktok text is 2202 \(utf16\)/);
  });
  test('Mastodon counts a link as 23 and drops the domain of a mention', () => {
    assert.equal(COUNTERS.mastodon('hi @ada@example.social https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaaa'), 'hi @ada '.length + 23);
  });
});

describe('dated limits', () => {
  test('a row older than the configured days exits 2 with the page to read', () => {
    expect(checkPost(postPackage(), '2027-03-25'), 2, /UNMEASURED {2}linkedin text\.max: read on 2026-12-24, more than 90 days.*linkedin\.com\/help/);
  });
  test('marketing.limitMaxAgeDays changes it', () => {
    const dir = postPackage();
    put(dir, '.emberdoor/config.json', { marketing: { limitMaxAgeDays: 400 } });
    expect(checkPost(dir, '2027-03-25'), 0);
  });
  test('a channel with no row exits 2', () => {
    expect(checkPost(postPackage({ change: withPost({ channel: 'threads' }) })), 2, /UNMEASURED {2}threads text\.max: no dated row/);
  });
  test('a limit seen on the platform and published on no page is not used: the answer is not measured', () => {
    const seen = { channel: 'threads', limit: 'text.max', value: 480, unit: 'characters', route: 'by hand', readOn: ON, note: 'Seen while posting.' };
    const answer = (row) => {
      const report = createReport();
      return { row: limit({ report, rows: [row], on: ON, maxAgeDays: 90 }, 'threads', 'text.max'), report };
    };
    for (const url of [undefined, null, '', 'seen while posting', 'http://example.com/limits', 'https://', 7]) {
      const { row, report } = answer({ ...seen, url });
      assert.equal(row, null, String(url));
      assert.equal(exitCode(report), 2, String(url));
      assert.match(report.unmeasured[0].message, /no address of a published page/);
    }
    const withPage = { ...seen, url: 'https://example.com/limits' };
    assert.deepEqual(answer(withPage), { row: withPage, report: createReport() });
  });
  test('every shipped row names its published page and the day it was read', () => {
    const { rows } = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'data/channels.json'), 'utf8'));
    assert.ok(rows.length);
    for (const r of rows) {
      assert.ok(published(r.url), `${r.channel} ${r.limit}`);
      assert.ok(isDay(r.readOn), `${r.channel} ${r.limit}`);
    }
  });
  test('no limit is a literal in the code', () => {
    const rows = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'data/channels.json'), 'utf8')).rows;
    const values = rows.map((r) => r.value).filter((v) => typeof v === 'number' && v >= 100);
    for (const dir of ['lib', 'scripts']) {
      for (const f of fs.readdirSync(path.join(PLUGIN, dir))) {
        const code = fs.readFileSync(path.join(PLUGIN, dir, f), 'utf8');
        for (const v of values) assert.doesNotMatch(code, new RegExp(`(?<![\\w.])${v}(?![\\w.])`), `${f} holds the limit ${v}`);
      }
    }
  });
});

describe('media', () => {
  test('missing file', () => expect(checkPost(postPackage({ change: withMedia({ file: 'media/no.png' }), approve: false })), 1, /does not exist/));
  test('a file outside the folder', () => expect(checkPost(postPackage({ change: withMedia({ file: '../x.png' }), approve: false })), 1, /outside the package/));
  test('wrong extension', () => {
    const dir = postPackage({ change: withMedia({ file: 'media/pic.jpg' }), files: { 'media/pic.jpg': png(10, 10) }, rows: [row('r1', 'media/pic.jpg')] });
    expect(checkPost(dir), 1, /is a png file under another extension/);
  });
  test('a type the channel does not take', () => {
    const webp = Buffer.alloc(30);
    webp.write('RIFF', 0, 'latin1');
    webp.write('WEBPVP8X', 8, 'latin1');
    const dir = postPackage({ change: withMedia({ file: 'media/a.webp' }), files: { 'media/a.webp': webp }, rows: [row('r1', 'media/a.webp')] });
    expect(checkPost(dir), 1, /linkedin does not take webp.*Images API/);
  });
  test('too many pixels', () => expect(checkPost(postPackage({ files: { 'media/pic.png': png(8000, 8000) } })), 2, /64000000 pixels.*does not say it applies/));
  test('a file over the byte limit of its channel: a defect by hand, not measured from an API page', () => {
    const heavy = (bytes) => ({ 'media/pic.png': Buffer.concat([png(10, 10), Buffer.alloc(bytes)]) });
    const on = (channel) => (p) => withPost({ channel })(p);
    expect(checkPost(postPackage({ files: heavy(16_000_000), change: on('mastodon'), approve: false })), 1, /bytes; limit 16000000 bytes/);
    expect(checkPost(postPackage({ files: heavy(5_000_000), change: on('x'), approve: false })), 1, /limit 5000000 bytes.*does not say it applies/);
  });
  test('video ratio and duration outside the rows', () => {
    const dir = postPackage({
      change: withMedia({ file: 'media/v.mp4' }), files: { 'media/v.mp4': mp4({ seconds: 1000, width: 300, height: 1350 }) }, rows: [row('r1', 'media/v.mp4')],
    });
    expect(checkPost(dir), 1, /1000 seconds/, /0\.222 width\/height/);
  });
  test('sound without a subtitle file', () => {
    const dir = postPackage({ change: withMedia({ file: 'media/v.mp4' }), files: { 'media/v.mp4': mp4({ audio: true }), 'x': 'x'.repeat(10) }, rows: [row('r1', 'media/v.mp4')] });
    expect(checkPost(dir), 1, /sound and no subtitle file/);
  });
  test('a damaged header exits 2', () => {
    const dir = postPackage({ files: { 'media/pic.png': png(10, 10).subarray(0, 12) } });
    expect(checkPost(dir), 2, /PNG header is damaged/);
  });
  test('an unknown type exits 2', () => expect(checkPost(postPackage({ files: { 'media/pic.png': 'not a picture' } })), 2, /not a PNG/));
  test('an image without alternative text, or with the file name', () => {
    expect(checkPost(postPackage({ change: withMedia({ alt: '' }) })), 1, /without alternative text/);
    expect(checkPost(postPackage({ change: withMedia({ alt: 'pic.png' }) })), 1, /is the file name/);
  });
});

describe('a picture against limits that bind a post made by hand', () => {
  const LIMITS = { 'text.max': 1000, 'image.types': ['png'], 'image.maxBytes': 2000, 'image.maxPixels': 1_000_000, 'image.minRatio': 0.5, 'image.maxRatio': 2 };
  const judged = (options) => {
    const dir = postPackage({ approve: false, ...options });
    const file = put(dir, 'limits.json', limitRows('linkedin', LIMITS));
    const r = checkPost(dir, ON, ['--channels', file]);
    assert.doesNotMatch(r.out, /UNMEASURED/);
    return r;
  };
  const picture = (data) => ({ files: { 'media/pic.png': data } });
  test('missing, of the wrong type, size, shape or weight: exit 1 each', () => {
    const webp = Buffer.alloc(30);
    webp.write('RIFF', 0, 'latin1');
    webp.write('WEBPVP8X', 8, 'latin1');
    expect(judged({ change: withMedia({ file: 'media/no.png' }) }), 1, /media\/no\.png does not exist/);
    expect(judged({ change: withMedia({ file: 'media/a.webp' }), files: { 'media/a.webp': webp }, rows: [row('r1', 'media/a.webp')] }), 1, /does not take webp/);
    expect(judged(picture(png(1200, 900))), 1, /1080000 pixels/);
    expect(judged(picture(png(900, 300))), 1, /3 width\/height/);
    expect(judged(picture(Buffer.concat([png(800, 600), Buffer.alloc(2000)]))), 1, /2033 bytes; limit 2000 fixture/);
  });
  test('no alternative text, or the file name in its place: exit 1', () => {
    expect(judged({ ...picture(png(800, 600)), change: withMedia({ alt: ' ' }) }), 1, /without alternative text/);
    expect(judged({ ...picture(png(800, 600)), change: withMedia({ alt: 'PIC.PNG' }) }), 1, /is the file name/);
  });
});

describe('the shape and size of a picture under the shipped limits', () => {
  const shaped = (w, h, channel = 'linkedin') => checkPost(postPackage({ files: { 'media/pic.png': png(w, h) }, change: withPost({ channel }) }));
  test('an extreme shape or a tiny picture on LinkedIn is exit 1', () => {
    expect(shaped(9000, 10), 1, /900 width\/height; limit 3 /);
    expect(shaped(600, 1200), 1, /0\.5 width\/height; limit 0\.8 /);
    expect(shaped(500, 400), 1, /500 pixels wide; limit 552 .*read 2026-12-31/);
    expect(shaped(1200, 627), 0);
  });
  test('the figures of a single photo are not applied to a post with several, and that is said', () => {
    const two = checkPost(postPackage({
      files: { 'media/pic.png': png(9000, 10), 'media/two.png': png(9000, 10) },
      change: (p) => ({ ...p, media: [...p.media, { ...p.media[0], id: 'two', file: 'media/two.png' }], posts: [{ ...p.posts[0], channel: 'linkedin', media: ['pic', 'two'] }] }),
    }));
    assert.doesNotMatch(two.out, /limit (3|0\.8|552|276|5000000) /);
    assert.match(two.out, /linkedin: its figures for one photo were not applied to a post with 2/);
  });
  test('where a channel has no shape limit, that is said', () => {
    expect(shaped(9000, 10, 'mastodon'), 0, /mastodon: no dated limit on the shape of a picture, so the shape of media\/pic\.png was not checked/);
  });
  test('a fault beside something not measured is exit 1, with both lists', () => {
    expect(shaped(9000, 9000), 2);
    expect(checkPost(postPackage({ files: { 'media/pic.png': png(9000, 9000) }, change: withMedia({ alt: '' }) })), 1, /DEFECT .*alternative text/, /UNMEASURED .*81000000 pixels/);
  });
});

describe('words that say a model made it', () => {
  test('the common ways are accepted', () => {
    for (const text of ['AI generated', 'AI-generated video.', "Creato con l'IA", 'Video generato dall’IA', 'È stato generato con l’intelligenza artificiale', 'No music. Made with AI.', 'Non perderlo: generato con l\'IA', 'Created with AI', 'Video generated by AI', 'Made by AI', 'Contenuto generato con IA', 'Immagine creata con IA', 'Creato con intelligenza artificiale', 'Generato da IA']) assert.ok(saysModelMade(text), text);
  });
  test('the common Italian forms, with and without the article, are accepted', () => {
    for (const text of ['Video realizzato con IA', "Immagini generate con l'IA", "Video creato dall'IA", 'Clip prodotte con l’intelligenza artificiale', 'Fatto con l’IA', 'Voci generate dall’intelligenza artificiale', 'Video realizzati da un’IA']) assert.ok(saysModelMade(text), text);
    for (const text of ['Video non realizzato con IA', "Nessuna immagine generata con l'IA"]) assert.ok(!saysModelMade(text), text);
  });
  test('a denial is not one', () => {
    for (const text of ['This video was not made with AI', 'Not AI-generated', 'non-AI generated', 'Non è stato generato con l’IA', 'Never generated with AI', 'No AI-generated pictures here', 'This video wasn’t made with AI', "It isn't AI-generated", 'Nothing here is AI-generated', 'None of this is AI generated', '0% AI-generated', 'Zero AI-generated content', 'Neither the voice nor the pictures were AI-generated', 'Niente qui è generato con IA', 'Nulla è stato creato con IA', 'Nessuna immagine generata con IA', 'Né la voce è generata con IA']) assert.ok(!saysModelMade(text), text);
  });
  test('a channel with no label rule recorded is named, for realistic content', () => {
    const change = withMedia({ madeWith: 'ai-generated', realistic: true });
    expect(checkPost(postPackage({ change })), 0, /no label rule of linkedin is recorded here/);
  });
});

describe('claims', () => {
  test('a number with no row, in English and in Italian', () => {
    expect(checkPost(postPackage({ text: 'It cut review time by 40%.' })), 1, /number "40%" has no row/);
    expect(checkPost(postPackage({ text: 'Ha ridotto i tempi del 40 per cento.' })), 1, /"40 per cento" has no row/);
  });
  // ROADMAP M181: each of the four, in each language, alone in a post that is clean without it.
  const FOUR = {
    en: { number: ['It is used by 1,200 teams.', '1,200'], percentage: ['It cut review time by 40%.', '40%'], quotation: ['"It saved our whole release process" — Ada Rossi', 'Ada'], rating: ['Our users give it 4.8/5.', '4.8/5'] },
    it: { number: ['Lo usano 1.200 gruppi.', '1.200'], percentage: ['Ha ridotto i tempi del 40 per cento.', '40 per cento'], quotation: ['«Ci ha cambiato il lavoro di ogni giorno» — Ada Rossi', 'Ada'], rating: ['Chi lo usa gli dà 4,8/5.', '4,8/5'] },
  };
  for (const [lang, cases] of Object.entries(FOUR)) {
    for (const [what, [text, shown]] of Object.entries(cases)) {
      test(`${lang}: a ${what} with no source exits 1, and with one exits 0`, () => {
        const kind = what === 'percentage' ? 'number' : what;
        const r = checkPost(postPackage({ text }));
        expect(r, 1, new RegExp(`${kind} ".*" has no row in claims`));
        assert.ok(r.out.includes(shown), r.out);
        const claims = [{ text, source: { url: 'https://example.com/m', checkedOn: ON } }];
        expect(checkPost(postPackage({ text, change: (p) => ({ ...p, claims }) })), 0);
      });
    }
  }
  test('a first place and a name lent as proof, by the rules a page is read with', () => {
    assert.deepEqual(figuresIn('We are the number one tool. Trusted by Acme').map((c) => c.kind), ['ranking', 'endorsement']);
    assert.deepEqual(figuresIn('Siamo il numero uno. Scelto da Acme').map((c) => c.kind), ['ranking', 'endorsement']);
  });
  test('a first place or a trusted name that is not about what is offered passes', () => {
    const honest = ['Our number one goal is a clear page.', 'Il problema numero uno resta la chiarezza.', 'We are not the number one tool.', "It isn't the number one choice.", 'Non siamo il numero uno.',
      'A certificate trusted by Windows is needed.', 'A folder trusted by Claude Code runs its hooks.', 'Un certificato scelto da Windows si rinnova.', 'A root certificate trusted by Windows signs it.', 'The number one problem we solve is noise.', 'Our number one rule: read the log.', "Un'autorità scelta da Windows firma il file.", 'We are not trusted by Acme.'];
    for (const text of honest) assert.deepEqual(figuresIn(text), [], text);
    const claims = ['We are the number one tool.', 'Not only a tool: the number one tool.', 'Why not choose the number one tool?', 'Siamo il numero uno in Italia.', 'Trusted by Acme.', 'A tool trusted by Acme.', 'An open source tool trusted by Acme.', 'The app trusted by Acme.',
      'Uno strumento scelto da Acme.', "Un'applicazione scelta da Acme.", 'It is not hard. Trusted by Acme.', 'The number one reason teams switch.',
      'We are the number one task manager.', 'Emberdoor is the number one rule engine.', 'The number one problem solver for teams.', 'An assistant trusted by Google.', 'An extension trusted by Google and Amazon.',
      'A CLI trusted by Microsoft.', 'A website trusted by Google.', 'Un assistente scelto da Enel.', 'Un programma scelto da Enel.', 'A certificate manager trusted by Google.', 'Il gestore di regole numero uno.',
      'Why not the number one tool?', 'Perché non il numero uno?', 'The number one rule for teams that ship.', 'Any key trusted by Microsoft.'];
    for (const text of claims) assert.equal(figuresIn(text).length, 1, text);
    for (const text of claims) assert.equal(proofIn(text).length, 1, `on a page: ${text}`);
    expect(checkPost(postPackage({ text: honest.join('\n') })), 0);
  });
  test('a multiple and a star score written in words are read like their digits', () => {
    for (const text of ['Three times faster than before.', 'It is ten times cheaper.', 'Tre volte più veloce di prima.', 'Costa dieci volte meno.']) {
      assert.deepEqual(figuresIn(text).map((c) => c.kind), ['number'], text);
      assert.deepEqual(proofIn(text).map((c) => c.kind), ['number'], text);
    }
    for (const text of ['Rated five stars.', 'Valutato cinque stelle.', 'Our five-star reviews.', 'Le nostre recensioni a cinque stelle.']) {
      assert.deepEqual(figuresIn(text).map((c) => c.kind), ['rating'], text);
      assert.deepEqual(proofIn(text).map((c) => c.kind), ['rating'], text);
    }
    for (const text of ['We tried three times.', 'Run it two times, then stop.', 'Provalo due volte.', 'A hotel with five stars on its door.']) assert.deepEqual(figuresIn(text), [], text);
  });
  test('rating, vague quantity and attributed quotation', () => {
    assert.deepEqual(figuresIn('Rated 4.8/5 by thousands of users').map((c) => c.kind), ['rating', 'vague quantity']);
    assert.deepEqual(figuresIn('«Ci ha cambiato il lavoro di ogni giorno» — Ada Rossi').map((c) => c.kind), ['quotation']);
    assert.deepEqual(figuresIn('Ada says "it saved our release process"').map((c) => c.kind), ['quotation']);
  });
  test('quoted words that nobody is said to have spoken are not a claim', () => {
    assert.deepEqual(figuresIn('Scrivere «non fare mai push forzati» nelle istruzioni non lo impedisce, anche se la conclusione è «non mi serve».'), []);
  });
  test('licence names, versions, dates and list numbers are not claims', () => {
    assert.deepEqual(figuresIn('1. Apache-2.0, ES2022, MP4\n2. version 0.3.4 and v2 on 2027-01-10, 10 gennaio 2027, January 10, 2027 #ai2027 https://example.com/a/12'), []);
  });
  test('a claim row with a source read covers the number', () => {
    const claim = { text: 'by 40%', source: { url: 'https://example.com/m', checkedOn: ON } };
    expect(checkPost(postPackage({ text: 'It cut review time by 40%.', change: (p) => ({ ...p, claims: [claim] }) })), 0);
  });
  test('a claim row without a source, or with a missing file, is a defect', () => {
    const claims = [{ text: 'a', source: {} }, { text: 'b', source: { path: 'nope.md', checkedOn: ON } }];
    expect(checkPost(postPackage({ change: (p) => ({ ...p, claims }) })), 1, /no source/, /nope\.md does not exist/);
  });
  test('unfilled placeholders', () => expect(checkPost(postPackage({ text: 'Preview: [LINK] [A] {{name}} TODO' })), 1, /\[LINK\]/, /\[A\]/, /\{\{name\}\}/, /TODO/));
});

describe('who pays and how it was made', () => {
  const paid = (p) => ({ ...p, paid: 'yes' });
  test('paid without wording at the start', () => expect(checkPost(postPackage({ text: 'Look at this. ADV', change: paid })), 1, /does not open with accepted wording/));
  test('paid with wording passes', () => expect(checkPost(postPackage({ text: 'ADV Look at this.', change: paid })), 0));
  test('the accepted wording and its source are data, not code', () => {
    const data = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'data/disclosure.json'), 'utf8'));
    assert.ok(data.wording.length > 0 && data.url.startsWith('https://') && /^\d{4}-\d{2}-\d{2}$/.test(data.readOn));
    for (const f of ['lib/disclosure.mjs', 'scripts/check-post.mjs', 'scripts/check-video.mjs']) {
      const code = fs.readFileSync(path.join(PLUGIN, f), 'utf8');
      assert.doesNotMatch(code, /Sponsorizzato da|'Pubblicit|agcom\.it/, f);
    }
    expect(checkPost(postPackage({ text: 'Look at this.', change: paid })), 1, new RegExp(`${data.source}, read ${data.readOn}`), /not legal or professional advice/);
  });
  test('"in collaborazione con" alone names the AGCOM answer', () => {
    expect(checkPost(postPackage({ text: 'In collaborazione con Example: guarda.', change: paid })), 1, /AGCOM does not accept "in collaborazione con"/);
  });
  test('unknown payer exits 2', () => expect(checkPost(postPackage({ change: (p) => ({ ...p, paid: 'unknown' }) })), 2, /who pays is not known/));
  test('madeWith missing exits 2', () => expect(checkPost(postPackage({ change: withMedia({ madeWith: undefined }) })), 2, /"madeWith" must be/));
  for (const channel of ['youtube', 'tiktok']) {
    test(`realistic AI content with no label planned for ${channel}`, () => {
      const change = (p) => withPost({ channel })(withMedia({ madeWith: 'ai-generated', realistic: true })(p));
      expect(checkPost(postPackage({ change, approve: false })), 1, new RegExp(`no label planned for ${channel}.*page says "`));
    });
  }
  const SENTENCES = {
    youtube: 'We require creators to disclose AI-generated or altered content that seems realistic.',
    tiktok: 'we require creators to label AI-generated or significantly edited content that shows realistic-looking scenes or people',
  };
  for (const [channel, sentence] of Object.entries(SENTENCES)) {
    test(`with every limit known, a missing ${channel} label is exit 1 with the channel's own sentence`, () => {
      const change = (p) => withPost({ channel })(withMedia({ madeWith: 'ai-generated', realistic: true })(p));
      const dir = postPackage({ change, approve: false });
      const file = put(dir, 'limits.json', limitRows(channel, { 'text.max': 1000, 'image.types': ['png'] }));
      const r = checkPost(dir, ON, ['--channels', file]);
      expect(r, 1, /no label planned/);
      assert.ok(r.out.includes(`"${sentence}"`), r.out);
    });
  }
});

describe('rights', () => {
  const rows = (extra) => [row('r1', 'media/pic.png', extra)];
  test('no row', () => expect(checkPost(postPackage({ rows: [] })), 1, /is not in the asset-rights register/));
  test('expired is found; still running passes', () => {
    expect(checkPost(postPackage({ rows: rows({ expires: '2026-12-23' }) })), 1, /expired on 2026-12-23/);
    expect(checkPost(postPackage({ rows: rows({ expires: '2099-01-01' }) })), 0);
  });
  test('what has ended stays ended for a day in the past; a day to come must be covered too', () => {
    const judged = (expires, on) => {
      const report = createReport();
      checkRights(report, 'x', { rights: { rows: [{ ...row('r1', 'media/pic.png'), expires }] }, ref: 'r1', file: 'media/pic.png', use: 'social', commercial: true, on });
      return report.findings.length;
    };
    assert.deepEqual([judged('2026-03-01', '2026-02-01'), judged('2098-01-01', '2026-02-01'), judged('2098-01-01', '2098-01-01'), judged('2098-01-01', '2098-01-02')], [1, 0, 0, 1]);
  });
  test('non-commercial licence in a commercial post', () => {
    const extra = { origin: 'licensed', licence: { title: 'CC BY-NC', url: 'https://example.com', checkedOn: ON }, commercialUse: 'not-allowed' };
    expect(checkPost(postPackage({ rows: rows(extra) })), 1, /non-commercial licence/);
  });
  test('channel not permitted', () => expect(checkPost(postPackage({ rows: rows({ channels: ['print'] }) })), 1, /do not include "social"/));
});

describe('approval', () => {
  test('an approval dated after today is not one, whatever --on says; another day than today is said', () => {
    const dir = postPackage();
    const pack = JSON.parse(fs.readFileSync(path.join(dir, 'post.json'), 'utf8'));
    put(dir, 'post.json', { ...pack, approval: { ...pack.approval, on: '2098-01-01' } });
    const r = checkPost(dir, '2099-01-01');
    assert.match(r.out, /approval\.on is missing or in the future/);
    assert.match(r.out, /this answer is about 2099-01-01, not about today/);
  });
  test('not approved', () => expect(checkPost(postPackage({ approve: false })), 1, /nobody has approved/));
  test('one character changed after approval', () => {
    const dir = postPackage();
    put(dir, 'text/linkedin.txt', 'We wrote a check. Try it!');
    expect(checkPost(dir), 1, /changed after it was approved/);
  });
  test('a media byte or a rights row changed after approval', () => {
    const dir = postPackage();
    put(dir, 'media/pic.png', png(1201, 627));
    expect(checkPost(dir), 1, /changed after it was approved/);
    const other = postPackage();
    put(other, 'asset-rights.json', { rows: [row('r1', 'media/pic.png', { holder: 'Someone else' })] });
    expect(checkPost(other), 1, /changed after it was approved/);
  });
  test('a subtitle file or a claim source changed after approval', () => {
    const change = (p) => ({
      ...p,
      media: [{ ...p.media[0], file: 'media/v.mp4', subtitles: ['media/v.srt'] }],
      claims: [{ text: 'by 40%', source: { path: 'm.md', checkedOn: ON } }],
    });
    const make = () => postPackage({ change, text: 'by 40%', files: { 'media/v.mp4': mp4(), 'media/v.srt': 'a', 'm.md': '40' }, rows: [row('r1', 'media/v.mp4')] });
    const dir = make();
    expect(checkPost(dir), 0);
    put(dir, 'media/v.srt', 'b');
    expect(checkPost(dir), 1, /changed after it was approved/);
    const other = make();
    put(other, 'm.md', '41');
    expect(checkPost(other), 1, /changed after it was approved/);
  });
  test('an approver who is not on the list', () => {
    const dir = postPackage();
    put(dir, '.emberdoor/config.json', { marketing: { approvers: ['Someone'] } });
    expect(checkPost(dir), 1, /not in marketing\.approvers/);
  });
});

describe('nothing is published', () => {
  test('the skill denies every connector tool', () => {
    const skill = fs.readFileSync(path.join(PLUGIN, 'skills/prepare-post/SKILL.md'), 'utf8');
    assert.match(skill, /^disallowed-tools: mcp__\*$/m);
    assert.doesNotMatch(/^allowed-tools: (.*)$/m.exec(skill)[1], /mcp__/);
  });
  test('the code reaches no network and starts no program from the post check', () => {
    for (const f of ['scripts/check-post.mjs', 'lib/channels.mjs', 'lib/claims.mjs', 'lib/rights.mjs', 'lib/media.mjs', 'lib/report.mjs']) {
      assert.doesNotMatch(fs.readFileSync(path.join(PLUGIN, f), 'utf8'), /node:(https?|net|dgram|child_process)|\bfetch\(/, f);
    }
  });
  test('a missing argument is exit 2', () => assert.equal(run('check-post.mjs', []).code, 2));
});
