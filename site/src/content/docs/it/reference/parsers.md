---
title: Parser condivisi
description: "I parser della libreria standard in emberdoor-core/lib/parse condivisi dai controlli di dominio, la convenzione sui risultati e ciò che rifiutano di indovinare."
sidebar:
  order: 7
last_reviewed: "2026-12-08"
---

`plugins/emberdoor-core/lib/parse/` contiene i parser che i controlli di dominio condividono. Ognuno è
scritto una sola volta, usa solo la libreria standard di Node ed è coperto da fixture per input
CRLF, con BOM, vuoti e malformati. Si importa tutto da `lib/parse/index.mjs`.

Sono strumenti di misura, non validatori. Leggono ciò che serve a un controllo e rifiutano di
indovinare il resto.

## Convenzione sui risultati

Ogni parser restituisce una di due forme e non lancia mai eccezioni verso il chiamante:

```js
{ ok: true,  value, ...extras }
{ ok: false, status: 'could-not-measure', reason, detail?, line? }
```

Un hook che riceve `ok: false` deve riportare `could-not-measure`. Non deve riportare `pass` e non
deve trattare l'input come vuoto. `reason` è un codice stabile e leggibile da una macchina, come
`unterminated-quote` o `binary-plist`. `line` parte da 1 quando la posizione è nota.

L'input può essere una stringa o dei byte (`Buffer`, `Uint8Array`). I byte vengono decodificati in
modo rigoroso: UTF-8, UTF-8 con BOM, UTF-16LE o UTF-16BE con BOM, e UTF-16LE senza BOM quando lo
schema dei byte NUL lo rende evidente. Sequenze non valide, byte NUL nel testo, input oltre 16 MiB
e argomenti che non sono testo danno tutti `could-not-measure`. Le mappe prodotte usano oggetti
senza prototipo, quindi una chiave chiamata `__proto__` è un semplice dato.

## I parser

| Funzione | Legge | Rifiuta (`could-not-measure`) |
|---|---|---|
| `parseCsv(input, { header, delimiter })` | CSV come da RFC 4180 §2 | virgolette non chiuse o isolate; con `header: true`, righe con un numero di campi diverso |
| `parseIni(input)` | INI e `.inf`, UTF-8 o UTF-16 | una riga che non è sezione, commento o `chiave=valore` |
| `parseProperties(input)` | `.properties` Java, continuazioni e `\uXXXX` | una sequenza `\u` non valida |
| `parseYaml(input)` | mappe e liste per indentazione, scalari semplici e tra virgolette | ancore, alias, tag, collezioni in linea, scalari a blocco, chiavi di fusione, tabulazioni, chiavi duplicate, più documenti |
| `tokenizeXml(input)`, `parsePlist(input)` | token XML; liste di proprietà XML come valori | costrutti non chiusi, entità sconosciute, `bplist00` binario |
| `tokenizePbxproj(input)`, `parsePbxproj(input)` | token e albero di `project.pbxproj` OpenStep | stringhe o commenti non chiusi, caratteri inattesi, struttura non bilanciata |
| `loadSshdConfig(file)`, `effectiveSshd(entries, context)` | `sshd_config` con `Include` e `Match` | cicli di Include e profondità oltre 16, file illeggibili, `Match` malformato |
| `parseCidr`, `cidrContains`, `cidrOverlaps`, `cidrSize`, `parseCidrList` | blocchi IPv4 e IPv6 | ottetti con zeri iniziali, identificatori di zona, prefissi fuori intervallo |
| `parseHolidays`, `createCalendar` | un file di festività fornito dall'utente | date non valide; anni fuori da un intervallo `# covers:` dichiarato |

### CSV

I campi tra virgolette conservano esattamente gli a capo interni. `\r\n`, `\n` e `\r` terminano
tutti un record, e l'ultimo record può non avere l'a capo finale, come consente RFC 4180 §2.

### INI e `.inf`

La codifica dell'output di `secedit` è `[UNVERIFIED]`, quindi si accettano sia UTF-8 sia UTF-16. Le
chiavi che precedono ogni sezione vanno nella sezione `""`. Una chiave ripetuta mantiene l'ultimo
valore e compare nell'extra `duplicates`.

### Sottoinsieme YAML

Non è un'implementazione di YAML. Serve a far leggere a un controllo semplici file di policy.
Qualsiasi cosa fuori dal sottoinsieme dà `could-not-measure` invece di una lettura errata e
silenziosa.

### XML e plist

`tokenizeXml` è un tokenizzatore e non un validatore: non verifica che i tag siano annidati
correttamente. Un `DOCTYPE` viene saltato, mai scaricato e mai espanso, quindi le entità esterne e
le bombe di espansione delle entità non hanno effetto. Si decodificano solo le cinque entità
predefinite e i riferimenti numerici. `parsePlist` trasforma una lista di proprietà XML in valori:
`<date>` diventa `{ date }` e `<data>` diventa `{ data }`, con il testo base64 non decodificato. Un
file `bplist00` binario dà `could-not-measure`.

### pbxproj

`tokenizePbxproj` produce punteggiatura e stringhe, scartando i commenti. `parsePbxproj` costruisce
l'albero di dizionari e array e limita l'annidamento a 256 livelli. Non è un modello di progetto
Xcode.

### sshd

La semantica segue research-02 C15 (confidenza `high`):

- i glob di `Include` si espandono in ordine lessicale, nel punto in cui compaiono;
- vince il primo valore ottenuto per una parola chiave, quindi un frammento incluso all'inizio del
  file principale prevale su una riga successiva dello stesso file;
- un blocco `Match` delimita le righe che lo seguono fino al `Match` successivo o alla fine del suo
  file.

Due dettagli sono `[UNVERIFIED]` e vanno confermati con `sshd -T -C` sull'host: l'elenco delle
parole chiave che accumulano i valori (`ACCUMULATING`) e la regola per cui un blocco `Match`
applicabile sovrascrive un valore globale. Una condizione `Match` che il `context` fornito non
permette di decidere finisce in `unresolved`, mai indovinata.

Il caso `50-cloud-init.conf` è una fixture. `Include /etc/ssh/sshd_config.d/*.conf` sta in cima, il
frammento dice `PasswordAuthentication yes` e il file principale dice più avanti
`PasswordAuthentication no`. Il valore effettivo è `yes`.

### CIDR

L'aritmetica usa `BigInt`. L'output segue RFC 5952 §4: minuscolo, senza zeri iniziali, la sequenza
più lunga di due o più gruppi nulli diventa `::` e, a parità, vince la prima da sinistra. Gli
ottetti IPv4 con zeri iniziali vengono rifiutati perché le letture decimale e ottale differiscono.

### Calendario lavorativo

La libreria standard non ha dati sulle festività, quindi il file delle festività lo fornisce il
progetto: un `AAAA-MM-GG [etichetta]` per riga, `#` per i commenti. Una riga `# covers: 2026-2027`
dichiara per quali anni il file è completo. Una richiesta fuori da quell'intervallo dà
`could-not-measure`, perché trattare in silenzio un anno non coperto come fatto solo di giorni
lavorativi sarebbe sbagliato. Le date sono gestite in UTC. `businessDaysBetween(from, to)` conta i
giorni in `(from, to]`.

<!-- gen:parsers:start -->

## Esportazioni pubbliche

| Modulo | Esportazioni |
|---|---|
| `result.mjs` | `COULD_NOT_MEASURE`, `ok`, `cnm`, `guard`, `dict` |
| `text.mjs` | `MAX_INPUT_BYTES`, `decodeText`, `normalizeNewlines`, `readLines`, `lineAt` |
| `csv.mjs` | `parseCsv` |
| `ini.mjs` | `parseIni` |
| `properties.mjs` | `parseProperties` |
| `yaml.mjs` | `parseYaml` |
| `xml.mjs` | `tokenizeXml`, `parsePlist`, `decodeEntities` |
| `pbxproj.mjs` | `tokenizePbxproj`, `parsePbxproj` |
| `sshd.mjs` | `parseSshdText`, `loadSshdConfig`, `effectiveSshd`, `matchApplies`, `firstArg`, `ACCUMULATING`, `MAX_INCLUDE_DEPTH` |
| `cidr.mjs` | `parseIp`, `parseCidr`, `formatIp`, `formatCidr`, `cidrContains`, `cidrOverlaps`, `cidrSize`, `parseCidrList` |
| `calendar.mjs` | `parseHolidays`, `createCalendar`, `toDay`, `fromDay` |

## Codici di motivo

I codici di motivo letterali passati a `cnm()`, per modulo. Qualche altro è costruito a runtime (per esempio `unterminated-<tipo>` in `csv.mjs`) o arriva da `decodeText`; le coppie modulo-codice elencate sono 45 (38 codici distinti). `MAX_INPUT_BYTES` vale `16 * 1024 * 1024` (16 MiB), esportato da `text.mjs`.

| Modulo | Codici di motivo |
|---|---|
| `calendar.mjs` | `bad-count`, `bad-covers`, `bad-date`, `bad-range`, `uncovered-year` |
| `cidr.mjs` | `bad-address`, `bad-prefix`, `invalid-input` |
| `csv.mjs` | `ragged-row`, `stray-quote`, `text-after-quote`, `unterminated-quote` |
| `ini.mjs` | `bad-line`, `bad-section` |
| `pbxproj.mjs` | `bad-character`, `bad-pbxproj`, `unterminated-comment`, `unterminated-string` |
| `properties.mjs` | `bad-unicode-escape` |
| `result.mjs` | `internal-error` |
| `sshd.mjs` | `bad-include`, `bad-match`, `include-cycle`, `include-too-deep`, `invalid-input`, `missing-argument`, `unreadable-file`, `unterminated-quote` |
| `text.mjs` | `binary-input`, `binary-plist`, `invalid-encoding`, `invalid-input`, `too-large` |
| `xml.mjs` | `bad-attribute`, `bad-plist`, `bad-tag`, `duplicate-attribute`, `encoding-mismatch`, `not-a-plist`, `too-many-attributes`, `too-many-tokens`, `unknown-entity`, `unterminated-attribute`, `unterminated-doctype`, `unterminated-tag` |

<!-- gen:parsers:end -->
