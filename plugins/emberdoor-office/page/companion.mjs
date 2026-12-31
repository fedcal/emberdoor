/** The page of the mockups: shows each approach of the design record and sends the choice of the person. */
const at = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };

function drawingOf({ name, file, drawn, fault }) {
  if (fault) return make('p', { className: 'missing' }, `The mockup in ${file} is not shown. It holds ${fault}, which is not on the list of what a drawing may hold.`);
  if (!drawn) return make('p', { className: 'missing' }, `No mockup yet. It is read from ${file}.`);
  const frame = make('iframe', { title: `Mockup of ${name}`, src: `mockup/${file}` });
  // Empty: no scripts, no forms, no links to the page around it.
  frame.setAttribute('sandbox', '');
  return frame;
}

function sectionOf(a) {
  const button = make('button', { type: 'button', id: `choose-${a.index}` });
  button.addEventListener('click', () => choose(a));
  return make('section', {}, make('h2', {}, a.name), make('p', {}, a.tradeoffs), drawingOf(a), button);
}

function show({ intent, approved, approaches }) {
  at('intent').textContent = intent;
  const chosen = approaches.find((a) => a.chosen);
  at('state').textContent = approved ? 'This design was already approved, so the choice cannot be changed here.' : chosen ? `Chosen: ${chosen.name}. Tell Claude in the chat: this page cannot know who pressed the button.` : 'Nothing is chosen yet.';
  const key = JSON.stringify(approaches.map((a) => ({ ...a, chosen: null })));
  if (at('approaches').dataset.shows !== key) { at('approaches').dataset.shows = key; at('approaches').replaceChildren(...approaches.map(sectionOf)); }
  // Only the buttons change when one is chosen: a mockup drawn again would load again before the person's eyes.
  for (const a of approaches) {
    const button = at(`choose-${a.index}`);
    button.disabled = approved;
    button.textContent = a.chosen ? `Chosen: ${a.name}` : `Choose ${a.name}`;
    button.setAttribute('aria-pressed', String(a.chosen));
  }
}

async function ask(where, options) {
  const answer = await fetch(where, options);
  if (!answer.ok) throw Object.assign(new Error((await answer.text()).trim()), { status: answer.status });
  return answer.json();
}
async function choose({ index, name }) {
  try {
    show(await ask('choose', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ index, name }) }));
  } catch (e) {
    const now = e.status === 409 ? await ask('design').catch(() => null) : null;
    if (now) show(now);
    at('state').textContent = `The choice was not written. ${e.message}${now && !now.approved ? ' What is below is the record as it is now. Choose again.' : ''}`;
  }
}

try { show(await ask('design')); } catch (e) { at('state').textContent = `The design record could not be shown. ${e.message}`; }
document.body.dataset.shown = 'yes';
