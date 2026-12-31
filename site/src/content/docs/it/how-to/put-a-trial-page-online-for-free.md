---
title: Mettere online gratis una pagina di prova, e tornare indietro
description: Prima di aprire un account, vedi che cosa serve per ogni piano gratuito, dove va ogni password e dove può nascere un costo. Poi pubblichi e torni indietro.
sidebar:
  order: 6.2
last_reviewed: "2026-12-31"
---

:::caution[Prima di creare un sito Jira]
Crea un sito Jira **nuovo** per questa prova, e **non dargli alcun metodo di pagamento**. Atlassian dice che il «pay as you go», cioè il pagamento a consumo, è [attivo in partenza per la maggior parte delle organizzazioni](https://www.atlassian.com/licensing/usage-based-pricing), e che [dipende da un metodo di pagamento](https://support.atlassian.com/subscriptions-and-billing/docs/manage-pay-as-you-go-usage-for-a-meter/). Se ne hai registrato uno, l'uso oltre la parte gratuita può essere addebitato. Letto il 2026-12-31.
:::

:::caution[Sperimentale]
Il ciclo di consegna è sperimentale: mai provato su piattaforme reali. Nessuno ha ancora seguito questa guida dal primo all'ultimo passo.
:::

Questa pagina va insieme alla [guida per i piani gratuiti](/it/how-to/try-the-delivery-cycle-for-free/). Quella mostra un'approvazione, un avviso e una board, e non distribuisce nulla. Questa aggiunge un host gratuito: metti online una pagina dopo il tuo sì, pubblichi una seconda versione e torni alla prima.

**Prima vengono i passi da 1 a 7 dell'altra guida:** questa pagina continua da ciò che creano.

1. Leggi le prossime tre parti prima di aprire qualsiasi account.
2. Fai i passi da 1 a 7 dell'[altra guida](/it/how-to/try-the-delivery-cycle-for-free/).
3. Torna qui, a [Mettere online la pagina](#mettere-online-la-pagina).

## Che cosa creare, e con quali permessi

| Dove | Che cosa crei | Il minimo che serve |
|---|---|---|
| GitHub | un account con il piano Free, e un repository **pubblico** `delivery-trial` | un token per Emberdoor che scade in 7 giorni, per quel solo repository: **Actions**, sola lettura, e **Metadata**, sola lettura |
| Host: GitHub Pages | nulla di nuovo. Fa parte dello stesso repository | il permesso di pubblicare pagine, dato in un file a un solo job |
| Jira | un sito nuovo con il piano Free, e uno spazio `TRIAL` | l'app di Atlassian su GitHub, solo per `delivery-trial`. **Lì può scrivere**, vedi sotto. Nessun token per Emberdoor |
| Slack | uno spazio di lavoro con il piano Free, e un canale `delivery-trial` | l'app di GitHub per Slack, solo per `delivery-trial`. **Lì può scrivere**, vedi sotto. Nessun token per Emberdoor |

**Le due app possono fare molto più che leggere.** Non puoi ridurre i loro permessi: puoi solo scegliere i repository. Letto il 2026-12-31:

- l'[app di GitHub per Slack](https://docs.github.com/en/integrations/reference/slack-permissions) può scrivere il codice, i workflow, le Actions, le distribuzioni, le issue e le pull request.
- l'[app di Atlassian](https://support.atlassian.com/jira-cloud-administration/docs/permissions-required-for-github-for-jira/) può scrivere il codice, le distribuzioni, le issue e le pull request. Può leggere le Actions, le impostazioni del repository e i suoi avvisi di sicurezza.

Quindi scegli **Only select repositories** e `delivery-trial`, mai tutti, e non tenere nulla di valore in quel repository. Se non vuoi dare questi permessi, salta i passi 6 e 7 dell'altra guida: questa pagina funziona anche senza Slack e Jira.

GitHub aggiunge da sé una cosa: un token può sempre leggere [tutti i repository pubblici](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens), non solo quello che hai scelto. Il tuo non può comunque modificare nulla.

## Dove va ogni credenziale

| Credenziale | Dove si conserva | Dove non deve mai stare |
|---|---|---|
| Le tue password di GitHub, Jira e Slack | il tuo gestore di password | in nessun altro posto |
| Il token di GitHub per Emberdoor | il tuo gestore di password, e una variabile di una sola finestra del terminale mentre lo usi | un file, una chat (nemmeno quella con Claude), una schermata |
| Il permesso di pubblicare la pagina | da nessuna parte. GitHub [crea un token per ogni job](https://docs.github.com/en/actions/concepts/security/github_token), che smette di funzionare quando il job finisce | non c'è nulla da copiare |
| Ciò che permetti alle due app su GitHub | presso GitHub e Atlassian, finché non lo togli ([Annullare tutto](#annullare-tutto)) | non c'è nulla da copiare |
| Jira e Slack per Emberdoor | non esistono. Questa versione non legge nessuno dei due | |

## Che cosa è gratis, e dove può nascere un costo

Letto sulle pagine dei fornitori il 2026-12-31. Se una pagina chiede una carta, fermati e torna indietro: questa prova non ne ha mai bisogno.

| Piattaforma | Gratis | Dove può cominciare a costare |
|---|---|---|
| GitHub Actions | le macchine standard, [nei repository pubblici](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | in un repository privato l'uso si scala da una quantità mensile. Oltre quella, si paga se c'è un metodo di pagamento e si blocca se non c'è. Le macchine più grandi si pagano anche nei repository pubblici |
| GitHub Pages | [nei repository pubblici](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), fino a 1 GB per sito e circa 100 GB di traffico al mese. Non per un'attività di vendita online | in un repository privato serve un piano a pagamento. Se rendi privato il repository con GitHub Free, [la pagina va offline](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility) |
| Jira Free | [10 persone e 150 passi di automazione al mese](https://www.atlassian.com/software/jira/pricing) | oltre quei passi, se il «pay as you go» è attivo. Se è spento, [le automazioni si fermano](https://support.atlassian.com/cloud-automation/docs/how-is-my-usage-calculated/) fino al mese dopo. Le pagine di Atlassian non dicono come è impostato in un nuovo sito gratuito: controlla, come spiegato qui sotto |
| Slack Free | [90 giorni di messaggi e 10 app](https://slack.com/help/articles/27204752526611-Feature-limitations-on-the-free-version-of-Slack) | solo se scegli di passare a un piano a pagamento. La prova di un piano a pagamento [può partire senza che tu la chieda](https://slack.com/help/articles/202878523-Try-a-paid-Slack-plan-for-free): non chiede una carta e finisce da sola |

**Per controllare il «pay as you go» in Jira**, apri Atlassian Administration, poi **Billing and subscriptions**. Nell'elenco **Subscriptions** scegli il contatore dei passi di automazione. Se è attivo, apri il menu accanto a **Update limit** e scegli [**Disable pay as you go**](https://support.atlassian.com/subscriptions-and-billing/docs/manage-pay-as-you-go-usage-for-a-meter/).

Claude Code, che serve per Emberdoor, richiede [un proprio account](https://code.claude.com/docs/en/setup#authenticate). Questa pagina non dice quanto costa.

## Mettere online la pagina

Prima finisci i passi da 1 a 7 dell'[altra guida](/it/how-to/try-the-delivery-cycle-for-free/). Da lì hai il repository, il token e l'ambiente `production` con il suo revisore e la regola per i tag `v*`.

**La pagina è pubblica.** Chiunque su internet può aprirla, e GitHub [registra l'indirizzo di ogni visitatore](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). Scrivi solo testi inventati.

1. Nel repository apri **Settings**, poi **Pages**. In **Source** scegli [**GitHub Actions**](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
2. Se hai creato `.github/workflows/trial.yml`, eliminalo: aspetta allo stesso ambiente, e ti verrebbe chiesto due volte.
3. Scegli **Add file**, **Create new file**. Chiamalo `site/index.html`, con questo testo, e scegli **Commit changes**:

```html title="site/index.html"
<!doctype html>
<html lang="en">
  <title>Delivery trial</title>
  <h1>Version 1</h1>
</html>
```

4. Allo stesso modo crea `.github/workflows/pages.yml`:

```yaml title=".github/workflows/pages.yml"
name: pages
on:
  release:
    types: [published]
  workflow_dispatch:
permissions: {}
jobs:
  build:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: actions/upload-pages-artifact@184611a949513b20f61dfa428290541c8711cfdf # v5.0.1
        with:
          path: site
  production:
    needs: build
    runs-on: ubuntu-latest
    permissions:
      pages: write
      id-token: write
    environment:
      name: production
      url: ${{ steps.deploy.outputs.page_url }}
    steps:
      - id: deploy
        uses: actions/deploy-pages@368f82528645a54fb793d4d04e342629a3f51346 # v5.0.1
```

5. Apri **Releases**, **Create a new release**. Crea un tag `v1.0.0` e scegli **Publish release**.
6. Apri **Actions** e l'esecuzione chiamata `pages`. `build` dovrebbe finire, e `production` dovrebbe aspettare. Scegli [**Review deployments**](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/review-deployments), spunta `production` e scegli **Approve and deploy**. Fallo in giornata: il pacchetto della pagina [si conserva per un giorno](https://github.com/actions/upload-pages-artifact/blob/v5.0.1/action.yml).
7. Apri `https://YOUR-NAME.github.io/delivery-trial/`, con il tuo nome di GitHub. Dovrebbe dire **Version 1**. [Possono servire fino a 10 minuti](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site).

**Non provato:** una pagina distribuita attraverso un ambiente chiamato `production`. GitHub [permette un nome a tua scelta](https://github.com/actions/deploy-pages/blob/v5.0.1/README.md) ma consiglia `github-pages`. Se rifiuta l'ultimo job, il motivo può essere questo. [Scrivici](https://github.com/fedcal/emberdoor/issues) che cosa ha detto.

## Pubblicare una seconda versione, poi tornare indietro

1. Apri `site/index.html`, scegli la matita, scrivi `Version 2` al posto di `Version 1` e fai il commit. La pagina online non dovrebbe cambiare: qui un commit non distribuisce nulla.
2. Pubblica un rilascio con il tag `v1.1.0`, e approvalo come prima. La pagina dovrebbe dire **Version 2**.
3. Ora torna indietro. Apri **Actions**, `pages`, [**Run workflow**](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow). Nel menu che indica il branch scegli il tag `v1.0.0`, e scegli **Run workflow**.
4. Approva. La pagina dovrebbe dire di nuovo **Version 1**.

**Non provato:** scegliere un tag in quel menu. La pagina di GitHub parla solo di branch. Se non vedi i tag, scrivi di nuovo `Version 1` nel file e pubblicalo come `v1.2.0`: la pagina torna come prima, ma è una versione nuova e non un ritorno.

Non usare **Re-run all jobs** sulla vecchia esecuzione. Il primo pacchetto potrebbe esserci ancora, e il passo che distribuisce si ferma quando ne trova due con lo stesso nome.

**Che cosa dimostra:** che su questo host il sì di una persona viene prima di ogni versione, e anche prima del ritorno.

## Vedere che cosa ne legge Emberdoor

Nella cartella con `.emberdoor/delivery.json`, nel terminale in cui hai messo il token (passo 4 dell'[altra guida](/it/how-to/try-the-delivery-cycle-for-free/)):

```bash
node ~/.claude/plugins/marketplaces/emberdoor/plugins/emberdoor-core/bin/emberdoor.mjs delivery read
```

Sotto `Environments`, la riga di `production` dovrebbe dire `last deployment succeeded` e `release v1.0.0`, perché sei tornato indietro. Dice anche `What runs there now is not known`: Emberdoor ripete ciò che GitHub ha registrato, e non apre la tua pagina.

Il comando legge soltanto. Termina con codice di uscita 0, oppure con 2 quando GitHub non ha dato una parte: `What this does not show` dice quale.

## Che cosa è sperimentale, e spento in partenza

| Comando | All'inizio | Che cosa fa oggi |
|---|---|---|
| `delivery check`, `delivery read` | acceso | guardano, e non scrivono nulla |
| ogni altro comando `delivery` | **spento** | risponde `the delivery cycle is off`, con codice di uscita 2 |

Per vedere uno degli altri, scrivi questo in `.emberdoor/config.json`. Se il file c'è già, aggiungi solo la parte `delivery`.

```json title=".emberdoor/config.json"
{
  "delivery": { "experimental": true }
}
```

Poi, nello stesso terminale:

```bash
node ~/.claude/plugins/marketplaces/emberdoor/plugins/emberdoor-core/bin/emberdoor.mjs delivery setup --plan
```

Elenca che cosa una persona dovrebbe creare su GitHub per l'intero ciclo, e termina con `Nothing was written` e codice di uscita 1. `setup --apply` risponde con codice di uscita 2, perché questa versione non crea nulla su GitHub. Quindi la pipeline che hai usato in questa pagina è tua, non di Emberdoor. Per spegnere di nuovo il ciclo, togli la parte `delivery`.

## Annullare tutto

1. **La pagina.** Nel repository apri **Settings**, **Pages**. Accanto a **Your site is live at** apri il menu e scegli [**Unpublish site**](https://docs.github.com/en/pages/getting-started-with-github-pages/unpublishing-a-github-pages-site). Riapri l'indirizzo: la pagina non dovrebbe esserci più.
2. **Il workflow.** Elimina `.github/workflows/pages.yml`, così nessun rilascio successivo rimette online la pagina.
3. **L'ambiente**, se tieni il repository. **Settings**, **Environments**: [elimina `production`](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments). Le sue regole se ne vanno con lui.
4. **Le due app, in due posti.** Su GitHub apri la tua immagine, **Settings**, **Applications**. In **Installed GitHub Apps** [disinstalla](https://docs.github.com/en/apps/using-github-apps/reviewing-and-modifying-installed-github-apps) le app per Slack e per Atlassian. In **Authorized GitHub Apps** [scegli **Revoke**](https://docs.github.com/en/apps/using-github-apps/reviewing-and-revoking-authorization-of-github-apps) accanto a ognuna: è il tuo sì che permette a un'app di agire a tuo nome, e disinstallarla non lo toglie. Guarda anche in **Authorized OAuth Apps**.
5. **Tutto il resto**: il token, Slack, Jira e il repository, nell'ordine del [passo 8 dell'altra guida](/it/how-to/try-the-delivery-cycle-for-free/#8-annullare-tutto). Eliminare il repository [elimina anche la pagina](https://docs.github.com/en/pages/getting-started-with-github-pages/deleting-a-github-pages-site).

## Che cosa non dimostra

- Il ritorno costruisce di nuovo la vecchia versione dal suo tag. La regola di Emberdoor chiede di più: proprio il pacchetto che è stato approvato, riconosciuto dal suo digest.
- Una pagina senza database non dice nulla sui dati. Tornare indietro non riporta i dati che una nuova versione ha cambiato.
- Le verifiche della roadmap per l'intero ciclo restano aperte.

I comandi di Emberdoor sono stati eseguiti contro un sostituto di GitHub, non con un account vero. I nomi dei pulsanti vengono dalle pagine dei fornitori, lette il 2026-12-31, e possono cambiare.
