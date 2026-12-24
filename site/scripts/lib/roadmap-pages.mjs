// Renders the generated roadmap and decision-log pages (EN and IT) from the models built by roadmap-site.mjs.
// Chrome (headings, labels, explanations) is translated; roadmap text is never translated. On the Italian page
// it sits inside <span lang="en">, so the data is identical in both languages.
import { compressIds, cellText, issueSearchUrl, roadmapSectionUrl, share, REPO_URL, ROADMAP_URL, ORDER_STATES } from './roadmap-site.mjs';

const NOTE = (src) => `<!-- Generated from ${src} by site/scripts/${src === 'ROADMAP.md' ? 'gen-roadmap' : 'gen-decisions'}.mjs. Do not edit; edit ${src === 'ROADMAP.md' ? 'ROADMAP.md' : 'ROADMAP.md or docs/adr/README.md'}. -->`;
const yaml = (s) => JSON.stringify(s);
const roadmapLink = (text) => `[${text}](${ROADMAP_URL})`;

/** Wraps roadmap text so the Italian page marks it as English; the English page prints it as is. */
const maker = (lang) => (text) => (lang === 'it' && text !== '' ? `<span lang="en">${text}</span>` : text);

const STR = {
  en: {
    title: 'Roadmap',
    description: 'What Emberdoor plans to build, in what order, and how many exit criteria are met, generated from ROADMAP.md at build time.',
    intro: (rev) => `This page is generated from ${roadmapLink('`ROADMAP.md`')} on every build, so it cannot lag the file. The roadmap was last revised on ${rev}. Every figure below is recounted from the file's checkboxes during the build, and the build fails when the table at the top of the file disagrees with the recount.`,
    howTitle: 'How to read this roadmap',
    howLines: (n) => [
      'Emberdoor has one maintainer, and this page shows what the maintainer plans to build.',
      `A milestone is one deliverable with an id such as \`M82\`; phases and tracks group milestones (${n} milestones today).`,
      'A milestone lists its exit criteria as boxes. A box is ticked only when the work is merged on `main`.',
      'A milestone is done when every one of its boxes is ticked.',
      'A target such as `0.3.4` is the release a milestone is expected to ship in. It states an order, not a date.',
      'Progress counts criteria met. It does not measure whether a project becomes stronger with Emberdoor.',
    ],
    meaningTitle: 'What ids, targets and boxes mean',
    meaning: (range) => [
      `**Milestone ids** (${range}) are stable: an id is never renumbered or reused. A milestone that dies moves to "Not now" with its reason. Ids that start with E and V name evidence items and validation tests, not milestones.`,
      '**Targets** are version numbers (the minor rolls over after patch 10, and a version no longer marks a phase), an ordinal for Track V, or "unassigned" with the decision that orders the milestone. Each milestone reached is a patch release, so an unplanned fix shifts the targets after it. Cite a milestone by its id.',
      '**Boxes** are lines that start with `- [x]` (met, with the figure or command output that met it) or `- [ ]` (not met). A partly met box says which part is done.',
      '**Status** on this page comes only from a milestone\'s boxes and headings: done, in progress with the count, not started, or reserved while a milestone has no criteria yet.',
    ],
    progressTitle: 'Progress',
    progressIntro: (t, n, p) => `${t} of ${n} exit-criteria boxes are ticked (${p}%).`,
    progressRule: 'The count follows the roadmap\'s own rule: every line that starts, after optional spaces, with `- [x]` or `- [ ]`, counted under the `### 5.n` heading it follows. Gate boxes belong to their section, so the milestone column is lower than the section column.',
    progressCols: ['Section', 'Ticked', 'Boxes', 'Share', 'In milestones (ticked of boxes)'],
    progressTotal: 'All of section 5',
    nowTitle: 'Being worked on now',
    nowIntro: (now, all) => `${now} of ${all} milestones are current work. The start-now table of ROADMAP.md (section 5.14.1) is the one place that says so; whether a milestone is finished is read from its boxes, not from that table.`,
    nowStateCols: ['Order', 'Milestones', 'Count'],
    nowDecisionTitle: 'What orders the current work',
    nowDecisionCols: ['Ordered by', 'Milestones'],
    nowBase: 'the roadmap\'s base order',
    nowP0: (ids) => `The P0 set, marked in the milestone headings: ${ids}.`,
    milestonesTitle: 'Milestones',
    milestonesIntro: (n, range) => `${n} milestones (${range}), grouped by the section of ROADMAP.md that holds them. The issue link searches GitHub issues whose title starts with the id; a milestone with no match has not been synced yet. The section link opens the milestone in ROADMAP.md.`,
    milestoneCols: ['Id', 'Milestone', 'Status', 'Order', 'Target', 'Depends on', 'GitHub'],
    groupLine: (n, t, m) => `${n} milestones; ${t} of ${m} milestone boxes ticked.`,
    done: 'done',
    inProgress: (n, m) => `in progress, ${n} of ${m}`,
    notStarted: (m) => `not started, 0 of ${m}`,
    reserved: 'reserved, no criteria yet',
    none: 'none',
    seeSection: 'see the section',
    issue: 'Issue search',
    section: 'Section',
    orderLabel: {
      now: 'current work',
      'after-track-v-gate': 'after the Track V gate',
      later: 'later, ordered by its own gate or trigger',
      open: 'order is an open question',
    },
    afterMeasurement: (id) => `after the token measurement of ${id}`,
    notNowTitle: 'Not now',
    notNowIntro: (n) => `${n} items are deliberately not planned now, each with its reason and the condition that reopens it, as section 9 of ROADMAP.md records them. A row marked as superseded says so in its own text.`,
    notNowCols: ['Item', 'Not now because', 'Revisit when'],
    questionsTitle: 'Open questions',
    questionsText: (n, url) => `${n} questions are open. Each is stated as a question with the milestone it blocks; none is answered until the maintainer answers it. They are listed in [section 7.2 of ROADMAP.md](${url}).`,
  },
  it: {
    title: 'Roadmap',
    description: 'Che cosa Emberdoor prevede di costruire, in quale ordine e quanti criteri di uscita sono soddisfatti, generata da ROADMAP.md a ogni build.',
    intro: (rev) => `Questa pagina è generata da ${roadmapLink('`ROADMAP.md`')} a ogni build, quindi non può restare indietro rispetto al file. La roadmap è stata rivista l'ultima volta il ${rev}. Ogni cifra qui sotto è ricontata dalle caselle del file durante la build, e la build fallisce se la tabella in cima al file non coincide con il riconteggio.`,
    howTitle: 'Come leggere questa roadmap',
    howLines: (n) => [
      'Emberdoor ha un solo maintainer, e questa pagina mostra che cosa il maintainer prevede di costruire.',
      `Una milestone è un risultato consegnabile con un id come \`M82\`; fasi e tracce raggruppano le milestone (oggi ${n} milestone).`,
      'Una milestone elenca i criteri di uscita come caselle. Una casella è spuntata solo quando il lavoro è unito su `main`.',
      'Una milestone è completata quando ogni sua casella è spuntata.',
      'Un obiettivo come `0.3.4` è il rilascio in cui si prevede che la milestone esca. Indica un ordine, non una data.',
      'Il progresso conta i criteri soddisfatti. Non misura se un progetto diventa più solido con Emberdoor.',
    ],
    meaningTitle: 'Che cosa significano id, obiettivi e caselle',
    meaning: (range) => [
      `**Gli id delle milestone** (${range}) sono stabili: un id non viene mai rinumerato né riusato. Una milestone che decade passa a «Non ora» con il suo motivo. Gli id che iniziano con E e V indicano elementi di evidenza e test di validazione, non milestone.`,
      '**Gli obiettivi** sono numeri di versione (il minore riparte dopo la patch 10 e una versione non indica più una fase), un ordinale per il Track V, oppure «unassigned» con la decisione che ordina la milestone. Ogni milestone raggiunta è un rilascio di patch, quindi una correzione non pianificata sposta gli obiettivi successivi. Cita una milestone con il suo id.',
      '**Le caselle** sono righe che iniziano con `- [x]` (soddisfatta, con la cifra o l\'output del comando che l\'ha soddisfatta) o `- [ ]` (non soddisfatta). Una casella soddisfatta in parte dice quale parte è fatta.',
      '**Lo stato** in questa pagina deriva solo dalle caselle e dai titoli di una milestone: completata, in corso con il conteggio, non iniziata, oppure riservata finché la milestone non ha ancora criteri.',
    ],
    progressTitle: 'Progresso',
    progressIntro: (t, n, p) => `${t} caselle dei criteri di uscita su ${n} sono spuntate (${p}%).`,
    progressRule: 'Il conteggio segue la regola della roadmap: ogni riga che inizia, dopo spazi facoltativi, con `- [x]` o `- [ ]`, contata sotto il titolo `### 5.n` che la precede. Le caselle dei gate appartengono alla loro sezione, quindi la colonna delle milestone è più bassa di quella delle sezioni.',
    progressCols: ['Sezione', 'Spuntate', 'Caselle', 'Quota', 'Nelle milestone (spuntate su caselle)'],
    progressTotal: 'Tutta la sezione 5',
    nowTitle: 'In lavorazione adesso',
    nowIntro: (now, all) => `${now} milestone su ${all} sono lavoro in corso. La tabella «start-now» di ROADMAP.md (sezione 5.14.1) è l'unico posto che lo dice; se una milestone è finita si legge dalle sue caselle, non da quella tabella.`,
    nowStateCols: ['Ordine', 'Milestone', 'Numero'],
    nowDecisionTitle: 'Che cosa ordina il lavoro in corso',
    nowDecisionCols: ['Ordinato da', 'Milestone'],
    nowBase: 'l\'ordine di base della roadmap',
    nowP0: (ids) => `L'insieme P0, indicato nei titoli delle milestone: ${ids}.`,
    milestonesTitle: 'Milestone',
    milestonesIntro: (n, range) => `${n} milestone (${range}), raggruppate per la sezione di ROADMAP.md che le contiene. Il link alle issue cerca su GitHub le issue il cui titolo inizia con l'id; una milestone senza risultati non è ancora stata sincronizzata. Il link alla sezione apre la milestone in ROADMAP.md.`,
    milestoneCols: ['Id', 'Milestone', 'Stato', 'Ordine', 'Obiettivo', 'Dipende da', 'GitHub'],
    groupLine: (n, t, m) => `${n} milestone; ${t} caselle su ${m} spuntate.`,
    done: 'completata',
    inProgress: (n, m) => `in corso, ${n} di ${m}`,
    notStarted: (m) => `non iniziata, 0 di ${m}`,
    reserved: 'riservata, ancora senza criteri',
    none: 'nessuna',
    seeSection: 'vedi la sezione',
    issue: 'Ricerca issue',
    section: 'Sezione',
    orderLabel: {
      now: 'lavoro in corso',
      'after-track-v-gate': 'dopo il gate del Track V',
      later: 'più avanti, con un proprio gate o trigger',
      open: 'ordine ancora da decidere (domanda aperta)',
    },
    afterMeasurement: (id) => `dopo la misura dei token di ${id}`,
    notNowTitle: 'Non ora',
    notNowIntro: (n) => `${n} voci non sono pianificate ora di proposito, ciascuna con il suo motivo e la condizione che la riapre, come le registra la sezione 9 di ROADMAP.md. Una riga superata lo dice nel proprio testo.`,
    notNowCols: ['Voce', 'Non ora perché', 'Da rivedere quando'],
    questionsTitle: 'Domande aperte',
    questionsText: (n, url) => `${n} domande sono aperte. Ciascuna è formulata come domanda, con la milestone che blocca; nessuna ha risposta finché non risponde il maintainer. Sono elencate nella [sezione 7.2 di ROADMAP.md](${url}).`,
  },
};

const row = (cells) => `| ${cells.join(' | ')} |`;
const table = (header, rows) => [row(header), row(header.map(() => '---')), ...rows.map(row)].join('\n');

function orderLabel(s, state) {
  const m = /^after-(m\d+)-measurement$/.exec(state);
  if (m) return s.afterMeasurement(m[1].toUpperCase());
  return s.orderLabel[state] ?? s.orderLabel.open;
}

function statusLabel(s, st) {
  if (st.kind === 'done') return s.done;
  if (st.kind === 'in-progress') return s.inProgress(st.ticked, st.total);
  if (st.kind === 'not-started') return s.notStarted(st.total);
  return s.reserved;
}

/** "Page chrome" common to both pages: front matter and generation note. */
const front = (s, rev, extra = '') => `---\ntitle: ${yaml(s.title)}\ndescription: ${yaml(s.description)}\neditUrl: ${yaml('https://github.com/fedcal/emberdoor/edit/main/ROADMAP.md')}\n${extra}last_reviewed: ${yaml(rev)}\n---\n`;

export function renderRoadmap(model, lang) {
  const s = STR[lang];
  const r = maker(lang);
  const ms = model.milestones;
  const ids = ms.map((m) => m.id);
  const range = compressIds(ids);
  const known = new Set(ids);
  const lines = [front(s, model.revision), NOTE('ROADMAP.md'), '', s.intro(model.revision), '', `## ${s.howTitle}`, ''];
  lines.push(...s.howLines(ms.length).map((l, i) => `${i + 1}. ${l}`), '', `### ${s.meaningTitle}`, '', ...s.meaning(range).map((l) => `- ${l}`), '');

  // Progress
  const t = model.totals;
  lines.push(`## ${s.progressTitle}`, '', s.progressIntro(t.ticked, t.total, share(t.ticked, t.total)), '', s.progressRule, '');
  const progressRows = model.sections.filter((x) => x.total > 0).map((sec) => {
    const mine = ms.filter((m) => m.section === sec.number);
    const mt = mine.reduce((a, m) => a + m.status.total, 0);
    const mk = mine.reduce((a, m) => a + m.status.ticked, 0);
    return [r(cellText(sec.title)), String(sec.ticked), String(sec.total), `${share(sec.ticked, sec.total)}%`, mine.length ? `${mk} / ${mt}` : '—'];
  });
  const allM = ms.reduce((a, m) => ({ k: a.k + m.status.ticked, t: a.t + m.status.total }), { k: 0, t: 0 });
  progressRows.push([`**${s.progressTotal}**`, `**${t.ticked}**`, `**${t.total}**`, `**${share(t.ticked, t.total)}%**`, `**${allM.k} / ${allM.t}**`]);
  lines.push(table(s.progressCols, progressRows), '');

  // Now
  const nowIds = model.startNow.filter((x) => x.state === 'now').map((x) => x.id);
  lines.push(`## ${s.nowTitle}`, '', s.nowIntro(nowIds.length, model.startNow.length), '');
  const states = [...new Set([...ORDER_STATES, ...model.startNow.map((x) => x.state)])];
  const stateRows = states.map((state) => {
    const group = model.startNow.filter((x) => x.state === state).map((x) => x.id);
    return group.length ? [orderLabel(s, state), compressIds(group), String(group.length)] : null;
  }).filter(Boolean);
  lines.push(table(s.nowStateCols, stateRows), '');
  const byDecision = new Map();
  model.startNow.filter((x) => x.state === 'now').forEach((x) => {
    const key = x.decision.trim() === '—' || x.decision.trim() === '' ? '' : x.decision.trim();
    byDecision.set(key, [...(byDecision.get(key) ?? []), x.id]);
  });
  lines.push(`### ${s.nowDecisionTitle}`, '', table(s.nowDecisionCols, [...byDecision].sort((a, b) => a[1].length - b[1].length || a[0].localeCompare(b[0])).map(([key, group]) => [key === '' ? s.nowBase : r(cellText(key)), compressIds(group)])), '');
  const p0 = ms.filter((m) => m.p0).map((m) => m.id);
  if (p0.length) lines.push(s.nowP0(compressIds(p0)), '');

  // Milestones
  lines.push(`## ${s.milestonesTitle}`, '', s.milestonesIntro(ms.length, range), '');
  for (const sec of model.sections) {
    const mine = ms.filter((m) => m.section === sec.number);
    if (mine.length === 0) continue;
    const mt = mine.reduce((a, m) => a + m.status.total, 0);
    const mk = mine.reduce((a, m) => a + m.status.ticked, 0);
    lines.push(`### ${r(cellText(sec.title))}`, '', s.groupLine(mine.length, mk, mt), '');
    lines.push(table(s.milestoneCols, mine.map((m) => {
      const deps = m.deps.length
        ? m.deps.map((d) => (known.has(d) ? `[${d}](#${d.toLowerCase()})` : `\`${d}\``)).join(', ')
        : /^nothing\b/i.test(m.dependsOn ?? '') || !m.dependsOn ? s.none : `[${s.seeSection}](${roadmapSectionUrl(m.anchor)})`;
      return [
        `<a id="${m.id.toLowerCase()}"></a>**${m.id}**`,
        r(cellText(m.name)),
        statusLabel(s, m.status),
        m.order ? orderLabel(s, m.order.state) : '—',
        m.target ? r(cellText(m.target)) : '—',
        deps,
        `[${s.issue}](${issueSearchUrl(m.id)}) · [${s.section}](${roadmapSectionUrl(m.anchor)})`,
      ];
    })), '');
  }

  // Not now
  lines.push(`## ${s.notNowTitle}`, '', s.notNowIntro(model.notNow.length), '');
  lines.push(table(s.notNowCols, model.notNow.map((x) => [r(cellText(x.item)), r(cellText(x.reason)), r(cellText(x.revisit))])), '');

  // Open questions
  lines.push(`## ${s.questionsTitle}`, '', s.questionsText(model.questions.ids.length, `${ROADMAP_URL}#${model.questions.anchor}`), '');
  return `${lines.join('\n').trimEnd()}\n`;
}

/* ------------------------------------------------------------------ decisions */

const DSTR = {
  en: {
    title: 'Decision log',
    description: 'Every maintainer decision recorded in ROADMAP.md, what each supersedes, and the accepted architecture decision records.',
    intro: (n, rev, url) => `This page is generated from section 7.2 of ${roadmapLink('`ROADMAP.md`')} and from the index of ${'`docs/adr/README.md`'} on every build. It lists the ${n} decisions the roadmap records, numbered from D1. The roadmap was last revised on ${rev}. A decision that was replaced stays here, marked, because the roadmap deletes nothing. [Section 7.2](${url}) holds the open questions.`,
    decisionsTitle: 'Maintainer decisions',
    decisionsIntro: (n, cur, sup) => `${n} decisions: ${cur} current, ${sup} superseded or narrowed. A number missing from the Id column is not in the roadmap's decision table.`,
    cols: ['Id', 'Date', 'Topic', 'Decision', 'Supersession'],
    states: { current: 'current', superseded: 'superseded', partial: 'superseded or narrowed in part' },
    supersededBy: 'Superseded by',
    supersedes: 'Supersedes',
    notePrefix: 'Note',
    adrTitle: 'Architecture decision records',
    adrIntro: (acc, all, url) => `${acc} of ${all} records are accepted. Each record is a file in [\`docs/adr/\`](${url}); an accepted record is never edited except for its status line.`,
    adrCols: ['Record', 'Title', 'Status', 'Date', 'Supersedes'],
    questions: (n, url) => `${n} questions are open; see [section 7.2 of ROADMAP.md](${url}).`,
  },
  it: {
    title: 'Registro delle decisioni',
    description: 'Ogni decisione del maintainer registrata in ROADMAP.md, che cosa sostituisce, e i registri delle decisioni architetturali accettati.',
    intro: (n, rev, url) => `Questa pagina è generata dalla sezione 7.2 di ${roadmapLink('`ROADMAP.md`')} e dall'indice di ${'`docs/adr/README.md`'} a ogni build. Elenca le ${n} decisioni che la roadmap registra, numerate da D1. La roadmap è stata rivista l'ultima volta il ${rev}. Una decisione sostituita resta qui, segnata, perché la roadmap non cancella nulla. La [sezione 7.2](${url}) contiene le domande aperte.`,
    decisionsTitle: 'Decisioni del maintainer',
    decisionsIntro: (n, cur, sup) => `${n} decisioni: ${cur} in vigore, ${sup} superate o ristrette. Un numero mancante nella colonna Id non è nella tabella delle decisioni della roadmap.`,
    cols: ['Id', 'Data', 'Argomento', 'Decisione', 'Sostituzione'],
    states: { current: 'in vigore', superseded: 'superata', partial: 'superata o ristretta in parte' },
    supersededBy: 'Superata da',
    supersedes: 'Sostituisce',
    notePrefix: 'Nota',
    adrTitle: 'Registri delle decisioni architetturali',
    adrIntro: (acc, all, url) => `${acc} registri su ${all} sono accettati. Ogni registro è un file in [\`docs/adr/\`](${url}); un registro accettato non si modifica se non nella riga di stato.`,
    adrCols: ['Registro', 'Titolo', 'Stato', 'Data', 'Sostituisce'],
    questions: (n, url) => `${n} domande sono aperte; vedi la [sezione 7.2 di ROADMAP.md](${url}).`,
  },
};

export function renderDecisions(model, log, adrs, lang) {
  const s = DSTR[lang];
  const r = maker(lang);
  const ds = log.decisions;
  const sup = ds.filter((d) => d.state !== 'current').length;
  const accepted = adrs.filter((a) => a.status === 'accepted');
  const url72 = `${ROADMAP_URL}#${log.anchor}`;
  const adrDir = `${REPO_URL}/tree/main/docs/adr`;
  const front2 = `---\ntitle: ${yaml(s.title)}\ndescription: ${yaml(s.description)}\neditUrl: ${yaml('https://github.com/fedcal/emberdoor/edit/main/ROADMAP.md')}\nlast_reviewed: ${yaml(model.revision)}\n---\n`;
  const lines = [front2, NOTE('ROADMAP.md'), '', s.intro(ds.length, model.revision, url72), '', `## ${s.decisionsTitle}`, '', s.decisionsIntro(ds.length, ds.length - sup, sup), ''];
  const ref = (id) => `[${id}](#${id.toLowerCase()})`;
  lines.push(table(s.cols, ds.map((d) => {
    const parts = [`**${s.states[d.state]}**`];
    if (d.supersededBy.length) parts.push(`${s.supersededBy} ${d.supersededBy.map(ref).join(', ')}`);
    if (d.supersedes.length) parts.push(`${s.supersedes} ${d.supersedes.map(ref).join(', ')}`);
    if (d.state !== 'current') for (const n of d.notes) parts.push(`${s.notePrefix}: ${r(cellText(n))}`);
    return [`<a id="${d.id.toLowerCase()}"></a>**${d.id}**`, d.date ?? '—', r(cellText(d.topic)), r(cellText(d.decision)), parts.join('<br>') + ' <!-- count-exempt -->'];
  })), '');
  lines.push(`## ${s.adrTitle}`, '', s.adrIntro(accepted.length, adrs.length, adrDir), '');
  lines.push(table(s.adrCols, adrs.map((a) => [`[${a.number}](${REPO_URL}/blob/main/docs/adr/${a.file})`, r(cellText(a.title)), a.status, a.date, a.supersedes === '—' ? '—' : r(cellText(a.supersedes))])), '');
  lines.push(`## ${lang === 'en' ? 'Open questions' : 'Domande aperte'}`, '', s.questions(model.questions.ids.length, url72), '');
  return `${lines.join('\n').trimEnd()}\n`;
}
