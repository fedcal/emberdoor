/** The page of the mockups: shows each approach of the design record and sends the choice of the person. */
const at = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };

function drawingOf({ index, name, file, drawn }) {
  if (!drawn) return make('p', { className: 'missing' }, `No mockup yet. It is read from ${file}.`);
  const frame = make('iframe', { title: `Mockup of ${name}`, src: `mockup/${index}` });
  // Empty: no scripts, no forms, no links to the page around it.
  frame.setAttribute('sandbox', '');
  return frame;
}

function sectionOf(a) {
  const button = make('button', { type: 'button', id: `choose-${a.index}` });
  button.addEventListener('click', () => choose(a.index));
  return make('section', {}, make('h2', {}, a.name), make('p', {}, a.tradeoffs), drawingOf(a), button);
}

function show({ intent, approved, approaches }) {
  at('intent').textContent = intent;
  const chosen = approaches.find((a) => a.chosen);
  at('state').textContent = approved ? 'This design was already approved, so the choice cannot be changed here.' : chosen ? `Chosen: ${chosen.name}. It is in the design record.` : 'Nothing is chosen yet.';
  if (at('approaches').childElementCount !== approaches.length) at('approaches').replaceChildren(...approaches.map(sectionOf));
  // Only the buttons change after that: a mockup drawn again would load again before the person's eyes.
  for (const a of approaches) {
    const button = at(`choose-${a.index}`);
    button.disabled = approved;
    button.textContent = a.chosen ? `Chosen: ${a.name}` : `Choose ${a.name}`;
    button.setAttribute('aria-pressed', String(a.chosen));
  }
}

async function ask(where, options) {
  const answer = await fetch(where, options);
  if (!answer.ok) throw new Error(await answer.text());
  return answer.json();
}
async function choose(index) {
  try {
    show(await ask('choose', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ index }) }));
  } catch (e) { at('state').textContent = `The choice was not written. ${e.message}`; }
}

try { show(await ask('design')); } catch (e) { at('state').textContent = `The design record could not be shown. ${e.message}`; }
document.body.dataset.shown = 'yes';
