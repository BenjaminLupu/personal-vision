# Formats of the exchange files

Everything happens in the `resources/revisions/` folder of the project. Each file has **one author only**.

```
resources/revisions/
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
expires: 2026-10-03T14:32:11+02:00   # in 30 minutes; push it back at each long step, lift it only when all the work is done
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
- A **title** (`title: scene`, `chapter` or `project`; see below): `before` is the current title (it must be exactly the one in the file, without its number: for a scene `La tempête` for `## -4- La tempête`; for a chapter `La traversée` for `# Chapitre 2 – La traversée`; for the novel the `title` of `project.yaml`), `after` the new one, on one line and not empty; `before` is not empty or `…`; no `around_before` or `around_after`. The title of a part cannot be proposed yet.
- `around_before`, `before` and `around_after` are the text as it reads (any `*`, and any tag `<sup>`, `<span class="scream">`, `<small>` or their closing tags, is ignored when looking for the place); for the proposal to be taken into account, their sequence must be found **exactly once** in the scene, otherwise it is marked obsolete.
- At most 500 changes per batch.

A change of a **title** has a `title` key (`scene`, `chapter`, `project`) and no words around:

```yaml
  - id: c4                              # the title of a scene
    file: 02-la-traversee.md
    scene: "-4- La tempête"
    title: scene
    before: "La tempête"
    after: "L’orage"
    why: "Le mot « tempête » est déjà dans le titre du chapitre."
  - id: c5                              # the title of the chapter of `file`
    file: 02-la-traversee.md
    scene: "[chapter]"
    title: chapter
    before: "La traversée"
    after: "Le passage"
    why: "…"
  - id: c6                              # the title of the novel (`file`: any chapter)
    file: 01-le-depart.md
    scene: "[project]"
    title: project
    before: "Le Grand Large"
    after: "La Haute Mer"
    why: "…"
```

## Comments (doubts and repetitions)

A batch, and a draft, may hold a list `comments` beside `changes` (which is `[]` when there is nothing to propose). PersonalVision makes each one a comment of the project, signed by the `by` of the batch, once; a batch that only holds comments is then archived. What to comment is in SKILL.md.

```yaml
changes: []
comments:
  - id: d1                               # unique in the batch, different from the ids of the changes
    file: 02-la-traversee.md
    scene: "-4- La tempête"
    around_before: "Aldric, "
    text: "vingt ans"                    # the commented words, copied exactly, without the "*" marks
    around_after: " à peine"
    body: "Au chapitre 1 (scène « Le port »), il dit en avoir trente. Lequel est juste ?"
  - id: d2                               # on a title: `text` empty = the whole title, else words of it
    file: 02-la-traversee.md
    scene: "[chapter]"
    title: chapter
    text: ""
    body: "…"
```

Validation rules: `id`, `file`, `scene` as for a change; `body` not empty (several paragraphs are allowed); `text` not empty (except for a whole title), within one paragraph; `around_before + text + around_after` found **exactly once** in the scene, its footnotes included (no `note` key to give); each field at most 2000 characters; at most 500 comments.

## The dictionary (the `word` command)

```
PV --cli word mangeaient
mangeaient: in the dictionary
  lemma manger (frequency 6 of 9: 0 very rare, 9 very common)
    mangeaient = verb indicative imperfect 3pl
```

Tags of the forms: `verb`, `noun`, `adjective`, `adverb`, `proper noun`, `pronoun`, `grammatical word` (preposition, determiner, conjunction…), `masculine`, `feminine`, `singular` (`sg`), `plural` (`pl`), the persons `1sg 2sg 3sg 1pl 2pl 3pl`, and for a verb `infinitive`, `present participle`, `past participle`, `indicative present`, `indicative imperfect`, `indicative simple past`, `indicative future`, `conditional present`, `subjunctive present`, `subjunctive imperfect`, `imperative present`. A form that serves two tenses or two persons lists them all (`indicative present subjunctive present 1sg 3sg`). A form may carry a note: `[rectified spelling of 1990]` or `[rare or tolerated spelling]`. A word that is not there prints `not in the dictionary` and, when it finds some, `near:` and the words that are near it.

## The draft (for the `propose` command)

The same format as the batch, but only `request`, `changes` and, when there are some, `comments`; the command adds the version, the session, the date and the file name.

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

## comments.yaml (read only)

**You never write this file**, even for your own comments: they go in your batch (see "Comments" above).

The comments left on the text, by the author or by others, in `resources/comments.yaml`. **You never write it.** A comment can be on a passage of a scene or of a footnote, on words of a title or on a whole title.

```yaml
version: 1
comments:
  - id: cfk3p9a1
    by: Marie                              # who wrote it (a name as it was typed, or as Word has it)
    at: 2026-10-10T08:04:05Z               # when (ISO 8601)
    body: "Je ne comprends pas pourquoi il hésite ici."
    edited: 2026-10-11T09:00:00Z           # only when the text was changed afterwards
    word_key: w1qpidvd                     # only on a comment that comes from a Word document
    file: 02-la-traversee.md               # the chapter file
    scene: "-4- La tempête"                # the scene, as written in the file (empty for a title of chapter or of the project)
    around_before: "sous la coque, comme "
    text: "une bête qui se réveille"       # the commented words; empty: a point, or a whole title
    around_after: ", et il serra"
    paragraph: 2                           # the rank of the paragraph in the scene when it was made (from 0), only a hint
    span: 3                                # only when the passage runs over several paragraphs: how many
    done: true                             # the thread is closed (resolved); missing: open
    closed_by: Benjamin
    closed_at: 2026-10-12T10:00:00Z
    replies:                               # the discussion, in order (a reply is never answered itself)
      - id: cq81x2b4
        by: Benjamin
        at: 2026-10-10T20:15:00Z
        body: "C’est voulu : il a peur."
```

- `title`: `scene`, `chapter` or `project` when the comment is on a **title**: the title of the scene named by `scene`, the title of the chapter of `file`, or the title of the novel. With `text` empty it is about the whole title, otherwise about those words of the title. A comment on the title of the project has no `file`; one on the title of a chapter has no `scene`.
- `note`: the label of the footnote (for example `n3`) when the passage is in a footnote of the scene instead of in its text.
- A comment can be about a passage over **several paragraphs** of a scene or of a footnote: `span` says how many, and `text` holds them with a blank line between (`around_before` is in the first one, `around_after` in the last). A proposal you make from such a comment still stays inside one paragraph: make one per paragraph.
- The passage is found like the place of a proposal: `around_before + text + around_after` is the text as it reads, once in the scene (`paragraph` tells two identical places apart). A passage that is not found any more makes the comment one "to attach": say so, do not guess.
- A file that is missing, or an empty `comments` list, means there is no comment.

## The text of the project

```markdown
# Chapitre 2 – La traversée

## -4- La tempête

Le vent tourna avant midi. Aldric sentit la mer changer sous la coque…

* * *

## -5- Le naufragé

À l'aube, on repêcha un homme…
```

One chapter per file, `NN-title-of-the-chapter.md`; a line `* * *` is an asterism (not a scene); a file whose `# title` is "Partie 2 – Title" and that has a line `<!-- part -->` right under it is a **part**: a separator between chapters, with no text and no scene (nothing to read or to propose there); a line `<!-- unnumbered -->` right under the `# title` marks an **unnumbered chapter** (a prologue, an interlude, an epilogue): a chapter that has a title and no number, with its scenes as any chapter; its heading has no "Chapitre N –" in front of the title, so use it exactly as it is; a line `<!-- sceneless -->` right under the `# title` marks a **text without scenes** (a foreword, a preface, acknowledgements: an unnumbered chapter whose text is written directly under its title, with no scene headings): its text is **one block with no heading**, and it is named `[text]` in a proposal (`"scene": "[text]"`); a line `<!-- epigraph -->` starts an **epigraph** (a short quotation at the head of a chapter or of the book, with no title and no number: it is not a scene, but it is text like any other, and a proposal can be about it: it is named `[epigraph]` in a proposal, `[epigraph 2]` for the second one of the same file); a line that starts with `- ` is an item of a list of bullets (an item is a paragraph for you: propose changes to its text, never to the `- `); a call `[^label]` in a paragraph is the call of a **footnote**, and the lines `[^label]: text` at the end of the scene are the notes (the next paragraphs of a note are indented by four spaces): a note is text you may propose changes to, with its scene (see SKILL.md), but a call or the start of a definition is not text, so never write one in a field; `<sup>…</sup>` is a **superscript** ("1<sup>er</sup>", "XIV<sup>e</sup>"): it is formatting, not text, so leave the tags out of `around_before`, `before` and `around_after`, and keep them in `after` when the new text must be in superscript; the same goes for `<span class="scream">…</span>` (someone shouts: the author writes the words as they are and PersonalVision shows them in capitals: do not write them in capitals yourself) and for `<small>…</small>` (the voice is lowered: nested up to three times, each a step smaller; the author's mark for someone who speaks lower and lower); a line `&nbsp;` alone is an empty paragraph (the author's mark for a short ellipse): leave it where it is; a line `<!-- raw -->` starts a raw text, text that is not in a scene yet (no title, no number): do not propose changes to it, and leave its line alone. A file that is only a raw text, with no chapter title, is not a chapter. `resources/` holds the settings of the project (`project.yaml`, `styles.yaml`), the comments (`comments.yaml`, read only, see above), `little-darlings/` (cut texts) and `ai/`. Do not modify them. You may **read** `project.yaml`: its key `language` (`fr` or `en`; missing means French) is the language of the manuscript.

The headings `# Chapitre N – …` are written with the word "Chapitre" whatever the language of the interface, because it comes from the numbering format of the project: use the heading exactly as it is in the file.
