/**
 * The one source of the brand kit. Change a value here, run `node site/scripts/make-brand.mjs`, and every
 * file of the kit follows. No name is drawn into a shape: the wordmark is set from `BRAND.name` each time.
 */
export { PALETTE, BRAND as COPPER, NEUTRAL as SLATE } from './palette.mjs';

/**
 * One identity for the whole product, framework and desktop app, chosen by the maintainer on 2026-12-24.
 * For the kit, the press sheet and the pictures of the site these lines are the only place to change it.
 */
export const BRAND = Object.freeze({
  name: 'Emberdoor',
  /** Only in a text where the app must be told apart from the plugins. Never on a picture. */
  desktop: 'Emberdoor Desktop',
  /** Reverse-DNS identifier of the app. It names the Linux icon files. */
  id: 'dev.federicocalo.emberdoor',
  /** Address of the page of the preview, once the app can be downloaded. */
  download: 'https://github.com/fedcal/emberdoor/releases',
});

export const LINKS = Object.freeze({ code: 'github.com/fedcal/emberdoor', site: 'emberdoor.federicocalo.dev' });
export const FONT = Object.freeze({ family: 'Sora', file: 'fonts/Sora.ttf', licence: 'fonts/Sora-OFL.txt', videoName: 'Sora-Regular_SemiBold' });

/** Words on the images. The name is beside the mark, so no sentence repeats it. */
export const WORDS = Object.freeze({
  it: {
    promise: 'Regole applicate, non suggerite.',
    what: 'Framework open source e app desktop. Prima versione.',
    problem: 'Mai push forzati.',
    problemWhy: 'L’hai scritto nelle istruzioni del tuo agente. Resta un consiglio: può ignorarlo.',
    limits: 'Che cosa non fa ancora',
    limitsList: ['L’app non assegna lavoro agli agenti e non gestisce il rilascio.', 'Le approvazioni sono una demo.', 'I controlli non vedono tutto: i limiti sono nella documentazione.'],
    ask: 'Provala. Dimmi dove si rompe.',
    preview: 'Anteprima per Linux. Mac più avanti.',
    fine: 'Open source (Apache-2.0), gratis. Fatta da una persona, con l’aiuto dell’IA. Progetto indipendente, non affiliato ad Anthropic.',
    lowerThirdSub: 'App desktop, prima anteprima',
    /** The same two pictures for a film that comes out before the app can be downloaded. */
    soon: {
      ask: 'Prova il framework. Dimmi dove si rompe.', preview: 'L’app desktop è in arrivo.',
      fine: 'Open source (Apache-2.0), gratis. Fatto da una persona, con l’aiuto dell’IA. Progetto indipendente, non affiliato ad Anthropic.',
      lowerThirdSub: 'App desktop, in arrivo',
    },
  },
  en: {
    promise: 'Rules applied, not suggested.',
    what: 'An open source framework and a desktop app. First version.',
    problem: 'Never force-push.',
    problemWhy: 'You wrote it in your agent’s instructions. It is still advice: the agent can ignore it.',
    limits: 'What it does not do yet',
    limitsList: ['The app does not give agents work or manage releases.', 'The approvals are a demo.', 'The checks do not see everything: the limits are documented.'],
    ask: 'Try it. Tell me where it breaks.',
    preview: 'Preview for Linux. Mac later.',
    fine: 'Open source (Apache-2.0), free. Made by one person, with AI help. Independent project, not affiliated with Anthropic.',
    lowerThirdSub: 'Desktop app, first preview',
    departments: 'The departments of an IT consulting company, working together on your project.',
    departmentsSub: 'A framework for Claude Code. Rules applied, not suggested.',
  },
});
