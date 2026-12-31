# The format of an industry pack

An industry pack is a JSON file that says what an industry expects of a project: the questions to answer, the
records to keep and who owns each. It points at law and standards and contains neither. The schema is
`emberdoor-core/schemas/pack.v5.schema.json`; `emberdoor packs lint <file>` checks what a schema cannot.

A compliance pack (`emberdoor-legal/packs/PACK-FORMAT.md`) holds controls and is a different kind of file.

## What a pack holds

| Field | What it is |
|---|---|
| `pack` | `id`, `kind: "industry"`, `name`, `scope`, `lastReviewed`, `basis` (who read it, or that nobody has), `appliesWhen` (facts, never "always"), `parent` (a pack it adds to), `lawFacts` |
| `questions` | One for each fact the pack uses: the question, who can answer, what changes |
| `references` | Each names one thing: a `law` control of an installed compliance pack, a `standard` of `pendingStandards`, or a `title` with its `source` and `checkedOn` |
| `pendingStandards` | Title, publisher, address. An edition nobody read is `"unknown"`, with what was tried in `searched` |
| `records` | What the industry expects: `ownerRole`, where to `locate` it (`globs`, a question to `ask`, or a `decision`; a glob that starts with `.emberdoor/` is read in the state folder under each of its names), `repoObservable`, `freshness`, `staleWhen`, `check` |
| `decisions` | Questions only a person answers. `blocks` is `release`, `hardware` or `nothing`; `refuses` are the answers that hold too; `settles` is the fact an answer settles; `each: "hazard"` asks for one record per hazard |
| `lenses` | One or two sentences for an agent that exists already. No industry adds an agent |
| `glossary` | Terms in our own words, with what they are not. They become candidates for the memory curator |
| `detect` | Files that suggest a fact. They never set it |
| `routes` | The documents a route expects, as labels: `human` or `derivable` |
| `forbiddenClaims` | Phrases of public text that only a person or a body may say |
| `data` | What a check of the pack reads: the columns of its registers, its dated values |
| `boundary` | What the pack never does, and what it does not cover |
| `scale` | What one person working alone needs |

## Facts

An industry pack may name the facts of `PACK-FORMAT.md` and these. A fact is true, false or unknown, and unknown
is a question.

| Namespace | Facts |
|---|---|
| `sector.` | `life-sciences`, `medical-device`, `robotics`, `automotive`, `aerospace`, `retail`, `consumer-goods`, `media`, `logistics`, `real-estate`, `construction`, `agriculture`, `food` |
| `product.` | `medical-purpose`, `physical-actuation`, `safety-function`, `embedded-firmware`, `autonomous-mobile`, `aerial`, `learning-component` |
| `data.` | `real-patient` |
| `users.` | `near-machine` |
| `org.` | `gxp-system` |

## Checks a record can name

| `check` | What it reads |
|---|---|
| `register` | A CSV or JSON list, against the columns in `data.registers` under the same id. Kinds of column: `date`, `past-date`, `expiry`, `amount`, `gtin`, `shipping-unit`, `project-file` |
| `lots` | Lots made from other lots, one step back and one step forward |
| `model-files` | Building models: the schema version each file declares |
| `lifecycle`, `hazards` | The two traces |
| `fixtures`, `exchange`, `code-systems`, `model`, `computerised-system` | The records of health software |
| `security`, `management-system` | A threat model and an address for reports; records another department keeps |
| `simulation`, `workspace`, `firmware` | The records of robots and firmware |

A finding names a line and a column and never prints what the cell holds.

## Rules the lint applies

- A control, or a field that could hold the text of a law or a standard, is refused.
- Each fact a pack uses has a question. Each reference is used by name and resolves.
- `lawFacts` lists the facts whose legal controls the pack must link: every control of an installed pack that asks
  for one of them has its row, and both counts are printed.
- A lens names an agent that exists. Its size is printed; `industry.lensMaxTokens` sets a limit if you want one.
