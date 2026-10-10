# Formats of the exchange files

Everything happens in the `resources/ai/` folder of the project. Each file has **one author only**.

```
resources/ai/
  lock.yaml          written by you (Claude): "I am working on the text"
  lock-ack.yaml      written by PersonalVision: "received" or "the author takes back control"
  proposals/
    2026-10-03-1402-a1f3.yaml    a batch of proposals (written once, by you)
  decisions.yaml     written by PersonalVision: what the author accepted or refused (do not touch it)
  archive/           batches that are fully dealt with (do not touch it)
```

Create the folders that are missing. Every write is done in two steps: a hidden file `.NAME.tmp` in the same folder, then a rename.

The **keys** are always the ones shown here, in English. The **free texts** (`task`, `request`, `why`) are written in the author's language. The sample manuscript below is a French novel: the `after` and `why` of your own changes follow the language of **your** manuscript and of **your** author.

## lock.yaml

```yaml
version: 1
session: a1f3                        # 4 characters, chosen by you
by: Claude
task: Relecture du chapitre 2        # shown to the author in a banner (in the author's language)
started: 2026-10-03T14:02:11+02:00
expires: 2026-10-03T14:12:11+02:00   # in 10 minutes; push it back if you will be long
```

Dates are in ISO 8601 format with the time zone (`date -Iseconds`, `Get-Date -Format o`). A lock whose `expires` has passed is ignored by PersonalVision, which, when it is open, removes the file itself. So, to lift your lock when you have no way to delete a file, **write it again with an `expires` in the past** (the real time now minus a minute) and read it back.

## lock-ack.yaml (read only)

```yaml
session: a1f3
state: locked      # or "revoked": the author has taken back control, stop
at: 2026-10-03T14:02:12+02:00
```

Look at it for your session. A `lock-ack.yaml` of another session is not for you.

## proposals/YYYY-MM-DD-HHMM-<session>.yaml

```yaml
version: 1
session: a1f3
by: Claude
created: 2026-10-03T14:05:40+02:00
request: "Relis le chapitre 2 et allège le style"
changes:
  - id: c1
    file: 02-la-traversee.md
    scene: "-4- La tempête"
    around_before: "sous la coque, comme "
    before: "une bête qui se réveille"
    after: "une bête qu’on tire du sommeil"
    around_after: ", et il serra"
    why: "Évite « se réveille », déjà utilisé plus haut."
  - id: c2                              # deletion: empty after
    file: 02-la-traversee.md
    scene: "-4- La tempête"
    around_before: "Les vagues montaient "
    before: "déjà "
    after: ""
    around_after: "plus haut"
    why: "« déjà » alourdit la phrase."
  - id: c3                              # addition: empty before
    file: 02-la-traversee.md
    scene: "-4- La tempête"
    around_before: "dans la pénombre"
    before: ""
    after: ", le souffle court"
    around_after: ", puis il regarda"
    why: "Rappelle la fatigue physique."
```

Validation rules (a batch that breaks one is refused as a whole by PersonalVision):

- `id`: letters, digits, `-` and `_`, unique within the batch.
- `file`: the name of a `.md` chapter, with no folder. PersonalVision finds it even if its number has changed.
- `scene`: not empty. The scene is recognised by its title, and by its number when two scenes have the same title.
- `before` and `after` different. An addition (`before` empty) needs `around_before` or `around_after`.
- The text of a footnote is found like the text of the scene it belongs to (a passage must be found exactly once in the scene, its notes included). A field never holds a footnote call (`[^label]`), and `before` must not cover one.
- No field contains an empty line (a proposal stays within one paragraph). Each field is at most 2000 characters long.
- `around_before`, `before` and `around_after` are the text as it reads (any `*` is ignored when looking for the place); for the proposal to be taken into account, their sequence must be found **exactly once** in the scene, otherwise it is marked obsolete.
- At most 500 changes per batch.

## The draft (for the `propose` command)

The same format as the batch, but only `request` and `changes`; the command adds the version, the session, the date and the file name.

```yaml
request: "Relis le chapitre 2 et allège le style"
changes:
  - id: c1
    file: 02-la-traversee.md
    scene: "-4- La tempête"
    around_before: "sous la coque, comme "
    before: "une bête qui se réveille"
    after: "une bête qu’on tire du sommeil"
    around_after: ", et il serra"
    why: "Évite « se réveille », déjà utilisé plus haut."
```

## The text of the project

```markdown
# Chapitre 2 – La traversée

## -4- La tempête

Le vent tourna avant midi. Aldric sentit la mer changer sous la coque…

* * *

## -5- Le naufragé

À l'aube, on repêcha un homme…
```

One chapter per file, `NN-title-of-the-chapter.md`; a line `* * *` is an asterism (not a scene); a line that starts with `- ` is an item of a list of bullets (an item is a paragraph for you: propose changes to its text, never to the `- `); a call `[^label]` in a paragraph is the call of a **footnote**, and the lines `[^label]: text` at the end of the scene are the notes (the next paragraphs of a note are indented by four spaces): a note is text you may propose changes to, with its scene (see SKILL.md), but a call or the start of a definition is not text, so never write one in a field; a line `&nbsp;` alone is an empty paragraph (the author's mark for a short ellipse): leave it where it is; a line `<!-- raw -->` starts a raw text, text that is not in a scene yet (no title, no number): do not propose changes to it, and leave its line alone. A file that is only a raw text, with no chapter title, is not a chapter. `resources/` holds the settings of the project (`project.yaml`, `styles.yaml`), `little-darlings/` (cut texts) and `ai/`. Do not modify them. You may **read** `project.yaml`: its key `language` (`fr` or `en`; missing means French) is the language of the manuscript.

The headings `# Chapitre N – …` are written with the word "Chapitre" whatever the language of the interface, because it comes from the numbering format of the project: use the heading exactly as it is in the file.
