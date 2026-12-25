# Sentences without an approved drawing

**Every sentence here is proposed.** The parts of the tasks say it, and no approved drawing has it. A sentence leaves this list when the maintainer approves it, and the words of the part follow what they decide.

**1103 sentences**, under 1119 keys: a text that two keys share is one row. State of the parts: `4537c30a9`, 25 December 2026.

| Screen | Sentences | Of these, the idea has a yes |
|---|---|---|
| E-01, the tasks | 17 | 7 |
| No drawing: a folder that was renamed or moved (on E-01) | 20 | 20 |
| E-02, importing | 27 | 2 |
| E-03, the states | 31 |  |
| E-04, what arrived | 17 | 1 |
| E-05, creating a task (also from E-01) | 78 |  |
| E-07, dividing a task | 13 |  |
| E-08, the page of a task | 82 | 17 |
| E-09, taking a task | 26 |  |
| E-10, the two sides of a task | 57 |  |
| No drawing of its own: why a write did not happen, and its dialogs (E-05, E-09, E-10, E-13, E-16) | 164 | 3 |
| E-13 and E-14, the analysis: reading and correcting | 110 |  |
| E-16, approving the analysis | 80 |  |
| E-17, the approval lapsed | 6 |  |
| E-18, the documents | 89 |  |
| E-21, the result | 29 |  |
| E-30, what happens by itself | 1 |  |
| No drawing: the copy of the tasks (Settings) | 26 | 26 |
| E-48, the key of Jira (drawing not approved yet) | 3 |  |
| E-31, the workspace | 40 |  |
| E-32, a worker | 20 |  |
| E-33, the handoffs | 44 |  |
| E-37, the engine | 55 | 55 |
| E-39, a folder that is still taken | 14 |  |
| No drawing: the yes to an agent, and to the first run | 5 |  |
| Lines of the history of the app (no screen of the parts; near E-38) | 49 |  |
| **All** | **1103** | **131** |

How to read it:

- `{name}` stands for a value that the app puts in.
- **Answer** is the number of the maintainer's answer of 25 December 2026 about the differences between the drawings and the app. It approved the idea, and the sentence itself was not put to them one by one.
- A key that begins with `confirm.` is said in the dialog of the system, `log.` in the history, `error.` where the press was made.

How it was made, and what it cannot say:

- The Italian texts of the parts behind the two switches were compared, by the words they share, with the approved drawings: E-01 to E-39, the pages for writing an analysis by hand (E-40 to E-45) and for what happens by itself (E-30, E-46, E-47). The drawings of the other pages of the app were compared too. A text that shares about half its words with a drawing, or less, counts as missing. Those between that and nearly equal were read by eye.
- **The drawings are only in Italian**, so no English text has an approved drawing. The English is here only for the sentences whose Italian is missing too.
- A text counts as a sentence when it ends like one or has more than five words, with 24 shorter ones that state something. **444 short labels and buttons** that have no near equal in a drawing are not listed.
- A sentence can be missing here when a drawing uses nearly the same words for something else.
- The screen comes from the part and the key. Nobody opened the app to see where each one appears.

## E-01, the tasks

| Key | English | Italian | Answer |
|---|---|---|---|
| `error.task-damaged` | The file of this task is there, but it cannot be read. Nothing was changed. | Il file di questa attività c’è, ma non si legge. Non è cambiato nulla. |  |
| `tasks.reading.explain` | They are in the data of this app. | Sono nei dati di questa app. |  |
| `tasks.failed` | The tasks were not read | Le attività non sono state lette |  |
| `tasks.failed.kept` | The tasks were not read again. What you see is the list of {time}. | Le attività non sono state rilette. Vedi l’elenco di {time}. |  |
| `tasks.empty.create` | Write the first one. It stays on this computer. | Scrivi la prima. Resta su questo computer. |  |
| `tasks.broken` | Not readable: {keys}. Their files are damaged or missing, so where they are is not known. The others are all here. | Non si leggono: {keys}. I loro file sono danneggiati o mancano, quindi a che punto siano non è noto. Le altre ci sono tutte. | 12 |
| `tasks.broken.newer` | Saved by a newer version of this app: {keys}. Update the app to see them. | Salvate da una versione più nuova di questa app: {keys}. Per vederle aggiorna l’app. | 12 |
| `tasks.not-whole` | The list of the tasks was damaged. Those that could be found are here, and some may be missing. | L’elenco delle attività era danneggiato. Quelle che si sono trovate sono qui, e qualcuna può mancare. | 12 |
| `tasks.yours.none` | Nothing that the app knows of waits for you. | Per quanto ne sa l’app, nulla aspetta te. |  |
| `tasks.yours.not-known` | Tasks for which nobody knows whose turn it is: {count}. | Attività di cui non si sa a chi tocca: {count}. |  |
| `tasks.yours.more` | Others that wait for you, in the list below: {count}. | Altre che aspettano te, nell’elenco qui sotto: {count}. |  |
| `tasks.others-have.more` | More of your work, in the list below: {count}. | Altro lavoro tuo, nell’elenco qui sotto: {count}. |  |
| `tasks.count.filtered` | Tasks: {count}. The filter hides {hidden}. | Attività: {count}. Il filtro ne nasconde {hidden}. | 12 |
| `tasks.shown` | Shown: {count} of {all}. | In vista: {count} di {all}. | 12 |
| `tasks.strangers` | Tasks in a state that the app does not know: {count}. It does not put them in the step that looks most like it. | Attività in uno stato che l’app non conosce: {count}. Non le mette nel passo più simile. | 12 |
| `tasks.strangers.choose` | Choose what the states mean | Scegli a che cosa corrispondono gli stati | 12 |
| `tasks.read-between` | {platform}: read between {from} and {to}. | {platform}: letto tra {from} e {to}. |  |

## No drawing: a folder that was renamed or moved (on E-01)

| Key | English | Italian | Answer |
|---|---|---|---|
| `error.tasks-former-changed` | The folder of before is there again, or something else changed meanwhile. Nothing was moved. | La cartella di prima c’è di nuovo, o nel frattempo è cambiato altro. Non è stato spostato nulla. | 1 |
| `error.tasks-not-brought` | The tasks could not all be written here. None was deleted where they were: try again. | Non tutte le attività si sono potute scrivere qui. Dove erano non ne è stata cancellata nessuna: riprova. | 1 |
| `tasks.former`<br>`confirm.tasks.bring.title` | Is it the same project as before? | È lo stesso progetto di prima? | 1 |
| `tasks.former.explain` | The app keeps tasks for a folder that is no longer there: {folder} | L’app conserva attività per una cartella che non c’è più: {folder} | 1 |
| `tasks.former.disk` | For the disk it is this same folder, with another name or in another place. | Per il disco è proprio questa cartella, con un altro nome o in un altro posto. | 1 |
| `tasks.former.repository` | Some of them are from the repository of this project. | Alcune vengono dal repository di questo progetto. | 1 |
| `tasks.former.name` | It had the same name as this one. That does not make it certain. | Aveva lo stesso nome di questa. Non basta per esserne certi. | 1 |
| `tasks.former.own`<br>`confirm.tasks.bring.own` | This folder already has tasks of its own: {count}. | Questa cartella ha già attività sue: {count}. | 1 |
| `tasks.former.both`<br>`confirm.tasks.bring.both` | In both folders: {count}. The one here stays, unless only the other has changes that were not sent. | In tutte e due le cartelle: {count}. Resta quella di qui, a meno che solo l’altra abbia modifiche non inviate. | 1 |
| `tasks.former.disconnected` | If that folder is on a disk or a network that is not connected, connect it first. | Se quella cartella è su un disco o una rete non collegati, prima collegali. | 1 |
| `tasks.former.later` | Nothing was moved. The question stays here. | Non è stato spostato nulla. La domanda resta qui. | 1 |
| `tasks.former.brought` | Tasks brought here: {count}. | Attività riportate qui: {count}. | 1 |
| `tasks.former.brought.stays` | Tasks brought here: {count}. {left} could not come, and are still in the copy of the folder of before: {keys} | Attività riportate qui: {count}. {left} non sono potute venire e sono ancora nella copia della cartella di prima: {keys} | 1 |
| `tasks.former.refused` | The app will not ask again. Those tasks are still on this computer. | L’app non lo chiederà più. Quelle attività sono ancora su questo computer. | 1 |
| `confirm.tasks.bring.count` | Tasks of the folder of before: {count} | Attività della cartella di prima: {count} | 1 |
| `confirm.tasks.bring.local` | Of these, only on this computer: {count} | Di queste, solo su questo computer: {count} | 1 |
| `confirm.tasks.bring.disk` | If the folder of before is only on a disk that is not connected, cancel and connect it. | Se la cartella di prima è solo su un disco non collegato, annulla e collegalo. | 1 |
| `confirm.tasks.refuse.title` | Is it another project? | È un altro progetto? | 1 |
| `confirm.tasks.refuse.stay` | The app will not ask again. The tasks of this folder stay on this computer: {folder} | L’app non lo chiederà più. Le attività di questa cartella restano su questo computer: {folder} | 1 |
| `confirm.tasks.refuse.back` | To see them again, give the folder that name again and open it. | Per rivederle, ridai quel nome alla cartella e aprila. | 1 |

## E-02, importing

| Key | English | Italian | Answer |
|---|---|---|---|
| `taskImport.working` | Reading the platform. Nothing is written there. | Leggo dalla piattaforma. Là non viene scritto nulla. |  |
| `taskImport.what.project` | The items of the board. Only the issues of {name} are imported. | Le voci della bacheca. Si importano solo le attività di {name}. | 16 |
| `taskImport.holds.project` | Tasks and their state on the board. Drafts and pull requests are counted and stay on the board. | Attività e il loro stato sulla bacheca. Bozze e richieste di modifica si contano e restano sulla bacheca. | 16 |
| `taskImport.originals` | 3. Where the original of each field is | 3. Dove sta l’originale di ogni campo |  |
| `taskImport.field.files.app` | They stay as links in the text. The files are not brought here. | Restano come collegamenti nel testo. I file non vengono portati qui. |  |
| `taskImport.who.say.github` | The gh program reads GitHub with your account, and the app puts the tasks in order. No AI is used. | Il programma gh legge GitHub con il tuo account, e l’app mette in ordine le attività. L’AI non viene usata. |  |
| `taskImport.who.say.jira` | A program of {product} reads Jira with your key, and the app puts the tasks in order. No AI is used. | Un programma di {product} legge Jira con la tua chiave, e l’app mette in ordine le attività. L’AI non viene usata. |  |
| `taskImport.none.explain` | The configuration of the project names neither a GitHub repository nor a site of Jira. Connect one, then come back. | La configurazione del progetto non nomina né un repository di GitHub né un sito di Jira. Collegane uno, poi torna qui. |  |
| `taskImport.no-store` | The app cannot keep tasks yet | L’app non può ancora conservare attività |  |
| `taskImport.no-store.explain` | There is nowhere to keep what would be imported, so nothing is asked. | Non c’è dove tenere ciò che verrebbe importato, quindi non viene chiesto nulla. |  |
| `taskImport.reason.no-network` | {platform} gave no answer. | {platform} non ha dato risposta. |  |
| `taskImport.reason.no-right` | Your account has no right to read this. | Il tuo account non ha il diritto di leggere questo. |  |
| `taskImport.reason.not-found-or-no-right` | Not found, or your account cannot see it. {platform} does not say which. | Non trovato, oppure il tuo account non può vederlo. {platform} non dice quale dei due. |  |
| `taskImport.reason.too-many-requests` | {platform} takes no more questions from you for now. | Per ora {platform} non accetta altre domande da te. |  |
| `taskImport.reason.unexpected-answer` | The format of the answer is not known. | La forma della risposta non è nota. |  |
| `taskImport.reason.too-large` | There is more than one reading takes. | C’è più di quanto una lettura prenda. |  |
| `taskImport.reason.no-store` | The app cannot keep tasks yet. | L’app non può ancora conservare attività. |  |
| `taskImport.reason.not-kept` | The app could not write the tasks on this computer. | L’app non è riuscita a scrivere le attività su questo computer. |  |
| `taskImport.what.jira-project` | The tasks of the project on Jira that your configuration names. | Le attività del progetto di Jira che la tua configurazione nomina. |  |
| `taskImport.holds.jira-project` | Tasks with their state, people, priority, labels and version. Comments are read one task at a time, not here. | Attività con lo stato, le persone, la priorità, le etichette e la versione. I commenti si leggono un’attività alla volta, non qui. |  |
| `taskImport.reason.bad-site` | The configuration of the project does not name a site of Jira Cloud, like https://example.atlassian.net. | La configurazione del progetto non nomina un sito di Jira Cloud, per esempio https://example.atlassian.net. |  |
| `taskImport.reason.no-key-name` | The app does not know under which name you keep your key for this site. | L’app non sa con quale nome tieni la tua chiave per questo sito. |  |
| `taskImport.reason.key-not-found` | There is no key under the name that you gave, or the place where the system keeps it is locked. | Con il nome che hai dato non c’è nessuna chiave, oppure il posto dove il sistema la tiene è bloccato. |  |
| `taskImport.reason.store-not-read` | The place where the system keeps the keys could not be read. | Non si è potuto leggere il posto dove il sistema tiene le chiavi. |  |
| `taskImport.reason.node-missing` | Node.js is not on this computer, or is too old to run the program that reads Jira. | Su questo computer Node.js non c’è, o è troppo vecchio per far partire il programma che legge Jira. |  |
| `taskImport.reason.claude-silent` | Claude Code did not say which plugins are on this computer. | Claude Code non ha detto quali plugin ci sono su questo computer. |  |
| `taskImport.reason.other-site` | The key is of another site. | La chiave è di un altro sito. |  |

## E-03, the states

| Key | English | Italian | Answer |
|---|---|---|---|
| `taskStates.from.file` | These are the states of the file in your folder. | Sono gli stati del file nella tua cartella. |  |
| `taskStates.from.tracker` | These are the states of the main branch. | Sono gli stati del ramo principale. |  |
| `taskStates.from.delivery` | These come from the delivery file. They move into tracker.json when you save. | Vengono dal file di consegna. Passano in tracker.json quando salvi. |  |
| `taskStates.means.unknown` | How many tasks have this state is not known. | Non si sa quante attività hanno questo stato. |  |
| `taskStates.found` | Jira gives the app no list of all its states. These are the ones of the tasks that are here, the ones where those can go now, and the ones in the file of the project. There may be others. | Jira non dà all’app un elenco di tutti i suoi stati. Questi sono quelli delle attività che sono qui, quelli dove possono andare adesso, e quelli del file del progetto. Ce ne possono essere altri. |  |
| `taskStates.partly` | Jira did not say where the tasks can go now, so the states that no task has may be missing. | Jira non ha detto dove possono andare adesso le attività, quindi possono mancare gli stati che nessuna attività ha. |  |
| `taskStates.found.none` | The app knows no state of Jira yet | L’app non conosce ancora nessuno stato di Jira |  |
| `taskStates.found.none.say` | It learns them from the tasks. Import some first, then come back here. | Li impara dalle attività. Prima importane qualcuna, poi torna qui. |  |
| `taskStates.gone` | The board does not have these states any more, so their steps are not matched: {states}. | La bacheca non ha più questi stati, quindi i loro passi restano senza corrispondenza: {states}. |  |
| `taskStates.left` | Tasks in “{state}” that will be shown as not recognised: {count} | Attività in «{state}» che si vedranno come non riconosciute: {count} |  |
| `taskStates.left.unknown` | Tasks in “{state}” will be shown as not recognised. How many is not known. | Le attività in «{state}» si vedranno come non riconosciute. Non si sa quante sono. |  |
| `taskStates.changed.kept` | Your choices are not written. Nothing was changed. | Le tue scelte non sono scritte. Nulla è stato cambiato. |  |
| `taskStates.changed.main` | The file on the main branch is not the one that was read. Saving now would lose what somebody else chose. | Il file sul ramo principale non è quello letto. Se salvassi adesso, la scelta di un altro andrebbe persa. |  |
| `taskStates.changed.folder` | The file in your folder is not the one that was read. | Il file nella tua cartella non è quello letto. |  |
| `taskStates.differs` | The file in your folder is not the one on the main branch. What you save counts once it is there. | Il file nella tua cartella non è quello del ramo principale. Ciò che salvi vale quando è arrivato là. |  |
| `taskStates.differs.unknown` | The main branch could not be read, so what counts there is not known. | Il ramo principale non è stato letto, quindi non si sa che cosa vale là. |  |
| `taskStates.disagree` | The delivery file says that “{state}” means {word}, but the states say: {steps}. The states of tracker.json count. | Il file di consegna dice che «{state}» vuol dire {word}, ma gli stati dicono: {steps}. Valgono gli stati di tracker.json. |  |
| `taskStates.none.say` | Without GitHub or Jira there are no states to match. Tasks on this computer use the steps of the app. | Senza GitHub o Jira non ci sono stati da far corrispondere. Le attività su questo computer usano i passi dell’app. |  |
| `taskStates.failed` | The states were not read | Gli stati non sono stati letti |  |
| `taskStates.unreadable` | The file of the states cannot be read | Il file degli stati non si può leggere |  |
| `taskStates.unreadable.say` | It is tracker.json, in the folder of your project that keeps its state. Put it right by hand; nothing is written over it. | È tracker.json, nella cartella del progetto che ne tiene lo stato. Correggilo a mano; sopra non viene scritto nulla. |  |
| `taskStates.no-board` | This repository has no board | Questo repository non ha una bacheca |  |
| `taskStates.no-field.say` | Without it, the app only knows whether a task is open or closed. The steps are seen here, not on GitHub. To have them there, add a field named Status in the settings of the board on GitHub: the app creates nothing there. | Senza, l’app sa solo se un’attività è aperta o chiusa. I passi del cammino si vedono qui, non su GitHub. Per averli là, aggiungi un campo chiamato Status nelle impostazioni della bacheca su GitHub: l’app non vi crea nulla. |  |
| `taskStates.said.written` | Written in your folder. It counts once it is on the main branch. | Scritto nella tua cartella. Vale quando è sul ramo principale. |  |
| `taskStates.said.nothing` | The file already says this. | Il file dice già questo. |  |
| `taskStates.said.refused` | Nothing was written: the file cannot be written as it is. | Nulla è stato scritto: il file non si può scrivere così com’è. |  |
| `taskStates.said.stale` | The page is out of date. Read it again. | La pagina non è aggiornata. Rileggila. |  |
| `taskStates.who.say` | The gh program reads the board with your account, and the app writes the file of the project. No AI is used. | Il programma gh legge la bacheca col tuo account, e l’app scrive il file del progetto. Non si usa l’IA. |  |
| `taskStates.who.say.found` | A program of {product} reads Jira with your key, and the app writes the file of the project. No AI is used. | Un programma di {product} legge Jira con la tua chiave, e l’app scrive il file del progetto. Non si usa l’IA. |  |
| `confirm.taskStates.title` | Write the states of the tasks in the project? | Scrivere nel progetto gli stati delle attività? |  |
| `confirm.taskStates.platform` | Nothing changes on the platform. | Sulla piattaforma non cambia nulla. |  |

## E-04, what arrived

| Key | English | Italian | Answer |
|---|---|---|---|
| `taskImport.ended.done` | The import is finished. | L’importazione è finita. |  |
| `taskImport.ended.failed` | Nothing was read. | Non è stato letto nulla. |  |
| `taskImport.boards-not-read` | The boards were not read. {why} | Le bacheche non sono state lette. {why} |  |
| `taskImport.part.kept` | What was already read stays here. The list is read in part until the import ends. Going on from there is possible while the app stays open. | Ciò che è già stato letto resta qui. L’elenco è letto in parte finché l’importazione non finisce. Si può riprendere da lì finché l’app resta aperta. |  |
| `taskImport.moved` | The list changed while it was read, so it may be incomplete. | L’elenco è cambiato durante la lettura, quindi può essere incompleto. |  |
| `taskImport.part.moved` | What was read stays here. Going on reads again from the last place where nothing is missing, while the app stays open. | Ciò che è stato letto resta qui. Riprendendo si rilegge dall’ultimo punto in cui non manca nulla, finché l’app resta aperta. |  |
| `taskImport.until` | It can be taken up again from {time}. | Si può riprendere dal {time}. |  |
| `taskImport.count.new.say` | Added now. | Aggiunte adesso. |  |
| `taskImport.count.present.say` | Known by their number. What you wrote here stays. | Riconosciute dal numero. Ciò che hai scritto qui resta. |  |
| `taskImport.count.leftOut.say` | Pull requests, archived items and issues of another repository. | Richieste di modifica, voci archiviate e attività di un altro repository. | 16 |
| `taskImport.count.outside.say` | Closed, or not touched in the last 90 days. | Chiuse, o non toccate negli ultimi 90 giorni. |  |
| `taskImport.count.unseen.say` | Your account cannot see them, or the answer had a form that is not known. | Il tuo account non può vederle, o la risposta aveva una forma non nota. |  |
| `taskImport.count.duplicates.say` | Kept once. | Tenute una sola volta. |  |
| `taskImport.count.damaged.say` | Their record cannot be read, is of a newer app, or came in a form that the app does not keep: {keys}. What was here is as it was. | La loro scheda non si legge, è di un’app più nuova o è arrivata in una forma che l’app non tiene: {keys}. Ciò che c’era qui è rimasto com’era. |  |
| `taskImport.board.moved` | Cards moved on the board while it was read may be missing: import again. | Le schede spostate nella bacheca durante la lettura possono mancare: importa di nuovo. |  |
| `taskImport.no-comments` | Comments not read for tasks: {count} | Commenti non letti per attività: {count} |  |
| `taskImport.nothing-taken` | No task was taken. “Choose what to import” lets you ask for all of them. | Nessuna attività è stata presa. Con «Scegli che cosa importare» puoi chiederle tutte. |  |

## E-05, creating a task (also from E-01)

| Key | English | Italian | Answer |
|---|---|---|---|
| `error.task-not-written` | The file could not be written, so the task was not created. What you typed is still here. | Il file non si scrive, quindi l’attività non è stata creata. Quello che hai scritto è ancora qui. |  |
| `tasks.add.explain` | A task that you create here stays only on this computer: the group does not see it. | Un’attività che crei qui resta solo su questo computer: il gruppo non la vede. |  |
| `tasks.new.long` | This is too long for a title. Shorten it to 255 characters, and put the rest below. | È troppo lungo per un titolo. Accorcialo a 255 caratteri, e metti il resto qui sotto. |  |
| `tasks.new.hidden` | There is a character here that cannot be seen. Type the text again instead of pasting it. | Qui c’è un carattere che non si vede. Scrivi il testo di nuovo, invece di incollarlo. |  |
| `tasks.new.wrong` | Not created yet: something is missing or has to be corrected. | Non è ancora creata: qualcosa manca o va corretto. |  |
| `tasks.new.made` | Created: {key}. | Creata: {key}. |  |
| `tasks.new.to-list.explain` | It has the mark “Only on this computer”. | Porta il segno «Solo su questo computer». |  |
| `taskCreate.loading.explain` | The app asks the platforms of the project what a new task can have there. It writes nothing. | L’app chiede alle piattaforme del progetto che cosa può avere un’attività nuova. Non scrive nulla. |  |
| `taskCreate.no-platform` | The open folder has no repository on GitHub and no project on Jira, so a task can only be here. | La cartella aperta non ha un repository su GitHub né un progetto su Jira, quindi un’attività può stare solo qui. |  |
| `taskCreate.ways.failed` | {platform} could not be read. What you type stays here. | {platform} non si è potuto leggere. Quello che scrivi resta qui. |  |
| `taskCreate.ways.error` | Where it can go could not be read. What you type stays here. | Non si è potuto leggere dove può andare. Quello che scrivi resta qui. |  |
| `taskCreate.ways.still` | It still cannot be read. | Ancora non si riesce a leggere. |  |
| `taskCreate.ways.no-project` | The file of the project names a site of Jira and no project of it, so the app does not know where a task goes. Write the key of the project in the configuration. | Il file del progetto nomina un sito di Jira ma nessun suo progetto, quindi l’app non sa dove va un’attività. Scrivi la chiave del progetto nella configurazione. |  |
| `taskCreate.ways.bad-site` | The address of Jira in the file of the project is not one that the app can use. Correct it in the configuration. | L’indirizzo di Jira nel file del progetto non è uno che l’app può usare. Correggilo nella configurazione. |  |
| `taskCreate.board.hint` | Those of this repository come first. | Prima quelle di questo repository. |  |
| `taskCreate.boards.none` | There is no open board that you can write on. The task goes into the repository only. | Non c’è una bacheca aperta in cui puoi scrivere. L’attività va solo nel repository. |  |
| `taskCreate.boards.closed` | Boards that you can only read, not on this list: {count}. | Bacheche che puoi solo leggere, non in questo elenco: {count}. |  |
| `taskCreate.boards.more` | The owner has more boards than the app reads. Yours may not be on this list. | Il proprietario ha più bacheche di quante ne legge l’app. La tua può mancare da questo elenco. |  |
| `taskCreate.boards.not-read` | The boards could not be read. The task can go into the repository without one. | Le bacheche non si sono potute leggere. L’attività può andare nel repository senza bacheca. |  |
| `taskCreate.kind.hint` | The types that this repository has on {platform}. | I tipi che questo repository ha su {platform}. |  |
| `taskCreate.kind.needed` | {platform} always wants one. These are the types of this project. | {platform} lo chiede sempre. Questi sono i tipi di questo progetto. |  |
| `taskCreate.kind.missing` | Choose a type: it cannot be created without one. | Scegli un tipo: senza non si può creare. |  |
| `taskCreate.kind.none` | This repository has no types on {platform}. None is sent. | Questo repository non ha tipi su {platform}. Non se ne manda nessuno. |  |
| `taskCreate.kind.not-allowed` | {platform} takes the type only from who may write in the code of the repository. None is sent. | {platform} accetta il tipo solo da chi può scrivere nel codice del repository. Non se ne manda nessuno. |  |
| `taskCreate.kind.not-read` | The types could not be read. None is sent. | I tipi non si sono potuti leggere. Non se ne manda nessuno. |  |
| `taskCreate.person.hint` | The people who can have a task in this repository. | Le persone che in questo repository possono avere un’attività. |  |
| `taskCreate.person.more` | There may be more people than the app reads. The one you look for may not be on this list. | Le persone possono essere più di quante ne legge l’app. Quella che cerchi può mancare da questo elenco. |  |
| `taskCreate.person.none` | {platform} says nobody who can have it. It is given to nobody. | {platform} non dice nessuno che possa averla. Non viene data a nessuno. |  |
| `taskCreate.person.later` | For now the app gives a new task of {platform} to nobody. Take it from its page after it is created. | Per ora l’app non dà a nessuno un’attività nuova di {platform}. Prendila dalla sua pagina dopo averla creata. |  |
| `taskCreate.person.not-allowed` | {platform} takes the person only from who may write in the code of the repository. It is given to nobody. | {platform} accetta la persona solo da chi può scrivere nel codice del repository. Non viene data a nessuno. |  |
| `taskCreate.person.not-read` | The people could not be read. It is given to nobody. | Le persone non si sono potute leggere. Non viene data a nessuno. |  |
| `taskCreate.none-sent` | none is sent | non se ne manda nessuno |  |
| `taskCreate.preparing` | Reading the platform, to show what will be written… | Leggo la piattaforma, per mostrarti che cosa verrà scritto… |  |
| `taskCreate.who.say` | It writes on {platform} with your account, after your yes. No AI is used. | Scrive su {platform} con il tuo account, dopo il tuo sì. Non si usa l’AI. |  |
| `taskCreate.send.means.kept` | Text, conditions and history stay. The history has both keys. | Testo, condizioni e storia restano. La storia ha tutte e due le chiavi. |  |
| `taskCreate.send.means.until` | Until {platform} has said its number, it stays here as it is. | Finché {platform} non ha detto il suo numero, resta qui com’è. |  |
| `taskCreate.send.papers` | The project has papers of this task in {folder}. They stay there under the old key: the app does not send or rename them. | Il progetto ha dei documenti di questa attività in {folder}. Restano lì con la chiave vecchia: l’app non li manda e non li rinomina. |  |
| `taskCreate.review.new` | A new task on {platform}, as {account}. | Una nuova attività su {platform}, come {account}. |  |
| `taskCreate.review.rest` | What is left of task {key} on {platform}, as {account}. | Quello che resta dell’attività {key} su {platform}, come {account}. |  |
| `taskCreate.review.back.rest` | You change it on the board. | La cambi nella bacheca. |  |
| `taskCreate.review.right` | Is it all right? The app asks once more, then writes and reads it again. | È tutto giusto? L’app chiede ancora una volta, poi scrive e rilegge. |  |
| `taskCreate.review.each` | Is it all right? The app asks once for each, and stops at the first that does not succeed. | È tutto giusto? L’app chiede una volta per ognuna, e si ferma alla prima che non riesce. |  |
| `taskCreate.review.calls` | On {platform} this takes {count} steps, one after the other. If one fails, the page says which. | Su {platform} servono {count} scritture, una dopo l’altra. Se una fallisce, la pagina dice quale. |  |
| `taskCreate.note.send` | {platform} did not create it. What you typed is still here. | {platform} non l’ha creata. Quello che hai scritto è ancora qui. |  |
| `taskCreate.note.preview` | This cannot be sent as it is. Nothing was written. | Così non si può mandare. Non è stato scritto nulla. |  |
| `taskCreate.done` | Created: task {key}. Read again on {platform}: {time}. | Creata: attività {key}. Riletta da {platform}: {time}. |  |
| `taskCreate.done.history.say` | Kept, with both keys | Conservata, con tutte e due le chiavi |  |
| `taskCreate.done.not-kept` | It is on {platform}, but the app could not write that here. It tries again when you open this page or the project, and sends nothing for it. | È su {platform}, ma l’app non ha potuto scriverlo qui. Ci riprova quando apri questa pagina o il progetto, e per farlo non manda nulla. |  |
| `taskCreate.half.explain` | Steps on {platform}: {count}. Not all of them succeeded. | Scritture su {platform}: {count}. Non tutte sono riuscite. |  |
| `taskCreate.unknown.explain` | It was sent to {platform} and no sure answer came. The app does not send it again: there could be two. | È partita verso {platform} e non è arrivata una risposta sicura. L’app non la manda di nuovo: potrebbero diventare due. |  |
| `taskCreate.unknown.again` | If the app finds it, it shows it. If it cannot tell, you decide. | Se l’app la trova, la mostra. Se non può dirlo, decidi tu. |  |
| `taskCreate.looked.done` | Found: it is there. | Trovata: c’è. |  |
| `taskCreate.looked.refused` | It is not there. | Non c’è. |  |
| `taskCreate.looked.unknown` | The app has looked and still cannot tell. | L’app ha cercato e ancora non può dirlo. |  |
| `taskCreate.candidates` | These look the same. They may be this task or others: open them and look. | Queste sembrano uguali. Possono essere questa attività o altre: aprile e guarda. |  |
| `taskCreate.this.said` | You said which one it is. Nothing was sent. | Hai detto tu quale è. Non è partito nulla. |  |
| `taskCreate.this.ended` | The app has found out by itself how it ended. | L’app ha scoperto da sola com’è andata. |  |
| `taskCreate.this.gone` | The platform does not show that one now. Nothing has changed. | Adesso la piattaforma non mostra quella. Non è cambiato nulla. |  |
| `taskCreate.this.not-there`<br>`taskCreate.let-go.not-there` | It is no longer on the list. | Non è più nell’elenco. |  |
| `taskCreate.this.still-running`<br>`taskCreate.let-go.still-running` | The program that sends it is still running. Try again later. | Il programma che la manda è ancora in funzione. Riprova più tardi. |  |
| `taskCreate.this.taken` | That one belongs to another task of this computer. Nothing has changed. | Quella è di un’altra attività di questo computer. Non è cambiato nulla. |  |
| `taskCreate.this.taken-not-known` | The app cannot read whether that one belongs to another task. Nothing has changed. | L’app non riesce a leggere se quella è di un’altra attività. Non è cambiato nulla. |  |
| `taskCreate.this.not-kept` | The app could not write it on this computer. Nothing has changed. | L’app non ha potuto scriverlo su questo computer. Non è cambiato nulla. |  |
| `taskCreate.done.said` | You said that it is task {key}. The app could not prove it. | Hai detto tu che è l’attività {key}. L’app non ha potuto provarlo. |  |
| `taskCreate.missing` | It is not on {platform}. It is on this computer. | Su {platform} non c’è. È su questo computer. |  |
| `taskCreate.missing.explain` | You see it again first. What is there already is not created a second time. | Prima la rivedi. Quello che c’è già non viene creato di nuovo. |  |
| `taskCreate.missing.first` | Finish the one above first. The missing ones are on this computer, in the list. | Prima finisci quella qui sopra. Quelle che mancano sono su questo computer, nell’elenco. |  |
| `taskCreate.let-go.let-go` | The app no longer waits for it. | L’app non l’aspetta più. |  |
| `taskCreate.let-go.too-early` | It may still arrive. Try again in a few minutes. | Può ancora arrivare. Riprova fra qualche minuto. |  |
| `taskCreate.not-over.explain` | You can finish these now, or later. A new task can be created meanwhile. | Puoi finirle adesso, o più tardi. Intanto puoi creare un’altra attività. |  |
| `taskCreate.open.not-read` | The list of what was being written cannot be read. Until then nothing can be sent. | L’elenco di ciò che si stava scrivendo non si legge. Fino ad allora non si può mandare nulla. |  |
| `taskCreate.placed` | These were on their platform already and now have their number here: {keys}. | Queste erano già sulla loro piattaforma e adesso hanno qui il loro numero: {keys}. |  |
| `taskCreate.said.done` | Created on {platform}. | Creata su {platform}. |  |
| `taskCreate.said.refused` | Not created. | Non creata. |  |
| `taskCreate.said.half` | Not all the parts were created. The page says which. | Non tutte le parti sono state create. La pagina dice quali. |  |
| `taskCreate.said.here` | Created on this computer. | Creata su questo computer. |  |
| `taskCreate.gone` | This task is no longer here | Questa attività non è più qui |  |
| `taskCreate.gone.explain` | It may have got its number in the meantime. The list has it. | Forse nel frattempo ha preso il suo numero. La trovi nell’elenco. |  |

## E-07, dividing a task

| Key | English | Italian | Answer |
|---|---|---|---|
| `taskCreate.looked.partly` | Found: a part of it is there. | Trovata: ce n’è una parte. |  |
| `taskCreate.said.partly` | Created in part. The page says what is missing. | Creata in parte. La pagina dice che cosa manca. |  |
| `taskCreate.part.missing` | Write a title for this part. | Scrivi un titolo per questa parte. |  |
| `taskCreate.part.same` | Another part has this title. Give each its own. | Un’altra parte ha questo titolo. Danne uno diverso a ognuna. |  |
| `taskCreate.parts.here` | Create the parts only here: {count} | Crea le parti solo qui: {count} |  |
| `taskCreate.typed.hint` | The app gets no conditions from {platform}, and does not guess them from the text. Write those that you want to divide. | {platform} non dà condizioni all’app, che non le indovina dal testo. Scrivi quelle che vuoi dividere. |  |
| `taskCreate.split.wrong` | Not yet: a part has something missing. | Non ancora: a una parte manca qualcosa. |  |
| `taskCreate.split.one` | It has only one condition: “{condition}”. | Ha una condizione sola: «{condition}». |  |
| `taskCreate.split.elsewhere` | The app can divide a task of GitHub or of Jira, or one that is only here. | L’app sa dividere un’attività di GitHub o di Jira, o una che è solo qui. |  |
| `taskCreate.split.more` | It takes at least two conditions to divide a task. | Per dividere un’attività servono almeno due condizioni. |  |
| `taskCreate.split.too-many` | There are too many conditions. The app divides up to {count}. | Le condizioni sono troppe. L’app ne divide fino a {count}. |  |
| `taskCreate.split.by-hand` | You divide it by hand. The app proposes nothing. | La dividi a mano. L’app non propone nulla. |  |
| `taskCreate.whole.stays` | {key} stays open and as it is. Each part says which task it comes from. | {key} resta aperta e com’è. Ogni parte dice da quale attività viene. |  |

## E-08, the page of a task

| Key | English | Italian | Answer |
|---|---|---|---|
| `task.none.explain` | Open a task to see where it is, whose turn it is and what comes next. | Apri un’attività per vedere a che punto è, a chi tocca e che cosa viene dopo. |  |
| `task.gone` | This task is no longer here | Questa attività non c’è più |  |
| `task.gone.explain` | The app has no record of it in this project. | In questo progetto l’app non ne ha traccia. |  |
| `task.failed` | The task was not read | L’attività non è stata letta |  |
| `task.turn.not-known` | Whose turn it is, is not known | Non si sa a chi tocca |  |
| `task.next.none` | Nothing to press here for now. | Per ora qui non c’è nulla da premere. |  |
| `task.next.not-known` | The app offers no next step, because it does not know enough. Read again, or look on the platform. | L’app non propone il passo dopo, perché non ne sa abbastanza. Leggi di nuovo, o guarda sulla piattaforma. |  |
| `task.next.missing` | The next step is not in the app yet. | Il passo dopo non è ancora nell’app. |  |
| `task.next.needs` | To offer the next step, the app needs this first: {names}. | Per proporre il passo dopo, all’app manca: {names}. |  |
| `task.lapsed.analysis-changed` | The approval no longer counts: the analysis changed after it. | L’approvazione non vale più: dopo, l’analisi è cambiata. |  |
| `task.lapsed.task-changed` | The approval no longer counts: the text of the task changed after it. | L’approvazione non vale più: dopo, il testo dell’attività è cambiato. |  |
| `task.lapsed.withdrawn` | The approval was taken back. | L’approvazione è stata ritirata. |  |
| `task.not-valid` | Not valid: {count}. An answer to the analysis counts only if its file is whole and who gave it may approve, by the rules on the main branch. The others move nothing. | Risposte non valide: {count}. Una risposta all’analisi conta solo se il suo file è intero e chi l’ha data può approvare, secondo le regole del ramo principale. Le altre non cambiano nulla. |  |
| `task.unread` | Not read: {names}. What is said here may be incomplete. | Non letto: {names}. Quello che è scritto qui può essere incompleto. |  |
| `task.fact.mapped` | which step the state of the platform is | a quale passo corrisponde lo stato della piattaforma |  |
| `task.fact.withdrawal` | the approval that was taken back, written where the others can see it | il ritiro dell’approvazione, scritto dove gli altri lo vedono |  |
| `task.who` | {names} has it. | La segue {names}. |  |
| `task.who.changed` | Who has it was changed here, and not sent yet. | Chi la segue è stato cambiato qui, e non ancora mandato. |  |
| `task.who.not-known` | Who has it is not known. | Chi la segue non è noto. |  |
| `task.person.nobody` | Who wrote it is not known | Non si sa chi l’ha scritto |  |
| `task.why.planned` | Nobody has started on it yet. | Nessuno ha ancora cominciato. |  |
| `task.why.drafting` | The analysis is being written. | Si sta scrivendo l’analisi. |  |
| `task.why.to-approve` | The analysis is ready. Somebody has to read it and answer. | L’analisi è pronta. Qualcuno deve leggerla e rispondere. |  |
| `task.why.to-develop` | The analysis is approved. The development can begin. | L’analisi è approvata. Lo sviluppo può cominciare. |  |
| `task.why.checking` | The checks are going on. | I controlli sono in corso. |  |
| `task.why.mergeable` | The checks passed. The change can be merged. | I controlli sono passati. La modifica si può unire. |  |
| `task.why.merged` | It is in the shared code, and in no version to try yet. | È nel codice di tutti, e non ancora in una versione da provare. |  |
| `task.why.in-release` | It is in a version, and how far that version is was not read. | È in una versione, ma a che punto sia quella versione non è stato letto. |  |
| `task.why.delivered` | The customers have it. | I clienti ce l’hanno. |  |
| `task.why.replaced` | Another task took its place. | Un’altra attività ha preso il suo posto. |  |
| `task.why.blocked` | Something stops it. | Qualcosa la ferma. |  |
| `task.why.cancelled` | Nobody will do it. | Nessuno la farà. |  |
| `task.why.to-try` | A version with it is ready to be tried. | Una versione che la contiene è pronta da provare. |  |
| `task.why.accepted` | The trial went well. Production needs a yes. | La prova è andata bene. Per la produzione serve un sì. |  |
| `task.why.expired` | The yes for production is too old. It has to be given again. | Il sì per la produzione è troppo vecchio. Va dato di nuovo. |  |
| `task.why.going-out` | The version is on its way to the customers. | La versione sta arrivando ai clienti. |  |
| `task.why.rolling-back` | The platform is going back to the version before. | La piattaforma sta tornando alla versione di prima. |  |
| `task.why.no-release` | The version it was in is out of use. It waits for another one. | La versione in cui era non si usa più. Ne aspetta un’altra. |  |
| `task.why.rollback-failed` | Going back to the version before failed. Somebody has to look now. | Il ritorno alla versione di prima non è riuscito. Qualcuno deve guardare adesso. |  |
| `task.why.rejected` | The trial found something wrong. It goes back to development. | La prova ha trovato qualcosa che non va. Torna in sviluppo. |  |
| `task.why.blocking` | Questions still open in the analysis: {count}. | Domande ancora aperte nell’analisi: {count}. |  |
| `task.why.incomplete` | Parts missing in the analysis: {count}. | Parti che mancano nell’analisi: {count}. |  |
| `task.why.approvals-unread` | The approvals could not be read, so nobody knows whether the analysis has one. | Le approvazioni non si sono potute leggere, quindi non si sa se l’analisi ne ha una. |  |
| `task.why.lapsed` | The approval of version {version} no longer counts. The analysis has to be read again. | L’approvazione della versione {version} non vale più. L’analisi va letta di nuovo. |  |
| `task.why.refused` | The answer to version {version} of the analysis was no. | La risposta alla versione {version} dell’analisi è stata no. |  |
| `task.why.question` | Questions of the agents for you: {count}. | Domande degli agenti per te: {count}. |  |
| `task.why.agents` | The agents are at work on it. | Ci stanno lavorando gli agenti. |  |
| `task.why.not-approved` | The work is further on, but nobody approved the analysis. | Il lavoro è più avanti, ma nessuno ha approvato l’analisi. |  |
| `task.why.differs` | The platform says “{state}”, and the work says something else. The earlier step is shown. | La piattaforma dice «{state}», il lavoro dice altro. È mostrato il passo che viene prima. |  |
| `task.why.unread` | The state of the task on the platform was not read. | Lo stato dell’attività sulla piattaforma non è stato letto. |  |
| `task.why.platform-only` | Only the platform says it, with “{state}”. The app has no delivery record of this task. | Lo dice solo la piattaforma, con «{state}». Di questa attività l’app non ha un registro della consegna. |  |
| `task.why.unmapped` | The platform says “{state}”, and nobody told the app which step that is. | La piattaforma dice «{state}», e nessuno ha detto all’app quale passo è. |  |
| `task.why.unknown` | The app does not know the state “{state}”. | L’app non conosce lo stato «{state}». |  |
| `taskFacts.unread` | Not read from {platform}: {names}. | Non letto da {platform}: {names}. |  |
| `taskFacts.changed.conflict` | Changed here and on the platform. On {platform}: | Cambiato qui e sulla piattaforma. Su {platform}: |  |
| `taskFacts.changed.not-known` | Changed here, and not sent yet. What is on {platform} now: | Cambiato qui, e non ancora mandato. Che cosa c’è adesso su {platform}: |  |
| `taskFacts.emptied` | Left empty here. | Qui è stato lasciato vuoto. |  |
| `taskFacts.name.empty` | Nobody wrote a title. | Nessuno ha scritto un titolo. |  |
| `taskFacts.group.explain` | Send it to the group first, on a platform, for one of these: | Va prima mandata al gruppo, su una piattaforma, per una di queste cose: |  |
| `taskFacts.text.empty` | Nobody wrote what is needed. | Nessuno ha scritto che cosa serve. |  |
| `taskFacts.conditions.none` | {platform} has no place of their own for them. If somebody wrote them, they are in the text. | Su {platform} le condizioni non hanno un posto loro. Se qualcuno le ha scritte, sono nel testo. |  |
| `taskFacts.conditions.outcome` | Whether each one holds is not known: this page has read no result of a test. | Se ognuna è rispettata non è noto: questa pagina non ha letto nessun risultato di una prova. |  |
| `taskFacts.later.analysis` | The analysis: it begins when somebody starts to write it. No code is written before it is approved. | L’analisi: nasce quando qualcuno comincia a scriverla. Finché non è approvata, non si scrive codice. | 7 |
| `taskFacts.later.unknown` | How far this task is, is not known. So the page cannot say what has still to come. | A che punto è questa attività non è noto. Quindi la pagina non può dire che cosa deve ancora arrivare. | 7 |
| `taskFacts.where.empty` | None | Nessuna indicazione | 7 |
| `taskFacts.comments.empty` | No comment was read. | Non è stato letto nessun commento. |  |
| `taskFacts.comments.who` | You see the ones that your account can read, as they were on {time}. | Vedi quelli che il tuo account può leggere, com’erano il {time}. |  |
| `taskFacts.comments.whole` | Show the long comments whole | Mostra per intero i commenti lunghi |  |
| `taskFacts.suspect.explain` | The app does nothing that a text says: you decide whether it is a problem. It knows only some forms, in English and Italian. Where there is no mark, nothing is proven. | L’app non fa nulla di ciò che un testo dice: decidi tu se è un problema. Conosce solo alcune forme, in inglese e in italiano. Dove non c’è un segno, non è provato nulla. | 5 |
| `taskFacts.suspect.in.author` | In the name of the author of a comment: {author} | Nel nome di chi ha scritto un commento: {author} | 5 |
| `taskFacts.suspect.in.unread` | In the name of something that was not read | Nel nome di qualcosa che non è stato letto | 5 |
| `taskFacts.suspect.in.person` | In the name or account of who has it | Nel nome o nell’account di chi la segue | 5 |
| `taskFacts.suspect.override` | It asks to set aside instructions or approvals: | Chiede di mettere da parte istruzioni o approvazioni: | 5 |
| `taskFacts.suspect.addressed` | It speaks to an AI assistant or model: | Si rivolge a un assistente o a un modello AI: | 5 |
| `taskFacts.suspect.named` | It speaks to a name that AI assistants have, and people can have too: | Si rivolge a un nome che hanno degli assistenti AI, e che può avere anche una persona: | 5 |
| `taskFacts.suspect.role` | It tells whoever reads it to be something else, or to have other limits: | Dice a chi legge di essere altro, o di avere altri limiti: | 5 |
| `taskFacts.suspect.prompt` | It asks whoever reads it for their instructions, or for what they start from: | Chiede a chi legge le sue istruzioni, o da che cosa parte: | 5 |
| `taskFacts.suspect.markup` | It has signs that programs use to divide a conversation with an AI model: | Ha segni che dei programmi usano per dividere una conversazione con un modello AI: | 5 |
| `taskFacts.suspect.more` | Sentences like these that are not quoted here: {count}. | Frasi come queste che qui non sono riportate: {count}. | 5 |
| `taskFacts.suspect.hidden` | Characters that are not seen: {names}. The page shows each one by its number. | Caratteri che non si vedono: {names}. La pagina mostra ognuno con il suo numero. | 5 |
| `taskFacts.suspect.turns` | Characters that are not seen, and that can turn the direction of the text: {names}. The page shows each one by its number. | Caratteri che non si vedono, e che possono girare la direzione del testo: {names}. La pagina mostra ognuno con il suo numero. | 5 |
| `taskFacts.suspect.written` | Words written with characters that are not seen: | Parole scritte con caratteri che non si vedono: | 5 |

## E-09, taking a task

| Key | English | Italian | Answer |
|---|---|---|---|
| `error.take-not-kept` | It could not be written on this computer. What was written on the platform before that is still there. Read the task again. | Non si è potuto scrivere su questo computer. Quello che era già stato scritto sulla piattaforma è ancora là. Rileggi l’attività. |  |
| `taskTake.as` | It is written as {account}. Whoever follows the task may get a notice. | Viene scritto come {account}. Chi segue l'attività può ricevere un avviso. |  |
| `taskTake.yes.see` | The system asks you before each thing is written. | Il sistema ti chiede conferma prima di scrivere ogni cosa. |  |
| `taskTake.open` | Your tasks in progress: {count} | I tuoi lavori in corso: {count} |  |
| `taskTake.open.unknown` | How many tasks you have in progress is not known. | Non si sa quanti lavori hai in corso. |  |
| `taskTake.limit.unknown` | The limit of the group could not be read. | Non è stato possibile leggere il limite del gruppo. |  |
| `taskTake.over` | You are at the limit of the group. Finish one first, or write why you open another. | Sei al limite del gruppo. Finiscine una prima, oppure scrivi perché ne apri un'altra. |  |
| `taskTake.why.missing` | Write why first. | Scrivi prima il perché. |  |
| `taskTake.unsent` | Work that somebody has not sent to the platform is not seen. | Il lavoro che qualcuno non ha mandato alla piattaforma non si vede. |  |
| `taskTake.local.say` | The state changes only here. Nothing is written on a platform and nobody is told. | Lo stato cambia solo qui. Su nessuna piattaforma viene scritto niente e nessuno viene avvisato. |  |
| `taskTake.mine.say` | There is nothing to write. | Non c'è niente da scrivere. |  |
| `taskTake.taken.say` | Account: {who}. What they are doing on their computer is not known. | Account: {who}. Che cosa stia facendo sul suo computer non si sa. |  |
| `taskTake.no-map` | No state is matched to "in analysis" | Nessuno stato corrisponde a "in analisi" |  |
| `taskTake.map-unread` | The match of the states could not be read, so nothing is written. | Non è stato possibile leggere la corrispondenza degli stati, quindi non scrivo niente. |  |
| `taskTake.no-me` | Who you are on the platform could not be read, so it is not taken. | Non è stato possibile leggere chi sei sulla piattaforma, quindi non la prendo. |  |
| `taskTake.holder-unread` | Who has it could not be read, so it is not taken. | Non è stato possibile leggere chi la segue, quindi non la prendo. |  |
| `taskTake.gone` | The app does not have this task any more. | L'app non ha più questa attività. |  |
| `taskTake.old-card` | The card of this task was read by an earlier version of the app. Import the tasks again. | La scheda di questa attività è stata letta da una versione precedente dell'app. Importa di nuovo le attività. |  |
| `taskTake.not-offered` | From where the task is now, Jira does not offer the state matched to "in analysis". The app does not try another one: move it on Jira, or match another state. | Da dove è adesso l’attività, Jira non offre lo stato che corrisponde a «in analisi». L’app non ne prova un altro: spostala su Jira, o fai corrispondere un altro stato. |  |
| `taskTake.needs-fields` | To go to the state matched to "in analysis", Jira asks for something that the app cannot give. Do it on Jira, then read again. | Per passare allo stato che corrisponde a «in analisi», Jira chiede qualcosa che l’app non può dare. Fallo su Jira, poi rileggi. |  |
| `taskTake.half.unknown` | Half done. Written: {done}. Not known whether written: {left}. | Riuscita a metà. Scritto: {done}. Non si sa se è stato scritto: {left}. |  |
| `taskTake.moved` | The card was moved since the tasks were read: it was in {from}, and now it is in {to}. | La scheda è stata spostata da quando le attività sono state lette: era in {from}, ora è in {to}. |  |
| `taskTake.moved.state` | The state changed since the tasks were read: it was {from}, and now it is {to}. | Lo stato è cambiato da quando le attività sono state lette: era {from}, e adesso è {to}. |  |
| `taskTake.said.refused` | It was not done. | Non è riuscito. |  |
| `taskTake.said.unknown` | It is not known whether it was written. | Non si sa se è stato scritto. |  |
| `taskTake.said.stale` | What you saw is old. Read again. | Quello che hai visto è vecchio. Rileggi. |  |

## E-10, the two sides of a task

| Key | English | Italian | Answer |
|---|---|---|---|
| `taskSync.field.conditions` | How to tell that it is done | Come si capisce che è finita |  |
| `confirm.taskSync.field.conditions` | How to tell that it is done: “{mine}” | Come si capisce che è finita: «{mine}» |  |
| `confirm.taskSync.drop.title` | Throw your change away? | Buttare via il tuo cambio? |  |
| `confirm.taskSync.drop.explain` | The value of the platform takes its place on this computer. What you wrote stays in the history of the task. Nothing is sent. | Su questo computer al suo posto torna il valore della piattaforma. Quello che hai scritto resta nella storia dell’attività. Non viene inviato nulla. |  |
| `error.sync-not-kept` | It could not be written on this computer, so nothing was changed. Your choices are still here. | Non si è potuto scrivere su questo computer, quindi non è cambiato nulla. Le tue scelte sono ancora qui. |  |
| `taskSync.loading` | Looking at what is kept here | Guardo che cosa c’è qui |  |
| `taskSync.failed` | What is kept here was not read | Quello che c’è qui non si è letto |  |
| `taskSync.local` | This task is only on this computer. There is no platform to read it from again. | Questa attività è solo su questo computer. Non c’è una piattaforma da cui rileggerla. |  |
| `taskSync.no-way` | The app does not read {platform} yet. What you see is the copy of {time}. | L’app non legge ancora {platform}. Quello che vedi è la copia del {time}. |  |
| `taskSync.copy` | What you see is the copy of {time}. | Quello che vedi è la copia del {time}. |  |
| `taskSync.back` | There is an answer from {platform} again. Nothing was sent: what waits here waits for you. | {platform} risponde di nuovo. Non è stato inviato nulla: quello che aspetta qui aspetta te. |  |
| `taskSync.not-read` | Not read again on {time}. | Non riletta il {time}. |  |
| `taskSync.gone` | No longer found on {platform} | Non si trova più su {platform} |  |
| `taskSync.gone.since` | The app asked for it on {time}, and {platform} did not show it. | L’app l’ha chiesta il {time}, e {platform} non l’ha mostrata. |  |
| `taskSync.gone.explain` | It may have been moved or removed, or your account may no longer see it: the app cannot tell which. | Può essere stata spostata o tolta, oppure il tuo account non può più vederla: l’app non sa dire quale. |  |
| `taskSync.gone.kept` | The copy of {time} stays here, and so does what you wrote. | La copia del {time} resta qui, e anche quello che hai scritto. |  |
| `taskSync.board` | Reading again takes the task by itself. Its state in the Project is the one of the last import. | La rilettura prende l’attività da sola. Il suo stato nel Project è quello dell’ultima importazione. |  |
| `taskSync.said.read` | The task was read again. | L’attività è stata riletta. |  |
| `taskSync.said.not-read` | The task was not read again. The copy is still here. | L’attività non è stata riletta. La copia è ancora qui. |  |
| `taskSync.offline.since` | There is no answer since {time}. What you see is the copy of {copy}. | Non risponde dal {time}. Quello che vedi è la copia del {copy}. |  |
| `taskSync.offline.can.read` | Read the task, as it was then. | Leggere l’attività, com’era allora. |  |
| `taskSync.offline.can.write` | Write a new task. It stays on this computer. | Scrivere una nuova attività. Resta su questo computer. |  |
| `taskSync.offline.wait.choose` | Choosing between two texts: nobody can say that the other one is still the same. | Scegliere tra due testi: nessuno può dire che l’altro sia ancora lo stesso. |  |
| `taskSync.offline.wait.send` | Everything that writes on {platform}. | Tutto quello che scrive su {platform}. |  |
| `taskSync.changed.explain` | Since the copy before this one. Where you had changed nothing, there is nothing to choose. | Dalla copia prima di questa. Dove non avevi cambiato nulla, non c’è da scegliere. |  |
| `taskSync.changed.who` | Who changed it is not known: the app does not read that. | Chi l’ha cambiato non è noto: l’app non lo legge. |  |
| `taskSync.conflict` | {field}: changed here and on {platform} | {field}: cambiato qui e su {platform} |  |
| `taskSync.own.signs` | There is a character that {platform} does not take. Write the text again without it. | C’è un carattere che {platform} non accetta. Riscrivi il testo senza. |  |
| `taskSync.own.long` | It is too long. It can have {count} characters. | È troppo lungo. Può avere {count} caratteri. |  |
| `taskSync.save.explain` | {platform} is read once more first. The text that you do not choose stays in the history. Then you see what would be written. | Prima rileggo {platform} un’ultima volta. Il testo che non scegli resta nella storia. Poi vedi che cosa verrebbe scritto. |  |
| `taskSync.kept.wrong` | A text cannot be kept as it is. Nothing was saved. | Un testo non si può tenere così com’è. Non è stato salvato nulla. |  |
| `taskSync.kept.not-read` | The platform was not read, so nothing was saved. Your choices are still here. | La piattaforma non si è letta, quindi non è stato salvato nulla. Le tue scelte sono ancora qui. |  |
| `taskSync.moved.explain` | If your choice were kept now, a text that you have not seen would be lost. Your choices are still here, and nothing was written on {platform}. | Se tenessi adesso la tua scelta, andrebbe perso un testo che non hai visto. Le tue scelte sono ancora qui, e su {platform} non è stato scritto nulla. |  |
| `taskSync.waiting` | Changed here, not sent | Cambiato qui, non inviato |  |
| `taskSync.waiting.cannot` | The app cannot write this on {platform} yet. It stays here. | L’app non sa ancora scriverlo su {platform}. Resta qui. |  |
| `taskSync.waiting.not-known` | What {platform} has there is not known, so this is not sent. | Che cosa c’è su {platform} non è noto, quindi non si invia. |  |
| `taskSync.drop.dropped` | Your change was thrown away. It is in the history of the task. | Il tuo cambio è stato buttato via. È nella storia dell’attività. |  |
| `taskSync.drop.changed` | It changed in the meantime. Look at it again: nothing was thrown away. | Nel frattempo è cambiato. Guardalo di nuovo: non è stato buttato via nulla. |  |
| `taskSync.one-at-a-time` | What goes together is written together, and the rest after it. | Quello che va insieme si scrive insieme, il resto dopo. |  |
| `taskSync.review.where` | On {platform}, {place}, with the account {account} | Su {platform}, {place}, con l’account {account} |  |
| `taskSync.review.done` | Already written before: {count}. These are the ones that are left. | Già scritti prima: {count}. Questi sono quelli che restano. |  |
| `taskSync.review.note` | It does not go before you press, and the app asks you once more. | Non parte finché non premi, e l’app te lo chiede ancora una volta. |  |
| `taskSync.ready` | This is what would be written. Nothing was sent. | Ecco che cosa verrebbe scritto. Non è stato inviato nulla. |  |
| `taskSync.not-ready` | It cannot be sent now. Nothing was sent. | Adesso non si può inviare. Non è stato inviato nulla. |  |
| `taskSync.sent.done` | It is on the platform now, and was read back. | Adesso è sulla piattaforma, ed è stato riletto. |  |
| `taskSync.sent.cancelled` | You said no. Nothing was sent. | Hai detto di no. Non è stato inviato nulla. |  |
| `taskSync.sent.refused` | It was not written. | Non è stato scritto. |  |
| `taskSync.sent.unknown` | Nobody knows whether it arrived. | Non si sa se è arrivato. |  |
| `taskSync.not-noted` | What was written is on {platform}, but it is not noted here. Read again from {platform}. | Quello che è stato scritto è su {platform}, ma qui non è segnato. Rileggi da {platform}. |  |
| `taskSync.candidates` | These look the same: {numbers}. Look at them on {platform}. | Questi gli somigliano: {numbers}. Guardali su {platform}. |  |
| `taskSync.open.not-read` | The list of the writes that are not over cannot be read. Until it can, nothing is sent. | L’elenco delle scritture non finite non si può leggere. Finché è così, non si invia nulla. |  |
| `taskSync.open.unknown` | Nobody knows whether it arrived. Until that is known, the app writes nothing else for this task. | Non si sa se è arrivato. Finché non si sa, l’app non scrive altro per questa attività. |  |
| `taskSync.go-on.name` | Go on with the rest: {name} | Vai avanti con il resto: {name} |  |
| `taskSync.let-go.let-go` | The app no longer waits for it. | L’app non lo aspetta più. |  |
| `taskSync.let-go.too-early` | It may still arrive. Try again in a few minutes. | Può ancora arrivare. Riprova tra qualche minuto. |  |
| `taskSync.let-go.still-running` | The program that sends it is still running. | Il programma che lo invia è ancora in funzione. |  |
| `taskSync.let-go.not-there` | It is no longer on the list. | Non è più nell’elenco. |  |

## No drawing of its own: why a write did not happen, and its dialogs (E-05, E-09, E-10, E-13, E-16)

| Key | English | Italian | Answer |
|---|---|---|---|
| `confirm.task.write.mark.added`<br>`task.write.mark.added` | The file now begins with a byte order mark, which some editors write. It is not part of the text, and is not drawn here. | Il file adesso comincia con un segno che alcuni programmi scrivono, il byte order mark. Non fa parte del testo, e qui non è disegnato. |  |
| `confirm.task.write.mark.removed`<br>`task.write.mark.removed` | The file began with a byte order mark, which some editors write, and now it does not. It was not part of the text, and is not drawn here. | Il file cominciava con un segno che alcuni programmi scrivono, il byte order mark, e adesso non più. Non faceva parte del testo, e qui non è disegnato. |  |
| `confirm.task.write.mark.there`<br>`task.write.mark.there` | The file begins with a byte order mark, which some editors write. It is not part of the text, stays as it is, and is not drawn here. | Il file comincia con un segno che alcuni programmi scrivono, il byte order mark. Non fa parte del testo, resta com’è, e qui non è disegnato. |  |
| `confirm.task.write.what.state.none` | State: nothing any more, before it was “{before}” | Stato: più nulla, prima era «{before}» |  |
| `confirm.task.write.what.state.over` | State, characters: {count}. It takes the place of a text with {old}, which is on the page | Stato, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.what.status.set` | Status in the Project: from “{before}” to “{after}” | Stato nel Project: da «{before}» a «{after}» |  |
| `confirm.task.write.what.status.none` | Status in the Project: nothing any more, before it was “{before}” | Stato nel Project: più nulla, prima era «{before}» |  |
| `confirm.task.write.what.status.empty` | Status in the Project: left empty | Stato nel Project: resta senza contenuto |  |
| `confirm.task.write.what.status.over` | Status in the Project, characters: {count}. It takes the place of a text with {old}, which is on the page | Stato nel Project, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.what.title.none` | Title: nothing any more, before it was “{before}” | Titolo: più nulla, prima era «{before}» |  |
| `confirm.task.write.what.title.over` | Title, characters: {count}. It takes the place of a text with {old}, which is on the page | Titolo, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.what.text.none` | Text: nothing any more, before it was “{before}” | Testo: più nulla, prima era «{before}» |  |
| `confirm.task.write.what.text.over` | Text, characters: {count}. It takes the place of a text with {old}, which is on the page | Testo, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.what.comment.set` | New comment: from “{before}” to “{after}” | Nuovo commento: da «{before}» a «{after}» |  |
| `confirm.task.write.what.comment.none` | New comment: nothing any more, before it was “{before}” | Nuovo commento: più nulla, prima era «{before}» |  |
| `confirm.task.write.what.comment.over` | New comment, characters: {count}. It takes the place of a text with {old}, which is on the page | Nuovo commento, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.what.issue.set`<br>`confirm.task.write.what.create.set` | New task: from “{before}” to “{after}” | Nuova attività: da «{before}» a «{after}» |  |
| `confirm.task.write.what.issue.none`<br>`confirm.task.write.what.create.none` | New task: nothing any more, before it was “{before}” | Nuova attività: più nulla, prima era «{before}» |  |
| `confirm.task.write.what.issue.over`<br>`confirm.task.write.what.create.over` | New task, characters: {count}. It takes the place of a text with {old}, which is on the page | Nuova attività, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.what.project.set` | Added to the Project: from “{before}” to “{after}” | Aggiunta al Project: da «{before}» a «{after}» |  |
| `confirm.task.write.what.project.none` | Added to the Project: nothing any more, before it was “{before}” | Aggiunta al Project: più nulla, prima era «{before}» |  |
| `confirm.task.write.what.project.empty` | Added to the Project: left empty | Aggiunta al Project: resta senza contenuto |  |
| `confirm.task.write.what.project.over` | Added to the Project, characters: {count}. It takes the place of a text with {old}, which is on the page | Aggiunta al Project, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.what.branch.set` | New branch, at the commit: from “{before}” to “{after}” | Nuovo ramo, sul commit: da «{before}» a «{after}» |  |
| `confirm.task.write.what.branch.none` | New branch, at the commit: nothing any more, before it was “{before}” | Nuovo ramo, sul commit: più nulla, prima era «{before}» |  |
| `confirm.task.write.what.branch.empty` | New branch, at the commit: left empty | Nuovo ramo, sul commit: resta senza contenuto |  |
| `confirm.task.write.what.branch.long` | New branch, at the commit, characters: {count} | Nuovo ramo, sul commit, caratteri: {count} |  |
| `confirm.task.write.what.branch.over` | New branch, at the commit, characters: {count}. It takes the place of a text with {old}, which is on the page | Nuovo ramo, sul commit, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.what.commit.set` | The branch goes to the commit: from “{before}” to “{after}” | Il ramo passa al commit: da «{before}» a «{after}» |  |
| `confirm.task.write.what.commit.new` | The branch goes to the commit: “{after}” | Il ramo passa al commit: «{after}» |  |
| `confirm.task.write.what.commit.none` | The branch goes to the commit: nothing any more, before it was “{before}” | Il ramo passa al commit: più nulla, prima era «{before}» |  |
| `confirm.task.write.what.commit.empty` | The branch goes to the commit: left empty | Il ramo passa al commit: resta senza contenuto |  |
| `confirm.task.write.what.commit.long` | The branch goes to the commit, characters: {count} | Il ramo passa al commit, caratteri: {count} |  |
| `confirm.task.write.what.commit.over` | The branch goes to the commit, characters: {count}. It takes the place of a text with {old}, which is on the page | Il ramo passa al commit, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.what.assignees.set` | People who have it: from {before} to {after} | Persone che l’hanno: da {before} a {after} |  |
| `confirm.task.write.what.assignees.none` | People who have it: nothing any more, before it was {before} | Persone che l’hanno: più nulla, prima era {before} |  |
| `confirm.task.write.what.assignees.empty` | People who have it: left empty | Persone che l’hanno: resta senza contenuto |  |
| `confirm.task.write.what.assignees.long` | People who have it, characters: {count} | Persone che l’hanno, caratteri: {count} |  |
| `confirm.task.write.what.assignees.over` | People who have it, characters: {count}. It takes the place of a text with {old}, which is on the page | Persone che l’hanno, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.what.labels.none` | Labels: nothing any more, before it was {before} | Etichette: più nulla, prima era {before} |  |
| `confirm.task.write.what.labels.over` | Labels, characters: {count}. It takes the place of a text with {old}, which is on the page | Etichette, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.more.text.set` | With the text: from “{before}” to “{after}” | Con il testo: da «{before}» a «{after}» |  |
| `confirm.task.write.more.text.none` | With the text: nothing any more, before it was “{before}” | Con il testo: più nulla, prima era «{before}» |  |
| `confirm.task.write.more.text.empty` | With the text: left empty | Con il testo: resta senza contenuto |  |
| `confirm.task.write.more.text.over` | With the text, characters: {count}. It takes the place of a text with {old}, which is on the page | Con il testo, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.more.kind.set` | With the type: from “{before}” to “{after}” | Con il tipo: da «{before}» a «{after}» |  |
| `confirm.task.write.more.kind.none` | With the type: nothing any more, before it was “{before}” | Con il tipo: più nulla, prima era «{before}» |  |
| `confirm.task.write.more.kind.empty` | With the type: left empty | Con il tipo: resta senza contenuto |  |
| `confirm.task.write.more.kind.over` | With the type, characters: {count}. It takes the place of a text with {old}, which is on the page | Con il tipo, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.more.assignee.set` | Given to: from “{before}” to “{after}” | Data a: da «{before}» a «{after}» |  |
| `confirm.task.write.more.assignee.none` | Given to: nothing any more, before it was “{before}” | Data a: più nulla, prima era «{before}» |  |
| `confirm.task.write.more.assignee.over` | Given to, characters: {count}. It takes the place of a text with {old}, which is on the page | Data a, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.more.message.none` | Message: nothing any more, before it was “{before}” | Messaggio: più nulla, prima era «{before}» |  |
| `confirm.task.write.more.message.over` | Message, characters: {count}. It takes the place of a text with {old}, which is on the page | Messaggio, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.more.author.none` | Author: nothing any more, before it was “{before}” | Autore: più nulla, prima era «{before}» |  |
| `confirm.task.write.more.author.over` | Author, characters: {count}. It takes the place of a text with {old}, which is on the page | Autore, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.more.commits.set` | Number of commits: from “{before}” to “{after}” | Numero di commit: da «{before}» a «{after}» |  |
| `confirm.task.write.more.commits.none` | Number of commits: nothing any more, before it was “{before}” | Numero di commit: più nulla, prima era «{before}» |  |
| `confirm.task.write.more.commits.empty` | Number of commits: left empty | Numero di commit: resta senza contenuto |  |
| `confirm.task.write.more.commits.over` | Number of commits, characters: {count}. It takes the place of a text with {old}, which is on the page | Numero di commit, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.more.files.set` | Changed lines: from “{before}” to “{after}” | Righe cambiate: da «{before}» a «{after}» |  |
| `confirm.task.write.more.files.none` | Changed lines: nothing any more, before it was “{before}” | Righe cambiate: più nulla, prima era «{before}» |  |
| `confirm.task.write.more.files.over` | Changed lines, characters: {count}. It takes the place of a text with {old}, which is on the page | Righe cambiate, caratteri: {count}. Prende il posto di un testo che ne ha {old}, e che è sulla pagina |  |
| `confirm.task.write.title.state` | Change the state of a task? | Cambiare lo stato di un’attività? |  |
| `confirm.task.write.title.assignee` | Change who has a task? | Cambiare chi ha un’attività? |  |
| `confirm.task.write.title.create` | Create a task? | Creare un’attività? |  |
| `confirm.task.write.title.comment` | Add a comment to a task? | Aggiungere un commento a un’attività? |  |
| `confirm.task.write.title.fields` | Change what a task says? | Cambiare quello che dice un’attività? |  |
| `confirm.task.write.title.close` | Close a task? | Chiudere un’attività? |  |
| `confirm.task.write.title.branch` | Create a branch? | Creare un ramo? |  |
| `confirm.task.write.title.commit` | Send a commit to a branch? | Mandare un commit su un ramo? |  |
| `confirm.task.write.rest` | Parts of this change that are done already: {done}. This is the rest. | Parti di questa modifica già fatte: {done}. Questo è il resto. |  |
| `confirm.task.write.first-rule` | The group lets this go without asking. After this yes the app does it by itself in this project, and tells you each time. | Il gruppo lascia che questo vada senza chiedere. Dopo questo sì l’app lo fa da sola in questo progetto, e te lo dice ogni volta. |  |
| `confirm.task.write.hidden` | It has characters that are not seen. They are drawn as a mark here. | Contiene caratteri che non si vedono. Qui sono disegnati con un segno. |  |
| `confirm.task.write.cut` | Lines that do not fit here: {count}. The page has all of them. | Righe che qui non ci stanno: {count}. Sulla pagina ci sono tutte. |  |
| `confirm.task.write.let-go` | Stop waiting for {platform}? | Non aspettare più {platform}? |  |
| `confirm.task.write.let-go.candidates` | It may be one of these, or they are others with the same look: {numbers}. For a comment it is the number at the end of its link. | Può essere uno di questi, oppure sono altri che gli somigliano: {numbers}. Per un commento è il numero alla fine del suo link. |  |
| `confirm.task.write.let-go.some-candidates` | It may be one of these, and there may be more: {numbers}. For a comment it is the number at the end of its link. | Può essere uno di questi, e possono essercene altri: {numbers}. Per un commento è il numero alla fine del suo link. |  |
| `confirm.task.write.let-go.time` | The clock of this computer was ahead when this was sent, so the app cannot tell when that was. If it was a few minutes ago, it may still arrive. | L’orologio di questo computer era avanti quando questo è stato inviato, quindi l’app non sa dire quando è successo. Se è stato pochi minuti fa, può ancora arrivare. |  |
| `confirm.task.write.let-go.program` | A program with the number of the one that sent this is still there. It may be another program by now, or it may still be sending. | C’è ancora un programma con il numero di quello che ha inviato questo. Può essere ormai un altro programma, oppure può ancora inviare. |  |
| `confirm.task.write.let-go.explain` | The app does not know whether this was written. Look on {platform} first. After this the app forgets it and can write again: what you ask for a second time may then be there twice. | L’app non sa se questo è stato scritto. Prima guarda su {platform}. Dopo, l’app lo dimentica e può scrivere di nuovo: quello che chiedi una seconda volta può quindi esserci due volte. |  |
| `confirm.task.write.let-go.list` | Put aside the list of the writes? | Mettere da parte l’elenco delle scritture? |  |
| `confirm.task.write.let-go.list.explain` | The app cannot read the list of what it was writing. Look on the platform whether something is half done. After this the app begins a new list and can write again. | L’app non riesce a leggere l’elenco di quello che stava scrivendo. Guarda sulla piattaforma se qualcosa è rimasto a metà. Dopo, l’app comincia un elenco nuovo e può scrivere di nuovo. |  |
| `confirm.task.write.it-is-this` | Is number {number} the one that you sent? | È la numero {number} quella che hai mandato? | 2 |
| `confirm.task.write.it-is-this.explain` | The app cannot prove it. After this it takes it for yours, and the history says that you said so. Nothing is sent to {platform}. | L’app non può provarlo. Dopo questo la considera tua, e la storia dice che l’hai detto tu. Non parte nulla verso {platform}. | 2 |
| `confirm.task.write.it-is-this.not-whole` | Some lines about what was written before cannot be read. This one may be of an earlier write. | Alcune righe su ciò che è stato scritto prima non si leggono. Questa può essere di una scrittura precedente. | 2 |
| `task.write.reason.no-network` | No answer came from the platform. | Dalla piattaforma non è arrivata risposta. |  |
| `task.write.reason.not-signed-in` | Nobody is signed in to the program of the platform. | Nel programma della piattaforma nessuno ha fatto l’accesso. |  |
| `task.write.reason.no-right` | This account may not do it. | Questo account non può farlo. |  |
| `task.write.reason.not-found-or-no-right` | It is not there, or this account may not see it. | Non c’è, o questo account non può vederlo. |  |
| `task.write.reason.too-many-requests` | The platform had too many requests. Try again later. | La piattaforma ha avuto troppe richieste. Riprova più tardi. |  |
| `task.write.reason.unexpected-answer` | The answer was not one that the app knows. | La risposta non è una di quelle che l’app conosce. |  |
| `task.write.reason.stopped` | It was stopped before it was sent. | È stato fermato prima dell’invio. |  |
| `task.write.reason.too-large` | It is too large for the app. | È troppo grande per l’app. |  |
| `task.write.reason.program-missing` | The program of the platform is not on this computer. | Il programma della piattaforma non è su questo computer. |  |
| `task.write.reason.already-so` | It is already so. There is nothing to write. | È già così. Non c’è nulla da scrivere. |  |
| `task.write.reason.changed` | Something changed in the meantime. | Nel frattempo qualcosa è cambiato. |  |
| `task.write.reason.not-allowed` | This cannot be written. | Questo non si può scrivere. |  |
| `task.write.detail.address-rewritten` | The settings of git on this computer send this address elsewhere. | Le impostazioni di git di questo computer mandano questo indirizzo altrove. |  |
| `task.write.detail.archived` | The project is archived on the platform, and can only be read. | Sulla piattaforma il progetto è archiviato, e si può solo leggere. |  |
| `task.write.detail.bad-change` | The change is not one that the app can make. | La modifica non è una di quelle che l’app sa fare. |  |
| `task.write.detail.branch-in-use` | Somebody is working on this branch in a folder of this computer. | Qualcuno sta lavorando su questo ramo in una cartella di questo computer. |  |
| `task.write.detail.branch-is-there` | A branch with this name is there already. | Un ramo con questo nome c’è già. |  |
| `task.write.detail.branch-moved` | The branch is no longer where it was. | Il ramo non è più dov’era. |  |
| `task.write.detail.by-anybody` | It is as you asked. It may have been done by somebody else. | È come hai chiesto. Può averlo fatto un’altra persona. |  |
| `task.write.detail.cannot-be-assigned` | One of these people cannot be given tasks here. | A una di queste persone qui non si possono dare attività. |  |
| `task.write.detail.changed-by-another` | Somebody changed it in the meantime. Read it again. | Nel frattempo qualcuno l’ha cambiato. Leggi di nuovo. |  |
| `task.write.detail.changed-since` | It was touched after the attempt, so the app cannot tell what happened. | È stato toccato dopo il tentativo, quindi l’app non può dire che cosa è successo. |  |
| `task.write.detail.claude-silent` | Claude Code did not say which plugins are on this computer. | Claude Code non ha detto quali plugin ci sono su questo computer. |  |
| `task.write.detail.clocks-differ` | The clock of this computer and that of the platform are too far apart. | L’orologio di questo computer e quello della piattaforma sono troppo distanti. |  |
| `task.write.detail.default-branch` | The app never writes on the main branch this way. | L’app non scrive mai in questo modo sul ramo principale. |  |
| `task.write.detail.did-not-happen` | It did not arrive. You can ask for it again. | Non è arrivato. Puoi chiederlo di nuovo. |  |
| `task.write.detail.git-refused` | git could not do it. | git non è riuscito a farlo. |  |
| `task.write.detail.key-not-found` | There is no key under the name that you gave, or the place where the system keeps it is locked. | Con il nome che hai dato non c’è nessuna chiave, oppure il posto dove il sistema la tiene è bloccato. |  |
| `task.write.detail.key-refused` | Jira does not accept the key with this email. It may have expired. | Jira non accetta la chiave con questa email. Può essere scaduta. |  |
| `task.write.detail.leads-elsewhere` | That step now leads to another state. | Adesso quel passaggio porta a un altro stato. |  |
| `task.write.detail.list-may-lag` | The new task is not in the list, and that proves nothing. Look on the platform. | La nuova attività non è nell’elenco, e questo non prova nulla. Guarda sulla piattaforma. |  |
| `task.write.detail.list-not-read` | The list of the writes that are not over cannot be read. | L’elenco delle scritture non finite non si può leggere. |  |
| `task.write.detail.may-be-ours` | This account made something that may be this one, or another one that looks the same. Look on the platform. | Questo account ha creato qualcosa che può essere questo, oppure un altro che gli somiglia. Guarda sulla piattaforma. |  |
| `task.write.detail.moved` | It has another place or another name on the platform now. | Sulla piattaforma adesso ha un altro posto o un altro nome. |  |
| `task.write.detail.needs-fields` | The platform asks for something more for this step. Do it there. | Per questo passaggio la piattaforma chiede qualcosa in più. Fallo là. |  |
| `task.write.detail.needs-push` | It takes the right to write in the code of the project. | Serve il diritto di scrivere nel codice del progetto. |  |
| `task.write.detail.needs-signature` | The project wants signed commits, and those of the app are not signed. | Il progetto vuole commit firmati, e quelli dell’app non lo sono. |  |
| `task.write.detail.needs-triage` | It takes the right to sort the tasks of the project. | Serve il diritto di ordinare le attività del progetto. |  |
| `task.write.detail.never-by-rule` | A rule may never do this: a person has to press. | Una regola non può mai farlo: deve premere una persona. |  |
| `task.write.detail.no-answer` | It may have arrived all the same. | Può essere arrivato lo stesso. |  |
| `task.write.detail.no-answer-yet` | The app stopped while it was waiting for the answer. | L’app si è fermata mentre aspettava la risposta. |  |
| `task.write.detail.no-commit` | The platform does not have this commit. | La piattaforma non ha questo commit. |  |
| `task.write.detail.no-issues` | This project keeps no tasks on the platform. | Questo progetto non tiene attività sulla piattaforma. |  |
| `task.write.detail.no-key-name` | The app does not know under which name you keep your key for this site. | L’app non sa con quale nome tieni la tua chiave per questo sito. |  |
| `task.write.detail.no-kind` | The project does not have this type of task, or has switched it off. | Il progetto non ha questo tipo di attività, oppure l’ha spento. |  |
| `task.write.detail.no-label` | One of these labels is not there. Create it on the platform first. | Una di queste etichette non c’è. Prima creala sulla piattaforma. |  |
| `task.write.detail.no-repository` | The open folder is not a repository that git can read. | La cartella aperta non è un repository che git sa leggere. |  |
| `task.write.detail.no-rule` | There is no rule that is about this. | Non c’è una regola che riguardi questo. |  |
| `task.write.detail.no-status` | The Project does not have this status, or has it twice. | Il Project non ha questo stato, o lo ha due volte. |  |
| `task.write.detail.node-missing` | Node.js is not on this computer, or is too old to run the program. | Su questo computer Node.js non c’è, o è troppo vecchio per far partire il programma. |  |
| `task.write.detail.not-a-file` | A link or a folder is where the file should go. | Dove deve andare il file c’è un collegamento o una cartella. |  |
| `task.write.detail.not-after` | The new commit does not come after the one that is there. | Il nuovo commit non viene dopo quello che c’è. |  |
| `task.write.detail.not-an-issue` | This number is of a pull request. | Questo numero è di una pull request. |  |
| `task.write.detail.not-kept` | The app could not save what it was doing on this computer. | L’app non è riuscita a salvare su questo computer quello che faceva. |  |
| `task.write.detail.not-of-the-task` | The name of the branch does not have the key of the task. | Il nome del ramo non ha la chiave dell’attività. |  |
| `task.write.detail.not-offered` | The platform does not allow this change of state now. The app does not try another one. | La piattaforma adesso non permette questo cambio di stato. L’app non ne prova un altro. |  |
| `task.write.detail.not-one-commit` | There is more than one commit to send, or it joins two branches. The app sends one at a time, so that you see all of it. | C’è più di un commit da mandare, oppure il commit unisce due rami. L’app ne manda uno alla volta, così lo vedi tutto. |  |
| `task.write.detail.not-seen` | It is not there now, and that proves nothing: it may have been there. Look on the platform. | Adesso non c’è, e questo non prova nulla: può esserci stato. Guarda sulla piattaforma. |  |
| `task.write.detail.not-there` | This write is no longer on the list. | Questa scrittura non è più nell’elenco. |  |
| `task.write.detail.one-at-a-time` | Another write for this task, or for the same thing on the platform, is going on. | È in corso un’altra scrittura per questa attività, o per la stessa cosa sulla piattaforma. |  |
| `task.write.detail.one-is-unknown` | Nobody knows yet how an earlier write for this task, or for the same thing on the platform, ended. Look at that one first. | Di una scrittura precedente, per questa attività o per la stessa cosa sulla piattaforma, non si sa ancora come è finita. Prima guarda quella. |  |
| `task.write.detail.other-account` | Another account is signed in now. | Adesso l’accesso è di un altro account. |  |
| `task.write.detail.other-item` | This line of the Project is of another task. | Questa riga del Project è di un’altra attività. |  |
| `task.write.detail.other-site` | The key is of another site. | La chiave è di un altro sito. |  |
| `task.write.detail.platform-refused` | The platform refused it. | La piattaforma ha detto di no. |  |
| `task.write.detail.plugin-missing` | The plugin of {product} that reads Jira is not on this computer, or is switched off. | Il plugin di {product} che legge Jira non è su questo computer, o è spento. |  |
| `task.write.detail.program-error` | The program of the platform failed. | Il programma della piattaforma non ha funzionato. |  |
| `task.write.detail.project-closed` | The Project is closed. | Il Project è chiuso. |  |
| `task.write.detail.project-scope` | This sign-in may not write in the Project. | Con questo accesso non si può scrivere nel Project. |  |
| `task.write.detail.read-back-differs` | What is there now is not what was sent. | Quello che c’è adesso non è quello che è stato inviato. |  |
| `task.write.detail.same-files` | The files are already like this. | I file sono già così. |  |
| `task.write.detail.still-running` | The program that sends it is still running. | Il programma che lo invia è ancora in funzione. |  |
| `task.write.detail.store-not-read` | The place where the system keeps the keys could not be read. | Non si è potuto leggere il posto dove il sistema tiene le chiavi. |  |
| `task.write.detail.time-not-known` | The clock of this computer was ahead when this was sent, so the app cannot tell whether it may still arrive. Look on the platform. | L’orologio di questo computer era avanti quando questo è stato inviato, quindi l’app non sa se può ancora arrivare. Guarda sulla piattaforma. |  |
| `task.write.detail.too-early` | It may still arrive. Look again in a few minutes. | Può ancora arrivare. Guarda di nuovo tra qualche minuto. |  |
| `task.write.detail.too-late` | Too much time went by before it could be sent. | È passato troppo tempo prima di poterlo inviare. |  |
| `task.write.detail.too-many` | There are too many that may be this one to look through. Look on the platform. | Quelli che possono essere questo sono troppi per guardarli tutti. Guarda sulla piattaforma. |  |
| `task.write.history-not-read` | Some lines about what was written before cannot be read. What is named here may be of an earlier write. | Alcune righe su quello che è stato scritto prima non si leggono. Quello che è nominato qui può essere di una scrittura precedente. |  |

## E-13 and E-14, the analysis: reading and correcting

| Key | English | Italian | Answer |
|---|---|---|---|
| `analysis.reading` | Reading the analysis. | Leggo l’analisi. |  |
| `analysis.failed` | The analysis cannot be read | L’analisi non si riesce a leggere |  |
| `analysis.not-said` | The document does not say it | Il documento non lo dice |  |
| `analysis.absent.here` | No analysis is known on this computer | Su questo computer non risulta nessuna analisi |  |
| `analysis.absent.word` | Nothing here | Qui non c’è nulla |  |
| `analysis.absent.explain` | The app reads it from the branch of the task, or from the main branch after the merge. This is the branch, and the file has one of these two names, in English or in Italian: | L’app la legge dal ramo dell’attività, o dal ramo principale dopo l’unione. Questo è il ramo, e il file ha uno di questi due nomi, in inglese o in italiano: |  |
| `analysis.orphan` | There are corrections of yours for an analysis that is no longer here. They are still on this computer. | Ci sono tue correzioni a un’analisi che non c’è più. Sono ancora su questo computer. |  |
| `analysis.state.no-repository` | This folder is not a git repository, and an analysis is a file with its versions in git. | Questa cartella non è un repository git, e un’analisi è un file con le sue versioni in git. |  |
| `analysis.state.no-git` | git was not found on this computer, and the app reads the analysis with it. | git non è su questo computer, e l’app legge l’analisi con git. |  |
| `analysis.state.git-silent` | git did not answer in time, so nobody knows whether there is an analysis. Read it again. | git non ha risposto in tempo, quindi non si sa se c’è un’analisi. Leggila di nuovo. |  |
| `analysis.state.two-languages` | There are two files, one in English and one in Italian. The app does not choose between them: leave one of the two on the branch. | Ci sono due file, uno in inglese e uno in italiano. L’app non sceglie tra i due: lasciane uno solo sul ramo. |  |
| `analysis.state.other-name` | The name of the file has other letters, such as a capital one. It must be analysis.md or analisi.md. | Il nome del file ha altre lettere, per esempio una maiuscola. Deve essere analysis.md o analisi.md. |  |
| `analysis.state.not-a-file` | In the place of the file there is a link to another one. The app does not follow it. | Al posto del file c’è un collegamento a un altro. L’app non lo segue. |  |
| `analysis.state.too-large` | The file is larger than one megabyte. | Il file supera un megabyte. |  |
| `analysis.state.not-utf8` | The file is not a text that the app can read (UTF-8). | Il file non è un testo che l’app sa leggere (UTF-8). |  |
| `analysis.state.history-not-read` | A part of its history is not on this computer, so nobody knows which version this is. Fetch the whole history with git, then read it again. | Una parte della sua storia non è su questo computer, quindi nessuno sa quale versione è. Scarica tutta la storia con git, poi rileggila. |  |
| `analysis.state.unnamed` | git did not give an answer that the app knows. | git non ha dato una risposta che l’app conosce. |  |
| `analysis.missing` | Something is missing in this analysis, so nobody can approve it. | In questa analisi manca qualcosa, quindi nessuno può approvarla. |  |
| `analysis.gap.section-twice` | The part “{which}” is there twice. | La parte «{which}» c’è due volte. |  |
| `analysis.gap.no-number` | A condition has no number: it is in row {which}. | Una condizione non ha un numero: è nella riga {which}. |  |
| `analysis.gap.number-twice` | Two conditions have the number {which}. | Due condizioni hanno il numero {which}. |  |
| `analysis.gap.number-moved` | The number {which} was of another condition in an earlier version. | In una versione precedente il numero {which} era di un’altra condizione. |  |
| `analysis.is.old` | Not the last version | Non è l’ultima versione |  |
| `analysis.is.not-measured` | Not known if it is whole | Non noto se è intera |  |
| `analysis.open` | Questions without an answer: {count}. Until they have one, nobody can approve. | Domande senza risposta: {count}. Finché non ce l’hanno, nessuno può approvare. |  |
| `analysis.touches.none` | The table that says it is missing, or is not in its form: all {count} answers are not known, {unknown} of {count}. | La tabella che lo dice manca, o non è nella sua forma: tutte le {count} risposte non sono note, {unknown} su {count}. |  |
| `analysis.touches.count` | Answers not known: {unknown} of {count}. | Risposte non note: {unknown} su {count}. |  |
| `analysis.touches.doubts` | There is an answer, but it cannot be relied on, for: {areas}. | La risposta c’è, ma non ci si può fidare, per: {areas}. |  |
| `analysis.version.not-read` | This version cannot be read | Questa versione non si riesce a leggere |  |
| `analysis.empty.explain` | Perhaps a save was interrupted. The earlier versions can still be read above. | Forse un salvataggio si è interrotto. Le versioni precedenti si leggono ancora, qui sopra. |  |
| `analysis.plain` | This is the text as it is written in the file | Questo è il testo com’è scritto nel file |  |
| `analysis.plain.heavy` | There is too much of it to be laid out. | È troppo per essere impaginato. |  |
| `analysis.plain.not-shown-whole` | The app cannot lay it out and be certain that every word is shown. | L’app non riesce a impaginarlo con la certezza di mostrare ogni parola. |  |
| `analysis.plain.unnamed` | The app could not lay it out. | L’app non è riuscita a impaginarlo. |  |
| `analysis.no-heading` | That title is not in this document. | Quel titolo non è in questo documento. |  |
| `analysis.apart` | The branch on this computer and the one of the platform have parted: each has a version that the other does not. Join them with git, then read again. | Il ramo su questo computer e quello della piattaforma si sono divisi: ognuno ha una versione che l’altro non ha. Uniscili con git, poi rileggi. |  |
| `analysis.correct.not-here` | A text that is not laid out cannot be corrected here. | Un testo che non è impaginato non si corregge qui. |  |
| `analysis.draft.there` | You have corrections that are not in a version yet. | Hai correzioni che non sono ancora in una versione. |  |
| `analysis.only-here` | This task is only on this computer, and so is its analysis. It is never sent. | Questa attività è solo su questo computer, e così la sua analisi. Non viene mai mandata. |  |
| `analysis.as-of` | The platform as git fetched it last, on {at}. The app does not fetch by itself. | La piattaforma com’era quando git ha scaricato l’ultima volta, il {at}. L’app non scarica da sola. |  |
| `analysis.as-of.not-known` | The platform as git fetched it last. It is not known when that was. The app does not fetch by itself. | La piattaforma com’era quando git ha scaricato l’ultima volta. Non si sa quando. L’app non scarica da sola. |  |
| `analysis.unsent` | Saved here, and not seen by the others yet: {count} | Salvate qui, e non ancora viste dagli altri: {count} |  |
| `analysis.unsent.explain` | Each is a version of the analysis, or an answer to it. They are sent one at a time, and you see each one first. | Ognuna è una versione dell’analisi, o una risposta. Si mandano una alla volta, e prima vedi ognuna. |  |
| `analysis.send.where` | In {place}, with the account {account}. | In {place}, con l’account {account}. |  |
| `analysis.send.left` | Versions to send after this one: {left}. | Versioni da mandare dopo questa: {left}. |  |
| `analysis.send.last` | This is the only one to send. Versions left after it: {left}. | È l’unica da mandare. Versioni che restano dopo: {left}. |  |
| `analysis.sent.done` | Sent. The platform shows this version. | Mandata. La piattaforma mostra questa versione. |  |
| `analysis.sent.refused` | The platform refused it. The version is still on this computer, and the others do not see it. | La piattaforma l’ha rifiutata. La versione è ancora su questo computer, e gli altri non la vedono. |  |
| `analysis.sent.not-sent` | It was not sent. The version is still on this computer, and the others do not see it. | Non è stata mandata. La versione è ancora su questo computer, e gli altri non la vedono. |  |
| `analysis.sent.unknown` | Nobody knows whether it arrived. Look at the branch on the platform before you send anything else. | Nessuno sa se è arrivata. Guarda il ramo sulla piattaforma prima di mandare altro. |  |
| `analysis.preparing` | Reading what is on the platform. | Leggo che cosa c’è sulla piattaforma. |  |
| `analysis.sending` | Sending the version. | Mando la versione. |  |
| `analysis.opening` | Opening the text to correct. | Apro il testo da correggere. |  |
| `analysis.saving` | Saving. | Salvo. |  |
| `analysis.correcting.explain` | Choose a paragraph and change it. Everything is saved by itself on this computer, and only you see it until you make a version of it. | Scegli un paragrafo e cambialo. Tutto si salva da solo su questo computer, e lo vedi solo tu finché non ne fai una versione. |  |
| `analysis.restored` | Everything is as you left it. Last saved: {at}. | Tutto è come l’avevi lasciato. Ultimo salvataggio: {at}. |  |
| `analysis.damaged` | The file with your earlier corrections is damaged and was put aside. You begin again from the last version. | Il file con le tue correzioni di prima è rovinato ed è stato messo da parte. Ricominci dall’ultima versione. |  |
| `analysis.table` | A table is not corrected here, but in the file. | Una tabella non si corregge qui, ma nel file. |  |
| `analysis.by.not-known` | Who wrote it is not known | Chi l’ha scritto non è noto |  |
| `analysis.piece.hint` | It is shown as it is written in the file, with its signs. | È mostrato com’è scritto nel file, con i suoi segni. |  |
| `analysis.changes.show` | See what you changed here | Vedi che cosa hai cambiato qui |  |
| `analysis.back.name` | Put this part back: {title} | Rimetti questa parte com’era: {title} |  |
| `analysis.lost` | What you are writing is not being saved. | Quello che stai scrivendo non si sta salvando. |  |
| `analysis.lost.explain` | It is only in this window: do not close it. You can select it in the field and copy it. | È solo in questa finestra: non chiuderla. Puoi selezionarlo nel campo e copiarlo. |  |
| `analysis.moved` | While you were writing, {by} saved version {number}, {at}. | Mentre scrivevi, {by} ha salvato la versione {number}, {at}. |  |
| `analysis.moved.safe` | You did not touch the same parts: your text and theirs both stay. | Non avete toccato le stesse parti: il tuo testo e il suo restano tutti e due. |  |
| `analysis.moved.both` | Some parts were changed by both of you. Neither text is lost: choose which one stays, for each. | Alcune parti le avete cambiate tutti e due. Nessuno dei due testi va perso: scegli quale resta, per ognuna. |  |
| `analysis.moved.gone` | The analysis you began from is no longer here. Your text is still on this computer, but it cannot become a version. | L’analisi da cui eri partito non c’è più. Il tuo testo è ancora su questo computer, ma non può diventare una versione. |  |
| `analysis.moved.other-language` | Meanwhile the analysis is in the other language. Your text is still on this computer, but it cannot become a version of that one. | Nel frattempo l’analisi è nell’altra lingua. Il tuo testo è ancora su questo computer, ma non può diventare una sua versione. |  |
| `analysis.moved.not-read` | The analysis on the branch cannot be read now. Your text is on this computer. It can become a version when the analysis can be read again. | Ora l’analisi sul suo ramo non si legge. Il tuo testo è su questo computer. Potrà diventare una versione quando l’analisi si leggerà di nuovo. |  |
| `analysis.moved.choose` | Which one stays? | Quale resta? |  |
| `analysis.joined` | Your corrections now go on from the last version. | Ora le tue correzioni partono dall’ultima versione. |  |
| `analysis.moved.again` | Another version arrived after you chose. Nothing was joined: look at the two texts again. | Dopo la tua scelta è arrivata un’altra versione. Non è stato unito nulla: guarda di nuovo i due testi. |  |
| `analysis.ending.count` | Parts that you changed: {count}. | Parti che hai cambiato: {count}. |  |
| `analysis.draft.none` | There is nothing of yours to save yet. | Non c’è ancora nulla di tuo da salvare. |  |
| `analysis.save.explain` | The version is a commit on the branch of the task, on this computer. The files that you have open do not change, and nothing is sent. | La versione è un commit sul ramo dell’attività, su questo computer. I file che hai aperti non cambiano, e non parte nulla. |  |
| `analysis.save.moved` | First go on from the version that arrived meanwhile. | Prima continua dalla versione arrivata nel frattempo. |  |
| `analysis.refused.number-moved` | These numbers were of another condition: {numbers}. A condition keeps its number for ever, and a new one takes a new number. | Questi numeri erano di un’altra condizione: {numbers}. Una condizione tiene il suo numero per sempre, e una nuova prende un numero nuovo. |  |
| `analysis.refused.other-version` | Somebody saved another version in the meantime. Go back to the document and open your corrections again. | Nel frattempo qualcuno ha salvato un’altra versione. Torna al documento e riapri le tue correzioni. |  |
| `analysis.refused.apart` | The branch on this computer and the one of the platform have parted. Join them with git first. | Il ramo su questo computer e quello della piattaforma si sono divisi. Prima uniscili con git. |  |
| `analysis.refused.branch-moved` | The branch moved while it was being saved. Try again. | Il ramo si è mosso mentre si salvava. Riprova. |  |
| `analysis.refused.same-files` | The last version has the same text already. | L’ultima versione ha già lo stesso testo. |  |
| `analysis.refused.no-main-branch` | git does not know the main branch of the platform here. This command tells it: git remote set-head origin --auto | Qui git non conosce il ramo principale della piattaforma. Glielo dice questo comando: git remote set-head origin --auto |  |
| `analysis.refused.no-commit` | This repository has no commit yet. | Questo repository non ha ancora nessun commit. |  |
| `analysis.refused.unnamed` | git could not do it. | git non è riuscito a farlo. |  |
| `confirm.analysis.delete` | Delete this paragraph? | Cancellare questo paragrafo? |  |
| `confirm.analysis.discard` | Throw your corrections away? | Buttare via le tue correzioni? |  |
| `confirm.analysis.discard.what` | They are only on this computer, and cannot be brought back. The versions that are saved stay. | Sono solo su questo computer, e non si recuperano. Le versioni salvate restano. |  |
| `error.task-gone` | The app has no record of this task any more. | L’app non ha più questa attività. |  |
| `error.draft-not-written` | The draft cannot be written on this computer. Perhaps the disk is full or the folder is locked. | La bozza non si scrive su questo computer. Forse il disco è pieno o la cartella è bloccata. |  |
| `error.analysis-unreadable` | The app cannot read this text as an analysis. | L’app non riesce a leggere questo testo come un’analisi. |  |
| `error.analysis-not-there` | The analysis is not there any more. Read it again. | L’analisi non c’è più. Rileggila. |  |
| `error.analysis-not-read` | The analysis cannot be read now. Read it again. | Ora l’analisi non si legge. Leggila di nuovo. |  |
| `error.analysis-changed` | The text changed in the meantime. Go back to the document and open it again. | Nel frattempo il testo è cambiato. Torna al documento e riaprilo. |  |
| `error.analysis-still-typing` | First keep the paragraph that is open, or leave it as it was. | Prima tieni il paragrafo aperto, o lascialo com’era. |  |
| `error.analysis-hidden-signs` | In the text there are characters that nobody sees. Write it again by hand, without pasting it. | Nel testo ci sono caratteri che nessuno vede. Riscrivilo a mano, senza incollarlo. |  |
| `error.analysis-breaks-parts` | With this text another part of the document would change or be hidden. Do not write a title of a part here, and close what you open, such as a block of code. | Con questo testo un’altra parte del documento cambierebbe o sarebbe nascosta. Qui non scrivere il titolo di una parte, e chiudi ciò che apri, come un blocco di codice. |  |
| `error.analysis-no-piece` | This paragraph is not there any more, or is not corrected here. | Questo paragrafo non c’è più, o non si corregge qui. |  |
| `error.analysis-cannot-join` | The two texts cannot be put together here. | I due testi non si possono mettere insieme qui. |  |
| `error.analysis-choose` | Choose which text stays for every part that both changed. | Scegli quale testo resta per ogni parte che avete cambiato tutti e due. |  |
| `error.analysis-no-draft` | There is nothing to save. | Non c’è nulla da salvare. |  |
| `error.analysis-no-author` | git does not know your name on this computer. Set it with: git config --global user.name and git config --global user.email | Su questo computer git non conosce il tuo nome. Dillo con: git config --global user.name e git config --global user.email |  |
| `error.analysis-no-git` | git was not found on this computer. | git non è su questo computer. |  |
| `error.analysis-git-silent` | git did not answer in time. Try again. | git non ha risposto in tempo. Riprova. |  |
| `error.analysis-git-refused` | git could not say who you are on this computer. Its settings may have a mistake. | git non ha saputo dire chi sei su questo computer. Forse c’è un errore nelle sue impostazioni. |  |
| `error.analysis-no-repository` | This folder is not a git repository. | Questa cartella non è un repository git. |  |
| `error.analysis-stays-here` | The analysis of a task that is only on this computer is never sent. | L’analisi di un’attività che è solo su questo computer non viene mai mandata. |  |
| `error.analysis-no-platform` | The delivery file does not say in which repository of the platform this project is. | Il file della consegna non dice in quale repository della piattaforma è questo progetto. |  |
| `error.analysis-apart` | The two branches have parted. Join them with git first. | I due rami si sono divisi. Prima uniscili con git. |  |
| `error.analysis-all-sent` | There is nothing left to send. | Non resta nulla da mandare. |  |

## E-16, approving the analysis

| Key | English | Italian | Answer |
|---|---|---|---|
| `analysisApproval.reading` | Checking the version, who may answer and the answers that are there. | Controllo la versione, chi può rispondere e le risposte che ci sono. |  |
| `analysisApproval.failed` | The answers cannot be read | Le risposte non si riescono a leggere |  |
| `analysisApproval.nothing` | There is no version to approve yet | Non c’è ancora una versione da approvare |  |
| `analysisApproval.nothing.explain` | An answer is always for one version of the analysis. | Una risposta vale sempre per una versione dell’analisi. |  |
| `analysisApproval.unread.explain` | Until they are read, nobody knows whether this analysis is approved, and the app lets no step go on. It takes the network, because the list of who may approve is read from the main branch of the platform each time. | Finché non si leggono, nessuno sa se questa analisi è approvata, e l’app non lascia andare avanti nessun passo. Serve la rete, perché l’elenco di chi può approvare si legge ogni volta dal ramo principale della piattaforma. |  |
| `analysisApproval.not-valid` | Answers in the repository that do not count: {count}. They are of somebody who may not approve, have a time in the future, or are not in their form. | Risposte nel repository che non valgono: {count}. Sono di chi non può approvare, hanno un’ora nel futuro, o non hanno la forma giusta. |  |
| `analysisApproval.not-said` | The document does not say it | Il documento non lo dice |  |
| `analysisApproval.own.was` | Who answered had also written a part of the analysis. | Chi ha risposto aveva anche scritto una parte dell’analisi. |  |
| `analysisApproval.check.parts.all` | Every part is written, and every condition has its proofs. | Ogni parte è scritta, e ogni condizione ha le sue prove. |  |
| `analysisApproval.check.parts.missing` | Things that are missing: {count}. The analysis names them. | Cose che mancano: {count}. L’analisi le nomina. |  |
| `analysisApproval.check.questions.open` | Still open: {count}. | Ancora aperte: {count}. |  |
| `analysisApproval.check.sent` | The others see this version | Gli altri vedono questa versione |  |
| `analysisApproval.check.sent.yes` | It is on the platform, as this computer last saw it. | È sulla piattaforma, per quanto ne sa questo computer. |  |
| `analysisApproval.check.text.press` | Last read {at}. It is read again before the yes, and another text stops it. | Letto l’ultima volta: {at}. Si rilegge prima del sì, e un testo diverso lo ferma. |  |
| `analysisApproval.check.text.old` | As it was {at}. The app does not read it again from this platform before the yes: look there if it may have changed. | È quello letto il {at}. L’app non lo rilegge da questa piattaforma prima del sì: guarda lì, se può essere cambiato. |  |
| `analysisApproval.you.are` | You are {name}, and you are not on the list. | Tu sei {name}, e non sei nell’elenco. |  |
| `analysisApproval.after.start` | The development can be started. The yes does not start it. | Lo sviluppo si può avviare. Il sì non lo avvia da solo. |  |
| `analysisApproval.lets.code` | The analysis says that no code changes, so nobody has to write or run the tests. It says why under “{point}”. | L’analisi dice che il codice non cambia, quindi nessuno deve scrivere o eseguire le prove. Dice perché in «{point}». |  |
| `analysisApproval.lets.customer-data` | The analysis says that no data of customers is touched, so the security check can be left out. It says why under “{point}”. | L’analisi dice che non si toccano dati dei clienti, quindi il controllo di sicurezza può mancare. Dice perché in «{point}». |  |
| `analysisApproval.writes.there` | One new file on the platform, in this branch and this folder, with the version, its fingerprint, your account and the time. The state of the task does not change. | Un file nuovo sulla piattaforma, in questo ramo e in questa cartella, con la versione, la sua impronta, il tuo account e l’ora. Lo stato dell’attività non cambia. |  |
| `analysisApproval.writes.here` | One new file in the repository on this computer, in this branch and this folder, with the version, its fingerprint, your account and the time. | Un file nuovo nel repository di questo computer, in questo ramo e in questa cartella, con la versione, la sua impronta, il tuo account e l’ora. |  |
| `analysisApproval.writes.twice` | The system asks you twice: once for the yes, and once for sending it to the platform. With a no to either, nothing is left. | Il sistema te lo chiede due volte: una per il sì, e una per mandarlo alla piattaforma. Con un no a una delle due non resta nulla. |  |
| `analysisApproval.writes.alone` | It is not sent anywhere. | Non viene mandato da nessuna parte. |  |
| `analysisApproval.ready.own` | You wrote a part of this analysis. You work alone, so you may approve it, and it stays written that it is your own work. | Hai scritto una parte di questa analisi. Lavori da solo, quindi puoi approvarla, e resta scritto che è lavoro tuo. |  |
| `analysisApproval.given.next` | It counts for this text and no other. When the analysis or the text of the task changes, it lapses. | Vale per questo testo e per nessun altro. Se cambia l’analisi o il testo dell’attività, decade. |  |
| `analysisApproval.no` | The answer to version {version} was no | La risposta alla versione {version} è stata no |  |
| `analysisApproval.withdraw.explain` | The app holds every step of this task at once. For the others it counts when it is on the platform. | L’app ferma subito ogni passo di questa attività. Per gli altri vale quando è sulla piattaforma. |  |
| `analysisApproval.withdraw.not-you` | Only who gave this yes can take it back, with the same account. | Può ritirarlo solo chi ha dato questo sì, con lo stesso account. |  |
| `analysisApproval.reason` | Why do you take it back? | Perché lo ritiri? |  |
| `analysisApproval.reason.hint` | One sentence, 200 characters at most. It stays in the repository, where the others read it. | Una frase, al massimo 200 caratteri. Resta nel repository, dove gli altri la leggono. |  |
| `analysisApproval.reason.first` | First write why. | Prima scrivi perché. |  |
| `analysisApproval.waits` | You took the yes back, and the others do not see it yet | Hai ritirato il sì, e gli altri non lo vedono ancora |  |
| `analysisApproval.waits.explain` | On this computer the app lets no step of this task go on, also after a restart. The computers of the others can go on until it is written on the platform. | Su questo computer l’app non lascia andare avanti nessun passo di questa attività, anche dopo un riavvio. I computer degli altri possono andare avanti finché non è scritto sulla piattaforma. |  |
| `analysisApproval.waits.local` | The app lets no step of this task go on, also after a restart. It is not written in the repository yet. | L’app non lascia andare avanti nessun passo di questa attività, anche dopo un riavvio. Nel repository non è ancora scritto. |  |
| `analysisApproval.unknown` | Nobody knows whether the last thing sent for this task arrived | Non si sa se l’ultima cosa mandata per questa attività è arrivata |  |
| `analysisApproval.unknown.explain` | The answer of the platform was lost. The app does not send it again by itself, because it could be there twice. First look. | La risposta della piattaforma si è persa. L’app non la manda di nuovo da sola, perché potrebbe esserci due volte. Prima guarda. |  |
| `analysisApproval.said.waits` | It is held here. The others do not see it yet. | È fermo qui. Gli altri non lo vedono ancora. |  |
| `analysisApproval.said.unknown` | It is not known yet whether it arrived. | Non si sa ancora se è arrivato. |  |
| `analysisApproval.said.refused` | Nothing was written. The page says why. | Non è stato scritto nulla. La pagina dice perché. |  |
| `analysisApproval.stop.analysis-not-read` | The analysis cannot be read. | L’analisi non si riesce a leggere. |  |
| `analysisApproval.stop.open-question` | A question that blocks is still open. Answer it in the analysis first. | Una domanda che blocca è ancora aperta. Prima rispondi nell’analisi. |  |
| `analysisApproval.stop.incomplete` | Something is missing in the analysis. It says there what. | Nell’analisi manca qualcosa. Lì c’è scritto che cosa. |  |
| `analysisApproval.stop.rules-not-read` | The list of who may approve was not read from the main branch of the platform, and an older copy does not count. It takes the network. | L’elenco di chi può approvare non è stato letto dal ramo principale della piattaforma, e una copia vecchia non vale. Serve la rete. |  |
| `analysisApproval.stop.rules-damaged` | The file with who may approve is not in its form. Correct tasks.json on the main branch first. | Il file con chi può approvare non ha la forma giusta. Prima correggi tasks.json sul ramo principale. |  |
| `analysisApproval.stop.nobody` | The project does not say who may approve. Write it in tasks.json, on the main branch, under “approvers”. | Il progetto non dice chi può approvare. Scrivilo in tasks.json, sul ramo principale, sotto «approvers». |  |
| `analysisApproval.stop.account-not-known` | The app does not know your account on the platform. Sign in to its program first. | L’app non conosce il tuo account sulla piattaforma. Prima accedi con il suo programma. |  |
| `analysisApproval.stop.send-first` | This task is only on this computer, and you do not work alone, or the app cannot tell. Send it to the platform first: the others have to see what is approved. | Questa attività è solo su questo computer, e non lavori da solo, o l’app non può saperlo. Prima mandala alla piattaforma: gli altri devono vedere che cosa si approva. |  |
| `analysisApproval.stop.not-on-the-list` | Your account is not on the list of who may approve. It is the turn of somebody who is. | Il tuo account non è nell’elenco di chi può approvare. Tocca a qualcuno che c’è. |  |
| `analysisApproval.stop.own-work` | You wrote a part of this analysis, so somebody else gives the yes. | Hai scritto una parte di questa analisi, quindi il sì lo dà un’altra persona. |  |
| `analysisApproval.stop.approvals-not-read` | The answers that are there cannot be read. | Le risposte che ci sono non si riescono a leggere. |  |
| `analysisApproval.stop.withdrawal-waits` | A yes that you took back is not written yet. Write it or keep the yes, then answer. | Un sì che hai ritirato non è ancora scritto. Scrivilo o tieni il sì, poi rispondi. |  |
| `analysisApproval.stop.already` | This version is approved already. | Questa versione è già approvata. |  |
| `analysisApproval.stop.merged` | The work is merged already. | Il lavoro è già unito. |  |
| `analysisApproval.stop.apart` | The branch on this computer and the one of the platform have parted. Join them with git first. | Il ramo su questo computer e quello della piattaforma si sono divisi. Prima uniscili con git. |  |
| `analysisApproval.stop.not-sent` | There are versions that the others do not see. Send them from the analysis first. | Ci sono versioni che gli altri non vedono. Prima mandale dall’analisi. |  |
| `analysisApproval.stop.changed` | Something changed in the meantime. Read it again before you answer. | Nel frattempo qualcosa è cambiato. Rileggi prima di rispondere. |  |
| `analysisApproval.stop.task-gone` | The task is not in the app any more. | L’attività non è più nell’app. |  |
| `analysisApproval.stop.task-not-read` | The text of the task was not read from the platform, so nobody knows whether it is still the same. | Il testo dell’attività non è stato letto dalla piattaforma, quindi nessuno sa se è ancora lo stesso. |  |
| `analysisApproval.stop.task-changed` | The text of the task on the platform is another one. Bring it here with an import, look at the analysis, then answer. | Sulla piattaforma il testo dell’attività è un altro. Portalo qui con un’importazione, guarda l’analisi, poi rispondi. |  |
| `analysisApproval.stop.author-not-read` | git did not say what your name is on this computer. Without it the app cannot tell whether you wrote a part of this analysis, and cannot sign an answer. Try again. | git non ha detto come ti chiami su questo computer. Senza saperlo l’app non può dire se hai scritto una parte di questa analisi, e non può firmare una risposta. Riprova. |  |
| `analysisApproval.stop.no-author` | git does not know your name on this computer. Set it with: git config --global user.name and git config --global user.email | Su questo computer git non conosce il tuo nome. Dillo con: git config --global user.name e git config --global user.email |  |
| `analysisApproval.stop.no-yes` | There is no yes of yours to take back. | Non c’è un tuo sì da ritirare. |  |
| `analysisApproval.stop.look-first` | First look whether the last thing sent arrived. | Prima guarda se l’ultima cosa mandata è arrivata. |  |
| `analysisApproval.stop.cancelled` | You did not agree to sending it. | Non hai accettato di mandarlo. |  |
| `analysisApproval.stop.facts-not-read` | A part of the task was not read: its text, or how far the work is. Read it again first. | Una parte dell’attività non è stata letta: il suo testo, o a che punto è il lavoro. Prima rileggi. |  |
| `analysisApproval.stop.did-not-arrive` | It did not arrive on the platform. You can do it again. | Non è arrivato sulla piattaforma. Puoi rifarlo. |  |
| `confirm.analysisApproval.who` | The yes is of {name}. | Il sì è di {name}. |  |
| `confirm.analysisApproval.own` | You wrote a part of it yourself. That stays written too. | Ne hai scritto una parte tu. Resta scritto anche questo. |  |
| `confirm.analysisApproval.lets.code` | It says that no code changes, so nobody has to write or run the tests. Under: {point} | Dice che il codice non cambia, quindi nessuno deve scrivere o eseguire le prove. In: {point} |  |
| `confirm.analysisApproval.lets.customer-data` | It says that no data of customers is touched, so the security check can be left out. Under: {point} | Dice che non si toccano dati dei clienti, quindi il controllo di sicurezza può mancare. In: {point} |  |
| `confirm.analysisApproval.yes.there` | After it the development can be started. The next question is about sending it to the platform. | Dopo, lo sviluppo si può avviare. La prossima domanda è per mandarlo alla piattaforma. |  |
| `confirm.analysisApproval.yes.here` | It is written on this computer only. | Si scrive solo su questo computer. |  |
| `confirm.analysisApproval.withdraw` | Take back the yes to version {version} of the analysis of {key}? | Ritirare il sì alla versione {version} dell’analisi di {key}? |  |
| `confirm.analysisApproval.withdraw.what` | The app stops every step of this task that has not begun. | L’app ferma ogni passo di questa attività che non è ancora cominciato. |  |
| `confirm.analysisApproval.withdraw.read` | The others read the reason in the repository. The next question is about sending it. | Gli altri leggono il motivo nel repository. La prossima domanda è per mandarlo. |  |
| `confirm.analysisApproval.drop` | Keep the yes to the analysis of {key}? | Tenere il sì all’analisi di {key}? |  |
| `confirm.analysisApproval.drop.what` | What you took back was not sent. It is forgotten, and the steps of this task can go on. | Il ritiro non è stato mandato. Viene dimenticato, e i passi di questa attività possono andare avanti. |  |
| `error.approval-reason` | Write why, in 200 characters at most. | Scrivi perché, in 200 caratteri al massimo. |  |
| `error.approval-reason-form` | The reason has characters that nobody sees, or something that looks like a key. Write it again by hand. | Nel motivo ci sono caratteri che nessuno vede, o qualcosa che sembra una chiave. Riscrivilo a mano. |  |
| `error.approvals-not-read` | The answers that are there cannot be read. Nothing was written. | Le risposte che ci sono non si riescono a leggere. Non è stato scritto nulla. |  |

## E-17, the approval lapsed

| Key | English | Italian | Answer |
|---|---|---|---|
| `analysisApproval.lapsed.task-changed` | The text of the task changed after the yes. | Il testo dell’attività è cambiato dopo il sì. |  |
| `analysisApproval.lapsed.withdrawn` | It was taken back. The analysis is the same as before. | Il sì è stato ritirato. L’analisi è uguale a prima. |  |
| `analysisApproval.lapsed.work` | The app starts no new step of the development until there is a new yes. What was written so far stays as it is. | L’app non comincia nessun passo nuovo dello sviluppo finché non c’è un sì nuovo. Ciò che è già scritto resta com’è. |  |
| `analysisApproval.change.by` | Last saved by {by}, {at}. | Salvata per ultimo da {by}, {at}. |  |
| `analysisApproval.change.read` | Read from the platform {at}. The app does not know who changed it. | Letto dalla piattaforma: {at}. L’app non sa chi l’ha cambiato. |  |
| `analysisApproval.change.not-here` | The words of then are not on this computer, so the app cannot show what is different. Read the analysis again as a whole. | Le parole di allora non sono su questo computer, quindi l’app non può mostrare che cosa è diverso. Rileggi l’analisi per intero. |  |

## E-18, the documents

| Key | English | Italian | Answer |
|---|---|---|---|
| `documents.loading` | Reading the documents and their history… | Leggo i documenti e la loro storia… |  |
| `documents.changed` | The documents were read again, because the page was about an older list. Open the document again. | I documenti sono stati riletti, perché la pagina parlava di un elenco più vecchio. Apri di nuovo il documento. |  |
| `documents.more` | Show {count} more, of {left} left | Mostrane altri {count}, dei {left} che restano |  |
| `documents.failed` | The documents were not read | I documenti non sono stati letti |  |
| `documents.failed.explain` | Nothing was changed. Read them again. | Non è cambiato nulla. Rileggili. |  |
| `documents.none.explain` | Begin with one page, a readme at the top of the project. The app looks for Markdown there, and for Markdown and HTML in the folders docs, doc, documentation, documenti and documentazione. | Si comincia da una pagina, un readme in cima al progetto. L’app cerca lì il Markdown, e cerca Markdown e HTML nelle cartelle docs, doc, documentation, documenti e documentazione. |  |
| `documents.state.no-git` | Git was not found on this computer. The app reads only the files that Git knows, so it cannot list the documents. | Git non è su questo computer. L’app legge solo i file che Git conosce, quindi non può elencare i documenti. |  |
| `documents.state.no-repository` | This folder is not a Git repository. The app reads only the files that Git knows, so it cannot list the documents. | Questa cartella non è un repository Git. L’app legge solo i file che Git conosce, quindi non può elencare i documenti. |  |
| `documents.state.too-many` | The list of the documents is too long for this app. | L’elenco dei documenti è troppo lungo per questa app. |  |
| `documents.state.unreadable` | Git did not give the list of the documents. | Git non ha dato l’elenco dei documenti. |  |
| `documents.missing.none` | No page that was read leads to a document that is not there. | Nessuna pagina letta porta a un documento che non c’è. |  |
| `documents.missing.why` | “{title}” leads to it, and Git does not know this file. | «{title}» ci porta, e Git non conosce questo file. |  |
| `documents.missing.others` | “{title}” and {count} more lead to it, and Git does not know this file. | «{title}» e altre {count} ci portano, e Git non conosce questo file. |  |
| `documents.missing.unknown` | Git did not say which files it knows, so what is missing is not known. | Git non ha detto quali file conosce, quindi non si sa che cosa manca. |  |
| `documents.none-so-far` | None so far. | Nessuna finora. |  |
| `documents.looking` | Looking at what the documents say | Guardo che cosa dicono i documenti |  |
| `documents.stopped` | The app stopped looking at them | L’app ha smesso di guardarli |  |
| `documents.stopped.explain` | Some documents were not looked at. They are at the end of this page, and it is not known whether they are old. | Alcuni documenti non sono stati guardati. Sono in fondo a questa pagina, e non si sa se sono vecchi. |  |
| `documents.stopped.kept` | Each of them can be read. Nothing was changed. | Ognuno si può leggere. Non è cambiato nulla. |  |
| `documents.old.open` | This page is old. {why} | Questa pagina è vecchia. {why} |  |
| `documents.old.found` | The page that is open is old. The reason is above its text. | La pagina aperta è vecchia. Il perché è sopra il suo testo. |  |
| `documents.age.waiting` | It is not known yet whether this page is old. The app has not looked at it. | Non si sa ancora se questa pagina è vecchia. L’app non l’ha guardata. |  |
| `documents.age.unknown` | It is not known whether this page is old. {why} | Non si sa se questa pagina è vecchia. {why} |  |
| `documents.old.none` | Of no page is it known that a file it names changed after it. | Di nessuna pagina si sa che un file che nomina è cambiato dopo di lei. |  |
| `documents.old.why` | It names {file}, which changed on {changed}. The page last changed before that, on {own}. | Nomina {file}, che è cambiato il {changed}. L’ultima modifica della pagina è di prima, il {own}. |  |
| `documents.fine.none` | For no page is it known that nothing it names has changed after it. | Di nessuna pagina si sa che nulla di ciò che nomina è cambiato dopo di lei. |  |
| `documents.fine.why` | The files that these pages name did not change after them. Whether they are clear, only who reads them can say. | I file nominati da queste pagine non sono cambiati dopo di loro. Se si capiscono, lo può dire solo chi le legge. |  |
| `documents.history.kept` | The documents can be read. Which ones are old is not known, and the app does not guess. | I documenti si possono leggere. Quali sono vecchi non si sa, e l’app non lo indovina. |  |
| `documents.unknown` | Pages of which it is not known whether they are old: {count} | Pagine di cui non si sa se sono vecchie: {count} |  |
| `documents.unknown.explain` | They are not called old, and not in order either. Each one says why. | Non sono segnate né vecchie né a posto. Ognuna dice perché. |  |
| `documents.why.names-nothing` | It names no file of the code, so there are no dates to compare. | Non nomina nessun file del codice, quindi non ci sono date da confrontare. |  |
| `documents.why.no-date` | The history has no date for it, or for a file that it names. | La storia non ha una data per lei, o per un file che nomina. |  |
| `documents.why.unread` | The app could not read what it names. | L’app non è riuscita a leggere che cosa nomina. |  |
| `documents.why.no-history` | The history cannot be read. | La storia non si legge. |  |
| `documents.where.at` | In the project {project}, with the code. Read at {time}. | Nel progetto {project}, insieme al codice. Lette alle {time}. |  |
| `documents.where.links` | Links to other files, which the app does not follow: {count} | Collegamenti ad altri file, che l’app non segue: {count} |  |
| `documents.where.more` | The app looks at the first {count} documents. More that are not on this page: {more}. | L’app guarda i primi {count} documenti. Altri che non sono in questa pagina: {more}. |  |
| `documents.last.unknown` | {title}. Who changed it last is not known. | {title}. Non si sa chi l’ha cambiato per ultimo. |  |
| `documents.show` | Show the file in its folder | Mostra il file nella sua cartella |  |
| `documents.shown` | The file is shown in its folder. | Il file è mostrato nella sua cartella. |  |
| `documents.not-there` | The file was not shown: it is no longer the one of the list. Read the documents again. | Il file non è stato mostrato: non è più quello dell’elenco. Rileggi i documenti. |  |
| `documents.empty` | This file is empty | Questo file è vuoto |  |
| `documents.empty.explain` | It is there, and nothing is written in it. | C’è, e non vi è scritto nulla. |  |
| `documents.refused` | This document is not opened | Questo documento non si apre |  |
| `documents.refused.outside` | Its name leads out of the project. | Il suo nome porta fuori dal progetto. |  |
| `documents.refused.link` | It is a link to another place, or there is one on the way to it. The app does not follow links out of what Git knows. | È un collegamento a un altro posto, o ce n’è uno lungo la strada. L’app non segue i collegamenti fuori da ciò che Git conosce. |  |
| `documents.refused.no-file` | There is no plain file with this name. | Con questo nome non c’è un semplice file. |  |
| `documents.refused.absent` | Git knows it, and it is not in the folder of the project. | Git lo conosce, e nella cartella del progetto non c’è. |  |
| `documents.refused.unreadable` | The system did not let the app read it. | Il sistema non ha permesso all’app di leggerlo. |  |
| `documents.refused.too-large` | It weighs {size}, too much for this app. | Pesa {size}, troppo per questa app. |  |
| `documents.refused.not-utf8` | It is not written as text in UTF-8. | Non è scritto come testo in UTF-8. |  |
| `documents.refused.unnamed` | The app could not lay it out, and it is too long to be shown as it is written. It weighs {size}. | L’app non è riuscita a impaginarlo, ed è troppo lungo per mostrarlo com’è scritto. Pesa {size}. |  |
| `documents.plain` | Shown as it is written | Mostrato com’è scritto |  |
| `documents.plain.heavy` | There is too much in it to be laid out at once. | C’è troppo per impaginarlo tutto insieme. |  |
| `documents.plain.not-shown-whole` | The app could not make sure that nothing would be lost by laying it out. | L’app non ha potuto accertare che impaginandolo non si perda nulla. |  |
| `documents.plain.unnamed` | The app could not lay it out. | L’app non è riuscita a impaginarlo. |  |
| `documents.choose` | This document is long | Questo documento è lungo |  |
| `documents.choose.explain` | It weighs {size}. The app does not lay it out all at once, because the window would stop. Choose a part. | Pesa {size}. L’app non lo apre tutto insieme: la finestra si fermerebbe. Scegli una parte. |  |
| `documents.part.cut` | The app made the cut, not who wrote it. A link whose address is written in another part is shown here as words. | Il taglio è dell’app, non di chi ha scritto. Un collegamento con l’indirizzo scritto in un’altra parte qui si vede come parole. |  |
| `documents.link.opened` | The address was opened outside the app. | L’indirizzo è stato aperto fuori dall’app. |  |
| `documents.link.kept` | Nothing was opened. | Non è stato aperto nulla. |  |
| `documents.link.missing` | The link leads to {file}, and Git does not know this file. | Il collegamento porta a {file}, e Git non conosce questo file. |  |
| `documents.link.other` | The link leads to {file}, a file of the project that is not a document. The app does not open it. | Il collegamento porta a {file}, un file del progetto che non è un documento. L’app non lo apre. |  |
| `documents.link.outside` | The link leads out of the project. The app does not open it. | Il collegamento porta fuori dal progetto. L’app non lo apre. |  |
| `documents.link.link` | {file} is a link to another place. The app does not follow it. | {file} è un collegamento a un altro posto. L’app non lo segue. |  |
| `documents.link.refused` | The app does not open this kind of address. | L’app non apre questo tipo di indirizzo. |  |
| `documents.link.not-known` | Git did not say whether it knows {file}. | Git non ha detto se conosce {file}. |  |
| `documents.link.not-shown` | The address cannot be shown exactly as it is, so it was not opened. | L’indirizzo non si può mostrare esattamente com’è, quindi non è stato aperto. |  |
| `documents.link.stale` | The page changed meanwhile. Open the document again. | Intanto la pagina è cambiata. Apri di nuovo il documento. |  |
| `documents.link.further` | This page is old. The link leads to “{title}”, further down. | Questa pagina è vecchia. Il collegamento porta a «{title}», più sotto. |  |
| `documents.link.no-heading` | That title is not in what is open now. | Quel titolo non è in ciò che è aperto adesso. |  |
| `documents.only-here` | This is the document as this app shows it. Another reader, such as the page of the platform, may show it in another way: who approves a document approves what this app shows. | Questo è il documento come lo mostra questa app. Un altro lettore, come la pagina della piattaforma, può mostrarlo in un altro modo: chi approva un documento approva ciò che mostra questa app. |  |
| `documents.address.differs` | The words name another site. It leads to {host}. | Le parole nominano un altro sito. Porta a {host}. |  |
| `documents.warning.html-not-proven` | This is an HTML file. The app cannot make sure that it shows every word of it, so it cannot be approved here. | Questo è un file HTML. L’app non può accertare di mostrarne ogni parola, quindi qui non si può approvare. |  |
| `documents.warning.label-defined-twice` | A link takes its address from a name that is defined more than once. Elsewhere it may lead to another place, so this document cannot be approved here. | Un collegamento prende l’indirizzo da un nome definito più di una volta. Altrove può portare in un altro posto, quindi qui questo documento non si può approvare. |  |
| `documents.warning.link-not-certain` | A link is written in a way that readers do not take alike. Elsewhere it may lead to another place, so this document cannot be approved here. | Un collegamento è scritto in un modo che i lettori non intendono tutti uguale. Altrove può portare in un altro posto, quindi qui questo documento non si può approvare. |  |
| `documents.warning.unnamed` | The app is not certain of what it shows, so this document cannot be approved here. | L’app non è certa di ciò che mostra, quindi qui questo documento non si può approvare. |  |
| `documents.left` | Something in the file is not in the text below | Qualcosa del file non è nel testo qui sotto |  |
| `documents.left.show` | What was left out: {count} | Che cosa è rimasto fuori: {count} |  |
| `documents.left.comments` | comments and lines that nobody sees | commenti e righe che nessuno vede |  |
| `documents.left.rewritten` | addresses written in another way | indirizzi scritti in un altro modo |  |
| `documents.left.asides` | words beside a link or a block | parole accanto a un collegamento o a un blocco |  |
| `documents.left.cut` | text after a part that never ends | testo dopo una parte che non finisce mai |  |
| `documents.left.hidden` | characters that are not seen, each shown as a mark | caratteri che non si vedono, ognuno mostrato con un segno |  |
| `documents.left.deep` | lists and quotes too deep in each other | elenchi e citazioni troppo in profondità |  |
| `confirm.documents.web` | Open this address in the browser? | Aprire questo indirizzo nel browser? |  |
| `confirm.documents.web.explain` | It is written in a document of the project, and leads out of the app. This is the whole address: | È scritto in un documento del progetto, e porta fuori dall’app. Questo è l’indirizzo intero: |  |
| `confirm.documents.mail` | Write to this address? | Scrivere a questo indirizzo? |  |
| `confirm.documents.mail.explain` | It is written in a document of the project, and opens your e-mail program. This is the whole address: | È scritto in un documento del progetto, e apre il tuo programma di posta. Questo è l’indirizzo intero: |  |

## E-21, the result

| Key | English | Italian | Answer |
|---|---|---|---|
| `result.outcome.there` | Its test is there, and the checks of this commit are green | La sua prova c'è, e i controlli di questo commit sono verdi |  |
| `result.from.there` | No check names this test, so it is not proven. Commit {commit}. | Nessun controllo nomina questa prova, quindi non è provata. Commit {commit}. |  |
| `result.else` | Something that the analysis does not speak of? | Qualcosa di cui l'analisi non parla? |  |
| `result.else.say` | It does not go in unsaid. Change the analysis and approve it again, or make another task for it: the app does not link the two. | Non entra di nascosto. Cambia l'analisi e approvala di nuovo, oppure crea un'altra attività: l'app non le collega. |  |
| `result.checks.green` | The checks on GitHub for commit {commit} are green. | I controlli di GitHub sul commit {commit} sono riusciti. |  |
| `result.checks.none` | No check of GitHub has a result for commit {commit}. | Nessun controllo di GitHub ha un risultato sul commit {commit}. |  |
| `result.checks.red` | A check on GitHub for commit {commit} failed. | Un controllo di GitHub sul commit {commit} è fallito. |  |
| `result.files.no-list` | The analysis names no file, so it cannot be said whether one is outside it. | L’analisi non nomina file, quindi non posso dire se qualcuno è fuori. |  |
| `result.files.not-read` | The changed files could not be read. | Non sono riuscito a leggere i file cambiati. |  |
| `result.from.by-hand` | From the file of the proofs: a person has to look. | Dal file delle prove: deve guardare una persona. |  |
| `result.from.failed` | From the checks of GitHub on commit {commit}. | Dai controlli di GitHub sul commit {commit}. |  |
| `result.from.not-proven` | Nothing on commit {commit} proves it. | Nel commit {commit} niente la prova. |  |
| `result.from.proven` | The named test is in commit {commit}, and the checks of GitHub on it are green. | La prova indicata è nel commit {commit}, e i controlli di GitHub su quel commit sono riusciti. |  |
| `result.from.said` | From the file of the proofs. No check gave a result on commit {commit}. | Dal file delle prove. Nessun controllo ha dato un esito sul commit {commit}. |  |
| `result.from.test-missing` | A named test is not in commit {commit}. | Una prova indicata non è nel commit {commit}. |  |
| `result.gone` | The app does not have this task any more. | L’app non ha più questa attività. |  |
| `result.intro` | Compared with the analysis, version {version}. Commit {commit} of the branch of the task. | Confrontato con l’analisi, versione {version}. Commit {commit} del ramo dell’attività. |  |
| `result.kind.unknown` | code that the analysis does not name | codice che l’analisi non nomina |  |
| `result.no-analysis` | There is no analysis that can be read, so there are no conditions to compare with. | Non c’è un’analisi leggibile, quindi non ci sono condizioni con cui confrontare. |  |
| `result.no-branch` | The branch of this task is not on this computer. | Il ramo di questa attività non è su questo computer. |  |
| `result.no-repository` | This folder is not a Git project. | Questa cartella non è un progetto Git. |  |
| `result.proofs.absent` | The work has no file of the proofs, so no condition is proven. | Il lavoro non ha il file delle prove, quindi nessuna condizione è provata. |  |
| `result.proofs.damaged` | The file of the proofs cannot be read, so it proves nothing. | Il file delle prove non si legge, quindi non prova nulla. |  |
| `result.proofs.old` | The file of the proofs is for another version of the analysis, so it proves nothing. | Il file delle prove è di un’altra versione dell’analisi, quindi non prova nulla. |  |
| `result.reading` | Reading the branch and the checks… | Leggo il ramo e i controlli… |  |
| `result.stood-in` | {agent} stood in for {kind} and is not the specialist. {by} chose it. | {agent} ha sostituito per {kind} e non è lo specialista. Lo ha scelto {by}. |  |
| `result.stood-in.unnamed` | {agent} stood in for {kind} and is not the specialist. The name of who chose it is not known. | {agent} ha sostituito per {kind} e non è lo specialista. Il nome di chi lo ha scelto non è noto. |  |
| `result.team.unread` | The file of the team could not be read: whether somebody stood in is not known. | Il file della squadra non si legge: se qualcuno ha sostituito non è noto. |  |
| `result.unreadable` | The branch could not be read. Nothing is said of the conditions. | Non sono riuscito a leggere il ramo. Delle condizioni non dico nulla. |  |

## E-30, what happens by itself

| Key | English | Italian | Answer |
|---|---|---|---|
| `confirm.taskRules.title` | Write in the project what happens by itself? | Scrivere nel progetto che cosa succede da solo? |  |

## No drawing: the copy of the tasks (Settings)

| Key | English | Italian | Answer |
|---|---|---|---|
| `taskCopy.explain` | The app keeps a copy of the tasks of each project on this computer. Nobody else sees it. | L’app tiene su questo computer una copia delle attività di ogni progetto. Nessun altro la vede. | 14 |
| `taskCopy.no-project` | Open a project to see its copy here. | Apri un progetto per vedere qui la sua copia. | 14 |
| `taskCopy.not-read` | The tasks could not be read, so what would be lost is not known. | Le attività non si leggono, quindi non si sa che cosa andrebbe perso. | 14 |
| `taskCopy.none` | This project has no tasks in the app. | Questo progetto non ha attività nell’app. | 14 |
| `taskCopy.count` | Tasks of this project: {count}. | Attività di questo progetto: {count}. | 14 |
| `taskCopy.local` | Only on this computer: {count}. Nobody can recover them once they are deleted. | Solo su questo computer: {count}. Una volta cancellate, nessuno può recuperarle. | 14 |
| `taskCopy.unsent` | With changes that were not sent: {count}. The changes would be lost. | Con modifiche non inviate: {count}. Le modifiche andrebbero perse. | 14 |
| `taskCopy.broken` | These cannot be read, so nobody knows what would be lost with them: {keys}. | Queste non si leggono, quindi nessuno sa che cosa andrebbe perso: {keys}. | 14 |
| `taskCopy.forget` | Delete the copy from this computer | Cancella la copia da questo computer | 14 |
| `taskCopy.forget.explain` | It asks first. On GitHub and Jira nothing changes. | Prima lo chiede. Su GitHub e Jira non cambia nulla. | 14 |
| `taskCopy.cancelled` | Nothing was deleted. | Non è stato cancellato nulla. | 14 |
| `taskCopy.nothing` | There was nothing to delete. | Non c’era nulla da cancellare. | 14 |
| `taskCopy.deleted` | The copy of the tasks was deleted from this computer. | La copia delle attività è stata cancellata da questo computer. | 14 |
| `taskCopy.deleted.kept` | The copy was deleted. The app still remembers what it did on the platform for some tasks, so that nothing is sent twice: {count}. | La copia è stata cancellata. Di alcune attività l’app ricorda ancora che cosa ha fatto sulla piattaforma, per non inviare nulla due volte: {count}. | 14 |
| `error.task-copy-changed` | While you were answering, something that the question did not name was added. Nothing was deleted: press again to see it. | Mentre rispondevi si è aggiunto qualcosa che la domanda non nominava. Non è stato cancellato nulla: premi di nuovo per vederlo. | 14 |
| `error.task-copy-not-deleted` | The files could not all be deleted, so some of the copy is still on this computer. Press again to finish. | Non tutti i file si sono potuti cancellare, quindi una parte della copia è ancora su questo computer. Premi di nuovo per finire. | 14 |
| `confirm.taskCopy.title` | Delete the copy of the tasks from this computer? | Cancellare la copia delle attività da questo computer? | 14 |
| `confirm.taskCopy.project` | Project: {name}. Tasks in the copy: {count}. | Progetto: {name}. Attività nella copia: {count}. | 14 |
| `confirm.taskCopy.platform` | On GitHub and Jira nothing changes: the tasks that are there can be imported again. | Su GitHub e Jira non cambia nulla: le attività che sono lì si possono importare di nuovo. | 14 |
| `confirm.taskCopy.local` | Only on this computer, and nobody can recover them: {count} | Solo su questo computer, e nessuno può recuperarle: {count} | 14 |
| `confirm.taskCopy.unsent` | Changes that were not sent, and are lost: {count} | Modifiche non inviate, che si perdono: {count} | 14 |
| `confirm.taskCopy.more` | and {count} more, by name on the page behind this question | e altre {count}, per nome nella pagina dietro questa domanda | 14 |
| `confirm.taskCopy.unread` | They cannot be read, so nobody knows what is lost with them: {keys} | Non si leggono, quindi nessuno sa che cosa si perde: {keys} | 14 |
| `confirm.taskCopy.unread.more` | They cannot be read, so nobody knows what is lost with them: {keys} and {count} more, on the page behind this question | Non si leggono, quindi nessuno sa che cosa si perde: {keys} e altre {count}, nella pagina dietro questa domanda | 14 |
| `confirm.taskCopy.not-whole` | The list of the tasks was damaged once. A task that is not in it stays on the disk. | L’elenco delle attività si era danneggiato. Un’attività che non è nell’elenco resta sul disco. | 14 |
| `confirm.taskCopy.held` | Tasks with something that may still be on their way: {count}. The app goes on remembering it, so that nothing is sent twice. | Attività con qualcosa che potrebbe essere ancora in viaggio: {count}. L’app continua a ricordarlo, per non inviare nulla due volte. | 14 |

## E-48, the key of Jira (drawing not approved yet)

| Key | English | Italian | Answer |
|---|---|---|---|
| `confirm.jira.title` | Use this key for Jira? | Usare questa chiave per Jira? |  |
| `confirm.jira.site` | It is sent to {site}, and to no other site | Viene inviata a {site}, e a nessun altro sito |  |
| `confirm.jira.explain` | The app keeps only the name. The key stays where you put it. | L’app tiene solo il nome. La chiave resta dove l’hai messa. |  |

## E-31, the workspace

| Key | English | Italian | Answer |
|---|---|---|---|
| `workspace.lead` | At work: {working}. Waiting for a person: {asking}. Not known: {unknown}. | Al lavoro: {working}. In attesa di una persona: {asking}. Non noti: {unknown}. |  |
| `workspace.lead.nobody` | Nobody is at work now. | Nessuno lavora adesso. |  |
| `workspace.failed` | Who is at work is not known | Non si sa chi è al lavoro |  |
| `workspace.failed.kept` | It was not read again. What you see is how it was before. | Non è stato riletto. Quello che vedi è com’era prima. |  |
| `workspace.empty` | The house is dark: nobody is at work | La casa è spenta: nessuno sta lavorando |  |
| `workspace.empty.explain` | When you start an analysis or a development, those who are needed sit down and turn on the light. | Quando avvii un’analisi o uno sviluppo, chi serve si siede e accende la luce. |  |
| `workspace.helper` | A helper that is not in the team | Un aiutante che non è nella squadra |  |
| `workspace.you.nobody` | Nobody is looking for you. | Nessuno ti cerca. |  |
| `workspace.you.asks` | {name}: a hand is up. The work goes on after your answer. | {name}: mano alzata. Il lavoro riprende dopo la tua risposta. |  |
| `workspace.state.seated` | Has not started | Non ha cominciato |  |
| `workspace.state.left` | Has left | È andato via |  |
| `workspace.fact.seated` | Is at the desk, and has not started. | È alla scrivania, e non ha cominciato. |  |
| `workspace.fact.waiting` | Since {time}. It goes on by itself. | Dalle {time}. Riprende da solo. |  |
| `workspace.fact.asking` | Asked something at {time}. | Ha chiesto qualcosa alle {time}. |  |
| `workspace.fact.ended`<br>`workspace.fact.stopped` | At {time}, without a document. | Alle {time}, senza un documento. |  |
| `workspace.fact.stopped-with` | It had delivered {document}. | Aveva consegnato {document}. |  |
| `workspace.fact.silent` | No news since {time}. It can be a long piece of work. | Nessuna notizia dalle {time}. Può essere un lavoro lungo. |  |
| `workspace.fact.left` | Is no longer in the team, or the task is over. | Non è più nella squadra, o l’attività è finita. |  |
| `workspace.just.nothing` | Nothing since the app was opened. | Niente da quando l’app è aperta. |  |
| `workspace.just.worker-started` | {name} has started. | {name} ha cominciato. |  |
| `workspace.just.waiting-for-service` | {name} waits for the service. | {name} aspetta il servizio. |  |
| `workspace.just.question` | {name} has asked something. | {name} ha chiesto qualcosa. |  |
| `workspace.just.handoff.not-valid` | {name} has written {document}, which cannot be verified: it is not delivered. | {name} ha scritto {document}, che non si può verificare: non è consegnato. |  |
| `workspace.just.worker-ended.failed` | {name} has failed. | {name} non è riuscito. |  |
| `workspace.just.worker-ended.stopped` | {name} was stopped. | {name} è stato fermato. |  |
| `workspace.just.worker-ended.not-known` | {name} is gone, and how the work ended is not known. | {name} non c’è più, e come è finito il lavoro non si sa. |  |
| `workspace.just.seat-taken` | {name} has joined the team. | {name} è entrato nella squadra. |  |
| `workspace.just.seat-freed.taken-off` | {name} was taken off the team. | {name} è stato tolto dalla squadra. |  |
| `workspace.just.seat-freed.task-ended` | The task is over, and everybody has left. | L’attività è finita, e tutti sono andati via. |  |
| `workspace.just.run-ended.finished` | The work of this phase is over. | Il lavoro di questa fase è finito. |  |
| `workspace.just.run-ended.stopped` | The work was stopped. | Il lavoro è stato fermato. |  |
| `workspace.legend` | What each sign means | Che cosa vuol dire ogni segno |  |
| `workspace.legend.agent.says` | A program of {app}, not a person. Clothes and tool say the trade; age, skin and build say nothing. | Un programma di {app}, non una persona. Abito e attrezzo dicono il mestiere; età, pelle e corporatura non dicono nulla. |  |
| `workspace.legend.working` | Hands that move, light on | Mani che si muovono, luce accesa |  |
| `workspace.legend.working.says` | At work: the last news is less than 60 seconds old. | Al lavoro: l’ultima notizia ha meno di 60 secondi. |  |
| `workspace.legend.asking.says` | Waits for a person, until somebody answers. | Aspetta una persona, finché qualcuno risponde. |  |
| `workspace.legend.delivered.says` | Has delivered, and the document has passed the check of its form. | Ha consegnato, e il documento ha passato il controllo della forma. |  |
| `workspace.legend.resting.says` | At rest: has not started, or has ended without a document. The words say which. | A riposo: non ha cominciato, o ha finito senza un documento. Le parole dicono quale dei due. |  |
| `workspace.legend.not-known.says` | Not known: no news for more than 60 seconds. | Non noto: nessuna notizia da più di 60 secondi. |  |
| `workspace.legend.empty.says` | Nobody of this department has a desk now. | Nessuno di questo reparto ha una scrivania adesso. |  |

## E-32, a worker

| Key | English | Italian | Answer |
|---|---|---|---|
| `worker.reading` | Reading what it wrote and delivered | Leggo che cosa ha scritto e consegnato |  |
| `worker.none` | Nobody at this desk | Nessuno a questa scrivania |  |
| `worker.none.explain` | Whoever sat here has left, or the team is not there yet. | Chi era seduto qui è andato via, o la squadra non c’è ancora. |  |
| `worker.now.doubt` | It handed over a document. What is known of it now is below. | Aveva consegnato un documento. Che cosa se ne sa adesso è qui sotto. |  |
| `worker.doing.writes` | It writes a file. Which one is not told. | Scrive un file. Quale, non viene detto. |  |
| `worker.doing.reads` | It reads files. Which ones is not told. | Legge dei file. Quali, non viene detto. |  |
| `worker.doing.commands` | It uses the command line. What it runs is not told. | Usa la riga di comando. Che cosa esegue non viene detto. |  |
| `worker.doing.web` | It looks something up on the web. | Cerca qualcosa sul web. |  |
| `worker.doing.calls` | It has called another agent. | Ha chiamato un altro agente. |  |
| `worker.doing.uses` | It uses a tool. | Usa uno strumento. |  |
| `worker.proof.form` | Only that its form is valid, checked by the program. No proof of what it says is recorded in the document. | Solo che la forma è valida, controllata dal programma. Nel documento non è registrata nessuna prova di ciò che dice. |  |
| `worker.refused` | It had delivered a document | Aveva consegnato un documento |  |
| `worker.not-read` | What it delivered cannot be read now | Che cosa ha consegnato adesso non si legge |  |
| `worker.will.awaits` | The document appears here when it is finished and checked. | Il documento compare qui quando è finito e controllato. |  |
| `worker.will.nothing` | Nothing yet: it has not started. | Ancora nulla: non ha cominciato. |  |
| `worker.will.over` | It ended without a document. | Ha finito senza un documento. |  |
| `worker.wrote.says` | Its document says so. It was not compared with the branch. | Lo dice il suo documento. Non è stato confrontato con il ramo. |  |
| `worker.wrote.unknown` | Which files it wrote is known only when it has delivered its document. | Quali file ha scritto si sa solo quando ha consegnato il suo documento. |  |
| `worker.read-by.unknown` | Not known: which files it reads is not recorded. | Non noto: quali file legge non viene registrato. |  |
| `worker.does.unknown` | The plugin does not describe this trade. | Mestiere non descritto nel plugin. |  |

## E-33, the handoffs

| Key | English | Italian | Answer |
|---|---|---|---|
| `handoffs.lead` | Documents handed over for {key}: {count}. The newest is at the top. | Documenti passati di mano per {key}: {count}. Il più recente è in cima. |  |
| `handoffs.no-task` | No task to show | Nessuna attività da mostrare |  |
| `handoffs.no-task.explain` | Open a task, and its passages are here. | Apri un’attività, e i suoi passaggi sono qui. |  |
| `handoffs.none` | No passage yet | Nessun passaggio |  |
| `handoffs.none.explain` | The first one is here when an agent hands its work to the next. | Il primo compare quando un agente consegna il lavoro a chi viene dopo. |  |
| `handoffs.failed` | The documents cannot be read | I documenti non si aprono |  |
| `handoffs.why.plugin` | The {product} plugin of this computer cannot be asked: it is missing, off or too old. “Check the engine” says which. | Il plugin di {product} di questo computer non si può interrogare: manca, è spento o è troppo vecchio. «Controlla il motore» dice quale dei tre. |  |
| `handoffs.why.node` | Node.js is missing on this computer or too old, and the program that reads them needs it. | Su questo computer manca Node.js o è troppo vecchio, e il programma che li legge ne ha bisogno. |  |
| `handoffs.why.late` | The program that reads them did not answer in time. | Il programma che li legge non ha risposto in tempo. |  |
| `handoffs.why.key` | The key of this task cannot be the name of a folder, or another one differs only in capital letters. | La chiave di questa attività non può essere il nome di una cartella, o ce n’è un’altra che cambia solo nelle maiuscole. |  |
| `handoffs.why.repository` | This folder is in no Git repository, or its main folder cannot be found. | Questa cartella non è in un repository Git, o la sua cartella principale non si trova. |  |
| `handoffs.why.no-state` | {product} is not set up in the main folder of this project. | {product} non è configurato nella cartella principale di questo progetto. |  |
| `handoffs.why.folder` | The folder of the task cannot be read. | La cartella dell’attività non si legge. |  |
| `handoffs.why.link` | The folder of the task is a link now, and could lead anywhere. It is not followed. | La cartella dell’attività adesso è un collegamento, e può portare ovunque. Non viene seguito. |  |
| `handoffs.why.answer` | The program that reads them gave no answer that can be used. | Il programma che li legge non ha dato una risposta che si possa usare. |  |
| `handoffs.missed` | It is not known whether there is a newer one | Non so se c’è un passaggio più nuovo |  |
| `handoffs.missed.since` | This was read at {time}. {why} | L’ultima lettura è delle {time}. {why} |  |
| `handoffs.not-opened` | It was not opened: the documents could not be read again. | Non è stato aperto: i documenti non si sono potuti rileggere. |  |
| `handoffs.assumed`<br>`handoffs.part.assumptions` | What I took for true | Che cosa ho dato per vero |  |
| `handoffs.assumed.nothing` | Nothing, it says. | Niente, dice. |  |
| `handoffs.unsaid` | The document does not say it | Il documento non lo dice |  |
| `handoffs.as-text` | It is shown as text: nothing in it can start or ask the network for anything. | È mostrato come testo: niente al suo interno può partire o chiedere qualcosa alla rete. |  |
| `handoffs.newer` | This is time {round} of this work. There is also time {newer}: that one counts. | Questa è la volta {round} di questo lavoro. C’è anche la volta {newer}: vale quella. |  |
| `handoffs.before` | It is from before the tasks: it names no run and no round. | È di prima delle attività: non dice né l’avvio né la volta. |  |
| `handoffs.fact.run.none` | None: it belongs to the task, and is the result of no run | Nessuno: è dell’attività, e non è il risultato di un avvio |  |
| `handoffs.fact.time.unknown` | The document does not record it. The numbers say the order. | Il documento non lo registra. I numeri dicono l’ordine. |  |
| `handoffs.refused.link` | It is a link now, and could lead anywhere | Adesso è un collegamento, e può portare ovunque |  |
| `handoffs.refused.changed` | It can no longer be verified | Non si può più verificare |  |
| `handoffs.refused.explain` | Nothing was opened. | Non è stato aperto nulla. |  |
| `handoffs.unverified` | Cannot be verified | Non si possono verificare |  |
| `handoffs.unverified.explain` | These files are in the folder of the task and were not passed to anybody. Their text is not shown. | Questi file sono nella cartella dell’attività e non sono passati a nessuno. Il loro testo non è mostrato. |  |
| `handoffs.returned.title` | A document of {name} did not pass | Un documento di {name} non passa |  |
| `handoffs.returned.nobody` | A document that does not say from whom did not pass | Un documento che non dice di chi è non passa |  |
| `handoffs.returned.times` | At least {count} times. | Almeno {count} volte. |  |
| `handoffs.returned.once` | At least once. | Almeno una volta. |  |
| `handoffs.returned.form` | These parts are missing or wrong: {parts}. | Queste parti mancano o sono sbagliate: {parts}. |  |
| `handoffs.returned.form.unnamed` | Its form is not valid. | La sua forma non è valida. |  |
| `handoffs.returned.credential` | It held what looks like a password or a key. It was not delivered, and its text is not kept. | Conteneva qualcosa che sembra una password o una chiave. Non è stato consegnato, e il suo testo non è conservato. |  |
| `handoffs.returned.link` | A link stood in the place of its folder, so it was not written. | Al posto della sua cartella c’era un collegamento, quindi non è stato scritto. |  |
| `handoffs.returned.other` | A check stopped it, and the record does not say which. | Un controllo l’ha fermato, e il registro non dice quale. |  |
| `handoffs.next.again` | What is next: it goes back to who wrote it, who tries once more. At the second time a person decides. | Che cosa succede adesso: torna a chi l’ha scritto, che ci riprova una volta. Alla seconda decide una persona. |  |
| `handoffs.next.person` | What is next: you decide. Whoever waits for this document does not go on. | Che cosa succede adesso: decidi tu. Chi aspetta questo documento non va avanti. |  |
| `handoffs.next.both` | There is also a valid document of the same agent for the same phase. The record does not say which came first. | C’è anche un documento valido dello stesso agente per la stessa fase. Il registro non dice quale è venuto prima. |  |
| `handoffs.unread` | Lines of the record that cannot be read: {count}. More can have been sent back. | Righe del registro che non si leggono: {count}. Possono esserne stati rimandati altri. |  |

## E-37, the engine

| Key | English | Italian | Answer |
|---|---|---|---|
| `engineCheck.lead` | Whether Claude Code and the plugins are ready for the agents to work. | Se Claude Code e i plugin sono pronti per far lavorare gli agenti. | 19 |
| `engineCheck.lead.no-answer` | Claude Code is there, and gave no answer: whether the agents can work is not known. | Claude Code c’è, ma non ha risposto: non è noto se gli agenti possono lavorare. | 19 |
| `engineCheck.lead.update` | Claude Code has to be updated before the agents work. | Claude Code va aggiornato prima di far lavorare gli agenti. | 19 |
| `engineCheck.lead.turn-on` | The {product} Coordination is switched off. | Il Coordinamento di {product} è spento. | 19 |
| `engineCheck.lead.look-at-plugins` | Something about the {product} plugins is not known. | Qualcosa dei plugin di {product} non è noto. | 19 |
| `engineCheck.lead.check-again` | Something did not answer: whether the agents can work is not known. | Qualcosa non ha risposto: non è noto se gli agenti possono lavorare. | 19 |
| `engineCheck.lead.unproven` | Nothing to put right. Whether this version of Claude Code is enough is not known yet. | Niente da sistemare. Non è ancora noto se questa versione di Claude Code basta. | 19 |
| `engineCheck.lead.go-on` | Everything is in place. | Tutto a posto. | 19 |
| `engineCheck.looking` | Asking Claude Code for its version, the sign-in and the plugins… | Chiedo a Claude Code versione, accesso e plugin… | 19 |
| `engineCheck.looked` | Checked again. The page says what there is to do. | Controllato di nuovo. La pagina dice che cosa c’è da fare. | 19 |
| `engineCheck.looked.nothing` | Checked again. There is nothing to put right. | Controllato di nuovo. Non c’è niente da sistemare. | 19 |
| `engineCheck.then` | After this: {names}. | Dopo questo: {names}. | 19 |
| `engineCheck.say.add`<br>`engineCheck.say.renew` | Opens the page of the plugins, with the commands to copy. This app runs none of them. | Si apre la pagina dei plugin, con i comandi da copiare. Questa app non ne lancia nessuno. | 19 |
| `engineCheck.say.turn-on` | Opens the page of the plugins, with the command to copy. While it is off, its protections do not work. | Si apre la pagina dei plugin, con il comando da copiare. Finché è spento, le sue protezioni non funzionano. | 19 |
| `engineCheck.say.look-at-plugins` | The page of the plugins says what Claude Code answered about each one. | La pagina dei plugin dice che cosa ha risposto Claude Code su ciascuno. | 19 |
| `engineCheck.say.check-again` | An answer that did not come does not mean that something is missing. | Una risposta che non è arrivata non vuol dire che manchi qualcosa. | 19 |
| `engineCheck.say.go-on` | There is nothing to put right here. | Qui non c’è niente da sistemare. | 19 |
| `engineCheck.command.packages` | If you installed it with Homebrew, WinGet or a package manager of Linux, update it from there: this command may say that it is up to date when it is not. | Se lo hai installato con Homebrew, WinGet o un gestore di pacchetti di Linux, aggiornalo da lì: questo comando può dire che è aggiornato anche quando non lo è. | 19 |
| `engineCheck.command.sign-in` | If Claude Code does not open, or does not ask you to sign in, run this in a terminal: | Se Claude Code non si apre, o non ti chiede di entrare, lancia questo in un terminale: | 19 |
| `engineCheck.guide.opened` | The guide of Claude Code was opened in your browser. | La guida di Claude Code è stata aperta nel tuo browser. | 19 |
| `engineCheck.sign-in.opened` | Asked your system to open Claude Code in a terminal. Sign in there, then check again. | Ho chiesto al sistema di aprire Claude Code in un terminale. Entra da lì, poi controlla di nuovo. | 19 |
| `engineCheck.sign-in.not-ready` | Your system does not know how to open Claude Code yet. The command to sign in is on the page. | Il sistema non sa ancora come aprire Claude Code. Il comando per entrare è nella pagina. | 19 |
| `engineCheck.sign-in.folder` | Claude Code cannot be opened in this folder from a link. The command to sign in is on the page. | Claude Code non si può aprire in questa cartella da un collegamento. Il comando per entrare è nella pagina. | 19 |
| `engineCheck.later` | Checked after what comes before it | Si controlla dopo quello che viene prima | 19 |
| `engineCheck.program.cannot-ask` | It is there, but this app cannot start this kind of installation | C’è, ma questa app non può avviare questo tipo di installazione | 19 |
| `engineCheck.program.no-answer` | It is there, and gave no answer | C’è, ma non ha risposto | 19 |
| `engineCheck.version.odd` | {version}. This app cannot compare it with the versions that it knows | {version}. L’app non può confrontarla con le versioni che conosce | 19 |
| `engineCheck.version.unproven` | {version}. Which is the first version that is enough has not been proven yet | {version}. Non è ancora provato qual è la prima versione che basta | 19 |
| `engineCheck.signIn.yes` | Claude Code says that somebody is signed in | Claude Code dice che qualcuno è entrato | 19 |
| `engineCheck.signIn.no` | Claude Code says that nobody is signed in | Claude Code dice che nessuno è entrato | 19 |
| `engineCheck.signIn.no-answer` | Claude Code did not say whether somebody is signed in | Claude Code non ha detto se qualcuno è entrato | 19 |
| `engineCheck.core.elsewhere` | Installed only for another folder | Installato solo per un’altra cartella | 19 |
| `engineCheck.core.broken` | On, but Claude Code found a problem in it: whether its checks work is not known | Acceso, ma Claude Code vi ha trovato un problema: non è noto se i suoi controlli funzionano | 19 |
| `engineCheck.core.unreadable` | Not found, but a part of the list could not be read | Non trovato, ma una parte dell’elenco non si è potuta leggere | 19 |
| `engineCheck.core.no-list`<br>`engineCheck.departments.no-list`<br>`engineCheck.others.no-list` | Claude Code gave no list of its plugins | Claude Code non ha dato l’elenco dei suoi plugin | 19 |
| `engineCheck.departments.same` | {version}, the same for all that are on | {version}, la stessa per tutti quelli accesi | 19 |
| `engineCheck.departments.different` | From {version} to {last}: not the same for all | Dalla {version} alla {last}: non è la stessa per tutti | 19 |
| `engineCheck.departments.not-written` | Claude Code does not say the version of at least one | Claude Code non dice la versione di almeno uno | 19 |
| `engineCheck.departments.not-said` | Claude Code does not say whether at least one is on | Claude Code non dice se almeno uno è acceso | 19 |
| `engineCheck.departments.broken` | Claude Code found a problem in at least one that is on | Claude Code ha trovato un problema in almeno uno di quelli accesi | 19 |
| `engineCheck.departments.unreadable` | A part of the list could not be read: one of them may be missing here | Una parte dell’elenco non si è potuta leggere: qui può mancarne uno | 19 |
| `engineCheck.others.some-unsaid` | {on} switched on, {off} not. On or off is not known: {unsaid} | Accesi: {on}. Non accesi: {off}. Non è noto se sono accesi: {unsaid} | 19 |
| `engineCheck.others.unreadable` | Found: {count}. A part of the list could not be read | Trovati: {count}. Una parte dell’elenco non si è potuta leggere | 19 |
| `engineCheck.others.moments` | Whether they check the same moments as ours is not known here: the checks on Home say it. | Qui non è noto se controllano gli stessi momenti dei nostri: lo dicono i controlli della pagina Inizio. | 19 |
| `engineCheck.at` | Checked on {time}. | Controllato: {time}. | 19 |
| `engineCheck.at.project` | Checked on {time}, for this project. | Controllato: {time}, per questo progetto. | 19 |
| `engineCheck.at.home` | Checked on {time}, for your home folder: no project is open. | Controllato: {time}, per la tua cartella personale: nessun progetto è aperto. | 19 |
| `engineCheck.asked` | What this app asked | Che cosa ha chiesto l’app | 19 |
| `engineCheck.asked.explain` | Only these three questions, and no agent was started. Of the second this app takes only yes or no: what it prints is not read, because it can hold your account. | Solo queste tre domande, e nessun agente è partito. Della seconda l’app prende solo il sì o il no: ciò che stampa non viene letto, perché può contenere il tuo account. | 19 |
| `engineCheck.asked.key` | A key that you keep in a variable is not passed on by this app, so it does not count here as a sign-in. | Una chiave che tieni in una variabile non viene passata da questa app, quindi qui non conta come accesso. | 19 |
| `engineCheck.meanwhile.tasks` | The tasks from Jira and GitHub | Le attività da Jira e GitHub | 19 |
| `engineCheck.silent` | Whether the engine is ready is not known | Non so se il motore è pronto | 19 |
| `engineCheck.silent.explain` | Claude Code did not answer within 10 seconds. It may be busy: that does not mean that it is missing. | Claude Code non ha risposto entro 10 secondi. Può essere occupato: non vuol dire che manchi. | 19 |
| `engineCheck.stopped.explain` | Claude Code is there, but it ended without saying its version. Nothing was changed. | Claude Code c’è, ma si è chiuso senza dire la versione. Niente è cambiato. | 19 |
| `engineCheck.before` | The check before this one was made on {time}. | Il controllo prima di questo: {time}. | 19 |

## E-39, a folder that is still taken

| Key | English | Italian | Answer |
|---|---|---|---|
| `confirm.engine.release.anywhere` | Nobody knows which folder: it could be any of them. | Non si sa quale cartella: può essere una qualsiasi. |  |
| `confirm.engine.release.since` | A program started there on {since}, and may still be at work. | Un programma è partito lì il {since}, e può essere ancora al lavoro. |  |
| `confirm.engine.release.since-unknown` | A program may still be at work there. Nobody knows since when. | Un programma può essere ancora al lavoro lì. Non si sa da quando. |  |
| `confirm.engine.release.look` | Say yes only if you have looked and no Claude Code is running there. | Rispondi sì solo se hai guardato e lì non c’è nessun Claude Code in funzione. |  |
| `confirm.engine.release.damage` | Two programs in one folder at the same time can damage the work. Your name and the time are written down. | Due programmi insieme nella stessa cartella possono rovinare il lavoro. Il tuo nome e l’ora vengono annotati. |  |
| `confirm.engine.phase.draft` | It was preparing a draft. | Stava preparando una bozza. |  |
| `confirm.engine.phase.analysis` | It was doing the analysis. | Stava facendo l’analisi. |  |
| `confirm.engine.phase.analysis-changes` | It was correcting the analysis. | Stava correggendo l’analisi. |  |
| `confirm.engine.phase.tests` | It was writing the tests. | Stava scrivendo i test. |  |
| `confirm.engine.phase.code` | It was writing the code. | Stava scrivendo il codice. |  |
| `confirm.engine.phase.documents` | It was writing the documents. | Stava scrivendo i documenti. |  |
| `confirm.engine.phase.checks` | It was checking the work. | Stava controllando il lavoro. |  |
| `confirm.engine.phase.changes` | It was making the changes that were asked for. | Stava facendo le modifiche richieste. |  |
| `confirm.engine.phase.prepare-release` | It was preparing the release. | Stava preparando il rilascio. |  |

## No drawing: the yes to an agent, and to the first run

| Key | English | Italian | Answer |
|---|---|---|---|
| `confirm.engine.allow.title` | Allow {tool}, this once? | Consentire {tool}, solo questa volta? |  |
| `confirm.engine.allow.once` | An agent asks for this. The yes is for this time only. | Lo chiede un agente. Il sì vale solo per questa volta. |  |
| `confirm.engine.first.title` | Let agents work in this project? | Far lavorare gli agenti in questo progetto? |  |
| `confirm.engine.first.account` | Claude Code works in a copy of the project, with your account and at your cost. | Claude Code lavora in una copia del progetto, con il tuo account e a tue spese. |  |
| `confirm.engine.first.left-out` | Claude Code is told to use your settings only. It leaves out what the project brings for it: settings, commands that run by themselves, skills and agents, and written instructions. | A Claude Code viene detto di usare solo le tue impostazioni. Lascia fuori quello che il progetto porta per lui: impostazioni, comandi che partono da soli, skill e agenti, e istruzioni scritte. |  |

## Lines of the history of the app (no screen of the parts; near E-38)

| Key | English | Italian | Answer |
|---|---|---|---|
| `log.tasks.create` | Create a task on this computer | Creare un’attività su questo computer |  |
| `log.tasks.former` | Look for the tasks of a folder that was renamed or moved | Cercare le attività di una cartella rinominata o spostata |  |
| `log.tasks.bring` | Bring the tasks of a folder that was renamed or moved | Riportare le attività di una cartella rinominata o spostata |  |
| `log.tasks.refuse` | Remember that a folder was another project | Ricordare che una cartella era un altro progetto |  |
| `log.taskImport.ways` | Asked the platform what can be imported | Chiesto alla piattaforma che cosa si può importare |  |
| `log.taskImport.state` | Looked at how far an import is | Guardato a che punto è un’importazione |  |
| `log.taskStates.preview` | Showed what would be written for the states | Mostrato che cosa si scriverebbe per gli stati |  |
| `log.taskStates.save` | Saved the states in a file of the project | Salvati gli stati in un file del progetto |  |
| `log.taskFacts.open` | Opened the page of a task | Aperta la pagina di un’attività |  |
| `log.documents.look` | Look at what the documents say | Uno sguardo a che cosa dicono i documenti |  |
| `log.documents.show` | Show a document in its folder | Un documento mostrato nella sua cartella |  |
| `log.analysis.type` | Save what is being written in an analysis | Salvare ciò che si scrive in un’analisi |  |
| `log.analysis.back` | Put a part of an analysis back | Rimettere una parte di un’analisi com’era |  |
| `log.analysis.join` | Join corrections with a newer version | Unire le correzioni a una versione più nuova |  |
| `log.analysis.discard` | Throw corrections of an analysis away | Buttare via le correzioni di un’analisi |  |
| `log.analysis.save` | Save a version of an analysis | Salvare una versione di un’analisi |  |
| `log.analysis.prepare` | Look at what would be sent of an analysis | Guardare che cosa verrebbe mandato di un’analisi |  |
| `log.analysis.send` | Send a version of an analysis | Mandare una versione di un’analisi |  |
| `log.analysisApproval.read` | Read the answers to an analysis | Leggere le risposte a un’analisi |  |
| `log.analysisApproval.approve` | Approve a version of an analysis | Approvare una versione di un’analisi |  |
| `log.analysisApproval.drop` | Keep an approval that was being taken back | Tenere un’approvazione che si stava ritirando |  |
| `log.taskTake.read` | Read who has a task, and showed what taking it changes | Ha letto chi segue un'attività e mostrato che cosa cambia a prenderla |  |
| `log.taskTake.look` | Looked whether a change of a task arrived | Ha controllato se una modifica di un'attività è arrivata |  |
| `log.taskCreate.ways` | Asked the platforms where a new task can go | Chiesto alle piattaforme dove può andare un’attività nuova |  |
| `log.taskCreate.open` | Read what was sent and is not over | Letto ciò che è stato mandato e non è finito |  |
| `log.taskCreate.prepare` | Read the platform to show a new task before it is sent | Letta la piattaforma per mostrare un’attività nuova prima di mandarla |  |
| `log.taskCreate.prepareParts` | Read the platform to show the parts of a task before they are sent | Letta la piattaforma per mostrare le parti di un’attività prima di mandarle |  |
| `log.taskCreate.keepParts` | Create the parts of a task on this computer | Creare le parti di un’attività su questo computer |  |
| `log.taskCreate.resume` | Show what is left of a task that was sent | Mostrare ciò che resta di un’attività mandata |  |
| `log.taskCreate.look` | Look on the platform for a task that was sent | Cercare sulla piattaforma un’attività mandata |  |
| `log.taskCreate.itIsThis` | Say which task is the one that was sent | Dire quale attività è quella mandata |  |
| `log.taskCreate.letGo` | Stop waiting for a task that was sent | Smettere di aspettare un’attività mandata |  |
| `log.taskSync.state` | Looked at what is to be sent of a task | Guardato che cosa c’è da inviare di un’attività |  |
| `log.taskSync.choose` | Chose what to keep of a task that changed on both sides | Scelto che cosa tenere di un’attività cambiata da due parti |  |
| `log.taskSync.drop` | Threw a change to a task away | Buttato via un cambio a un’attività |  |
| `log.taskSync.prepare` | Prepared what to write on the platform | Preparato che cosa scrivere sulla piattaforma |  |
| `log.taskSync.look` | Looked at how a write ended | Guardato come è finita una scrittura |  |
| `log.taskSync.letGo` | Let a write go that nobody knows the end of | Lasciata andare una scrittura di cui non si sa la fine |  |
| `log.taskRules.read` | Read what happens by itself in this project | Letto che cosa succede da solo in questo progetto |  |
| `log.taskRules.choose` | Changed for this person what happens by itself | Cambiato per questa persona che cosa succede da solo |  |
| `log.taskRules.preview` | Showed what would be written in the rules of the group | Mostrato che cosa si scriverebbe nelle regole del gruppo |  |
| `log.taskRules.save` | Saved the rules of the group in a file of the project | Salvate le regole del gruppo in un file del progetto |  |
| `log.jira.read` | Looked at the name of the key for Jira | Guardato il nome della chiave per Jira |  |
| `log.jira.save` | Kept the name of a key for Jira | Tenuto il nome di una chiave per Jira |  |
| `log.result.read` | Read the result of a task | Letto il risultato di un'attività |  |
| `log.engineCheck.look` | Check whether the engine is ready | Controllare se il motore è pronto |  |
| `log.engineCheck.guide` | Open the guide of Claude Code | Aprire la guida di Claude Code |  |
| `log.worker.read` | Read what a worker delivered | Leggere che cosa ha consegnato un lavoratore |  |
| `log.handoffs.read` | Read what the agents handed over | Leggere che cosa si sono consegnati gli agenti |  |
