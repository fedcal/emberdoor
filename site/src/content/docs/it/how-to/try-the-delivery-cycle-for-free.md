---
title: Provare il ciclo di consegna con i piani gratuiti
description: Passo per passo, senza scrivere codice, con i piani gratuiti delle tre piattaforme, guarda che cosa fanno davvero GitHub, Jira e Slack in una consegna, e che cosa ne sa leggere Emberdoor.
sidebar:
  order: 6.1
last_reviewed: "2026-12-31"
---

:::caution[Sperimentale]
Il ciclo di consegna è sperimentale: mai provato su piattaforme reali. Con questa prova una persona comincia a scoprire che cosa regge. Non distribuisce nulla.
:::

Crei un repository di prova, una board di prova e una chat di prova, e guardi che cosa fa ogni piattaforma. Non serve saper programmare. Ogni passo dice che cosa dimostra. Quasi tutto dimostra qualcosa sulle piattaforme, e non ancora su Emberdoor.

**Costo su GitHub, Jira e Slack: nulla,** se scegli ogni volta il piano gratuito e non dai una carta di pagamento. Se una pagina chiede una carta, o offre la prova di un piano a pagamento, fermati e torna indietro.

:::caution[Jira può addebitarti dei costi: leggi prima di creare il sito]
Per questa prova usa un sito Jira **nuovo** e **non dargli un metodo di pagamento**. Non usare un sito della tua azienda, né uno che ha già una carta. Atlassian dice che il pagamento a consumo (pay as you go) è [acceso di norma per la maggior parte dei clienti](https://www.atlassian.com/licensing/usage-based-pricing) (letto il 31 dicembre 2026): dove è acceso, le automazioni continuano dopo i passi gratuiti del mese e ogni passo in più viene addebitato. La pagina non dice come sia nel piano Free. Quindi, prima di creare la regola del [passo 7](#7-vedere-la-board-che-si-muove-da-sola), apri Billing in Atlassian Administration, guarda il contatore delle automazioni e spegni il pay as you go se è acceso.
:::

**Claude Code è un caso a parte.** Serve per il passo 4, perché Emberdoor si installa da lì, e richiede un proprio account. Leggi prima [quali account accetta](https://code.claude.com/docs/en/setup#authenticate): questa guida non dice quanto costano. Gli altri passi funzionano senza.

## Prima di iniziare

Servono un computer e un indirizzo e-mail. Per il passo 4 servono anche Claude Code e Node.js, nelle versioni indicate nella [pagina di installazione](/it/start/installation/). Tre parole tornano spesso:

- un **repository** è una cartella che GitHub conserva per te;
- un **ambiente** è un posto dove gira un'applicazione. Qui è solo un nome;
- un **token** è una password per un programma. Chi ce l'ha può fare ciò che il token permette.

**Tre regole per il token.** Tienilo in un gestore di password. Non metterlo mai in un file del repository. Non incollarlo mai in una chat, nemmeno in quella con Claude. Se finisce in uno di questi posti, eliminalo subito ([passo 8](#8-annullare-tutto)) e creane uno nuovo.

Usa ovunque nomi e testi inventati. Il repository è pubblico: lo può leggere chiunque.

## 1. Creare un repository di prova pubblico

1. Entra in GitHub, oppure [crea un account](https://github.com/signup) con il piano Free.
2. Scegli **New repository**, chiamalo `delivery-trial`, scegli **Public** e spunta la casella che aggiunge un README.

Deve essere pubblico. Con GitHub Free, Pro e Team l'approvazione di una persona è offerta [solo per i repository pubblici](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments). Un repository pubblico usa anche [gratis](https://docs.github.com/en/billing/concepts/product-billing/github-actions) le macchine standard di GitHub.

## 2. Dire chi approva la produzione

Nel repository, seguendo la [pagina di GitHub](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments):

1. Apri **Settings**, poi **Environments**, poi **New environment**. Chiamalo `production` e scegli **Configure environment**.
2. Spunta **Required reviewers**, aggiungi te stesso e scegli **Save protection rules**. Lascia spento **Prevent self-review**, perché in questa prova sei da solo. In un vero gruppo, accendilo.
3. In **Deployment branches and tags** scegli **Selected branches and tags**, poi **Add deployment branch or tag rule**. In **Ref type** scegli **Tag**, scrivi `v*` e scegli **Add rule**.

L'ultima regola conta. Una distribuzione che comincia da un rilascio pubblicato viene da un tag, quindi una regola con soli branch la fermerebbe.

## 3. Creare il token più piccolo

A Emberdoor serve un solo token, per GitHub, che può soltanto leggere. Non ne serve nessuno per Jira e nessuno per Slack: questa versione non li legge.

1. Su GitHub apri la tua immagine, **Settings**, **Developer settings**, **Personal access tokens**, **Fine-grained tokens**, **Generate new token** ([pagina di GitHub](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)).
2. Nome: `delivery-trial`. Scadenza: 7 giorni.
3. **Repository access**: **Only select repositories**, e scegli `delivery-trial`.
4. **Permissions**: **Actions**, **Read-only**. **Metadata**, **Read-only**, si aggiunge da solo. Non aggiungere altro.
5. Scegli **Generate token** e salvalo nel gestore di password. GitHub lo mostra una volta sola.

## 4. Confrontare Emberdoor con la pagina di GitHub

1. Installa Emberdoor. Avvia Claude Code e scrivi queste righe una alla volta, come nella [pagina di installazione](/it/start/installation/):

```text
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-core@emberdoor
/plugin install emberdoor-delivery@emberdoor
/plugin enable emberdoor-delivery@emberdoor
/reload-plugins
```

2. In una cartella vuota del computer crea una cartella chiamata `.emberdoor`, e dentro un file chiamato `delivery.json` con questo testo. Metti il tuo nome di GitHub al posto di `YOUR-NAME`:

```json title=".emberdoor/delivery.json"
{
  "schema": "tenant.v1",
  "tenant": "trial",
  "components": [{ "id": "app", "path": ".", "stack": "node" }],
  "forge": {
    "provider": "github",
    "repository": "YOUR-NAME/delivery-trial",
    "credentials": { "token": "FORGE_READ_TOKEN" }
  },
  "environments": [
    {
      "schema": "environment.v1",
      "id": "production",
      "role": "production",
      "order": 1,
      "forgeEnvironment": "production",
      "approval": "platform"
    }
  ],
  "notUsed": [
    { "role": "development", "reason": "this is only a trial" },
    { "role": "acceptance", "reason": "this is only a trial" }
  ]
}
```

`FORGE_READ_TOKEN` resta così com'è: è il nome di una variabile, non il token.

3. Apri un terminale in quella cartella (su Windows, Git Bash), non in Claude Code. Scrivi la prima riga, premi Invio, incolla il token e premi di nuovo Invio. Mentre incolli non appare nulla: è giusto così. Poi scrivi le altre due righe.

```bash
read -rs FORGE_READ_TOKEN
export FORGE_READ_TOKEN
node ~/.claude/plugins/marketplaces/emberdoor/plugins/emberdoor-core/bin/emberdoor.mjs delivery check --online
```

4. Cerca la riga `approval:production`. Dovrebbe dire `enforced`, indicare il numero del tuo account e dire `tags that may deploy to "production": v*`. Confrontala con la pagina del passo 2.

Il comando termina con codice di uscita 1, perché il file non contiene i comandi e le altre parti di un vero progetto. Qui è previsto. La variabile sparisce quando chiudi il terminale.

**Che cosa dimostra:** che Emberdoor legge l'approvazione come la mostra la pagina di GitHub. È l'unica cosa di questa guida che chiude una verifica aperta di Emberdoor (roadmap, M152). Annota il giorno, il testo del comando e che cosa diceva la pagina. Se sono diversi, vale ancora di più: [scrivici](https://github.com/fedcal/emberdoor/issues), senza il token.

## 5. Vedere un job che aspetta una persona

1. Su GitHub scegli **Add file**, **Create new file**. Come nome scrivi `.github/workflows/trial.yml`, e come testo:

```yaml title=".github/workflows/trial.yml"
name: trial
on:
  release:
    types: [published]
permissions: {}
jobs:
  production:
    runs-on: ubuntu-latest
    environment: production
    steps:
      - run: echo "Nothing is deployed here"
```

2. Scegli **Commit changes**.
3. Apri **Releases**, **Create a new release**. Crea un tag `v0.0.1` e scegli **Publish release**.
4. Apri **Actions**. L'esecuzione dovrebbe dire che aspetta una revisione. Scegli **Review deployments**, spunta `production` e approva.
5. Rifallo con un tag chiamato `test-1`. L'esecuzione dovrebbe essere rifiutata, perché la regola nomina solo `v*`.

**Che cosa dimostra:** che GitHub ferma il job finché una persona non dice sì, e che la regola sui tag fa ciò che dice la documentazione. Non dimostra nulla sulla pipeline di Emberdoor, che qui non si usa.

:::caution[Le app dei passi 6 e 7 possono scrivere nel repository]
**Le due app possono fare molto più che leggere.** Non puoi ridurre i loro permessi: puoi solo scegliere i repository. Letto il 2026-12-31:

- l'[app di GitHub per Slack](https://docs.github.com/en/integrations/reference/slack-permissions) può scrivere il codice, i workflow, le Actions, le distribuzioni, le issue e le pull request.
- l'[app di Atlassian](https://support.atlassian.com/jira-cloud-administration/docs/permissions-required-for-github-for-jira/) può scrivere il codice, le distribuzioni, le issue e le pull request. Può leggere le Actions, le impostazioni del repository e i suoi avvisi di sicurezza.

Quindi scegli **Only select repositories** e `delivery-trial`, mai tutti, e non tenere nulla di valore in quel repository. Se non vuoi dare questi permessi, salta i passi 6 e 7: il resto di questa prova funziona senza, e così i comandi di Emberdoor.
:::

## 6. Vedere l'avviso in Slack

1. [Crea uno spazio di lavoro](https://slack.com/get-started) con il piano Free, con un canale `delivery-trial`.
2. Aggiungi l'[app di GitHub per Slack](https://docs.github.com/en/integrations/how-tos/slack/integrate-github-with-slack). Quando GitHub chiede quali repository può vedere, scegli solo `delivery-trial`.
3. Nel canale scrivi `/invite @github`, e poi:

```text
/github subscribe YOUR-NAME/delivery-trial workflows
```

4. Pubblica un altro rilascio, `v0.0.2`. L'avviso dovrebbe apparire nel canale, con il modo di approvare [da lì](https://docs.github.com/en/integrations/how-tos/slack/customize-notifications).

**Che cosa dimostra:** che l'avviso e l'approvazione funzionano con la sola app del fornitore. Non chiude una verifica di Emberdoor: questa versione non riporta quell'approvazione nel suo registro.

## 7. Vedere la board che si muove da sola

1. Crea un sito [Jira](https://www.atlassian.com/software/jira/free) con il piano Free e uno spazio con la chiave `TRIAL`. Crea un ticket: la sua chiave è `TRIAL-1`.
2. Installa l'app **GitHub for Atlassian** e collegala solo a `delivery-trial`, seguendo la [pagina di Atlassian](https://support.atlassian.com/jira-cloud-administration/docs/integrate-with-github/).
3. Nelle impostazioni dello spazio apri le automazioni e creane una: quando una [**pull request viene unita**](https://support.atlassian.com/cloud-automation/docs/jira-automation-triggers/), sposta il ticket in **Done**.
4. Su GitHub modifica il README. Quando salvi, scegli di creare un nuovo branch, chiamalo `TRIAL-1-readme`, apri la pull request e uniscila.
5. Guarda la board: il ticket dovrebbe essere in **Done**, e nessuno lo ha spostato.

**Che cosa dimostra:** che la regola di Jira sposta il ticket. Non chiude una verifica di Emberdoor: questa versione non legge Jira, quindi non può dire se la regola è attiva.

## Che cosa non fanno i piani gratuiti

Letto sulle pagine dei fornitori il 2026-12-31.

| Piattaforma | Limite | Che cosa significa qui |
|---|---|---|
| GitHub Free | [Nessun revisore obbligatorio in un repository privato](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments), e lì [nessun ambiente](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) | la prova funziona solo in un repository pubblico. In uno privato non viene chiesto a nessuno prima della produzione |
| Jira Free | [10 persone, un sito, 150 passi di automazione al mese](https://www.atlassian.com/software/jira/pricing). Poi le regole [si fermano fino al mese dopo](https://support.atlassian.com/cloud-automation/docs/how-is-my-usage-calculated/) solo se il pagamento a consumo (pay as you go) è spento: vedi l'avviso in cima a questa pagina | basta per questa prova. In un mese pieno, con il pagamento a consumo spento, la board smette di seguire il lavoro |
| Jira Free | [Ogni persona è amministratore](https://www.atlassian.com/software/jira/pricing) | non si può impedire a nessuno di cambiare le regole o di spostare un ticket a mano |
| Slack Free | [Messaggi degli ultimi 90 giorni, 10 app, nessun workflow](https://slack.com/help/articles/27204752526611-Feature-limitations-on-the-free-version-of-Slack). Ciò che ha più di un anno viene eliminato | un avviso in Slack non prova chi ha approvato: la prova resta su GitHub |

Per andare oltre prima di annullare tutto, [metti online una pagina di prova](/it/how-to/put-a-trial-page-online-for-free/) e poi toglila.

## 8. Annullare tutto

Fallo in quest'ordine, così nulla conserva un accesso che hai dimenticato.

1. **Token.** GitHub, **Settings**, **Developer settings**, **Fine-grained tokens**: **Delete** accanto a `delivery-trial`. Toglilo dal gestore di password.
2. **Le due app, in due posti.** Su GitHub apri la tua immagine, **Settings**, **Applications**. In **Installed GitHub Apps** [disinstalla](https://docs.github.com/en/apps/using-github-apps/reviewing-and-modifying-installed-github-apps) le app per Slack e per Atlassian. In **Authorized GitHub Apps** [scegli **Revoke**](https://docs.github.com/en/apps/using-github-apps/reviewing-and-revoking-authorization-of-github-apps) accanto a ognuna: è il tuo sì che permette a un'app di agire a tuo nome, e disinstallarla non lo toglie. Guarda anche in **Authorized OAuth Apps**. Se usi una di queste app per altro lavoro, lasciala, e togli solo `delivery-trial` dai suoi repository.
3. **Slack.** Se lo spazio di lavoro è nato per questa prova, il proprietario può [eliminarlo](https://slack.com/help/articles/204067366-Delete-a-Slack-workspace). Non si può tornare indietro. In uno spazio che avevi già, scrivi `/github unsubscribe YOUR-NAME/delivery-trial workflows`.
4. **Jira.** [Disattiva l'abbonamento](https://support.atlassian.com/subscriptions-and-billing/docs/cancel-a-subscription/). La pagina di Atlassian dice quando vengono eliminati i dati.
5. **Repository.** Per ultimo: **Settings**, **Danger Zone**, **Delete this repository** ([pagina di GitHub](https://docs.github.com/en/repositories/creating-and-managing-repositories/deleting-a-repository)). Alcuni repository eliminati si possono ripristinare per 90 giorni, quindi non considerarlo cancellato subito.
6. Elimina la cartella sul computer. Per togliere il plugin, apri `/plugin` in Claude Code.

## Che cosa non dimostra questa prova

Una prova gratuita di una sola persona non sostituisce la prova di una consegna intera. Nulla qui mostra che il registro di Emberdoor, la sua regola per le promozioni o la sua pipeline funzionano su una piattaforma reale. Quelle verifiche restano aperte nella roadmap (da M155 a M159 e M164), e il ciclo resta sperimentale finché non sono superate.
I nomi dei pulsanti cambiano: questi vengono dalle pagine dei fornitori, lette il 2026-12-31, e nessuno ha ancora seguito questa guida dal primo passo all'ultimo.
