/**
 * The one source of the brand kit. Change a value here, run `node site/scripts/make-brand.mjs`, and every
 * file of the kit follows. No name is drawn into a shape: the wordmark is set from `APP.name` each time.
 */
export { PALETTE, BRAND as COPPER, NEUTRAL as SLATE } from '../../desktop/src/ui/palette.mjs';

export const APP = Object.freeze({
  /** Chosen by the maintainer on 2026-12-24. For the kit and the press sheet this line is the only place to change it. */
  name: 'Emberdoor',
  /** The line under the name: { it: '…', en: '…' }. `null` while the maintainer decides it: nothing that prints it is made. */
  under: null,
  /** Reverse-DNS identifier. It names the Linux icon files and does not change with the name. */
  id: 'dev.federicocalo.foundry',
  /** Address of the page of the preview, once it can be downloaded. */
  download: null,
});

export const FRAMEWORK = Object.freeze({ name: 'Foundry' });
export const LINKS = Object.freeze({ code: 'github.com/fedcal/foundry', site: 'fedcal.github.io/foundry' });
export const FONT = Object.freeze({ family: 'Sora', file: 'fonts/Sora.ttf', licence: 'fonts/Sora-OFL.txt', videoName: 'Sora-Regular_SemiBold' });

/** Words on the images. `{app}` and `{framework}` become the two names. */
export const WORDS = Object.freeze({
  it: {
    promise: 'Regole applicate, non suggerite.',
    what: '{framework}: framework open source e app desktop. Prima versione.',
    problem: 'Mai push forzati.',
    problemWhy: 'L’hai scritto nelle istruzioni del tuo agente. Resta un consiglio: può ignorarlo.',
    limits: 'Che cosa non fa ancora',
    limitsList: ['L’app non avvia agenti e non gestisce il rilascio.', 'Le approvazioni sono una demo.', 'I controlli non vedono tutto: i limiti sono nella documentazione.'],
    ask: 'Provala. Dimmi dove si rompe.',
    preview: 'Anteprima per Linux. Mac più avanti.',
    fine: 'Open source (Apache-2.0), gratis. Fatta da una persona, con l’aiuto dell’IA. Progetto indipendente, non affiliato ad Anthropic.',
    lowerThird: '{app}', lowerThirdSub: 'Prima anteprima',
  },
  en: {
    promise: 'Rules applied, not suggested.',
    what: '{framework}: an open source framework and a desktop app. First version.',
    problem: 'Never force-push.',
    problemWhy: 'You wrote it in your agent’s instructions. It is still advice: the agent can ignore it.',
    limits: 'What it does not do yet',
    limitsList: ['The app does not run agents or manage releases.', 'The approvals are a demo.', 'The checks do not see everything: the limits are documented.'],
    ask: 'Try it. Tell me where it breaks.',
    preview: 'Preview for Linux. Mac later.',
    fine: 'Open source (Apache-2.0), free. Made by one person, with AI help. Independent project, not affiliated with Anthropic.',
    lowerThird: '{app}', lowerThirdSub: 'First preview',
  },
});
