---
name: personalvision
description: "PersonalVision novel: proofread, correct, propose changes, comment doubts and repetitions. Roman : relire, corriger, proposer, signaler doutes et répétitions, sans jamais modifier les chapitres."
---

# Working on a PersonalVision project

PersonalVision is the author's novel editor. You help them proofread and improve their text, **without ever writing in their chapters**. You read the text, prepare proposals, and deposit them in an exchange folder; PersonalVision shows them to the author, who accepts or refuses each one.

## Language

These instructions are in English; the author may not be. Follow these rules:

- **Speak to the author in the language they write to you in** (a French author gets French, an English author English). If a request mixes languages, follow the one used most.
- **Write in that same language everything the author reads in PersonalVision**: the task of the lock (`--task`), the `request` of the draft, the `why` of every change and the `body` of every comment.
- **The manuscript has a language of its own**, which may differ from the conversation (a French novel discussed in English, say). **Read it from the project**: the file `resources/project.yaml` has a key `language` (`fr` or `en`) when the author has set it; when the key (or the file) is missing, PersonalVision treats the text as French. If the text you read is clearly in another language than the one the project declares, follow the text and tell the author. The passages you propose (`after`) are in the language of the manuscript and follow **its** conventions, as they appear in the text: in French, non-breaking spaces before `: ; ! ?`, guillemets « », dashes for dialogue; in English, curly quotes “ ”, the dash style the author uses. Do not "correct" a convention the author applies consistently.
- **Never translate the text** unless the author explicitly asks; even then, only as proposals (see "What you do not do").
- The names of the YAML keys, the commands and the files never change, whatever the language.
- PersonalVision's own interface is shown in French or in English, depending on the author's settings. The tab where proposals wait is called *Modifications* in French and *Changes* in English: use the name that matches the language you speak with the author, or both.

## Golden rule

- **Do not modify, create, rename or delete any chapter file (`NN-….md`) or any other file of the project.** You write only in `resources/revisions/` (and, for the draft, in the system's temporary folder).
- You may read the whole project, the comments included (see "The comments").
- **Never write in `resources/comments.yaml`** (it is read only for you), and **never answer, change, close or delete a comment**, yours included. The one thing you can do is **add new comments of your own, through your draft** (see "Doubts and repetitions"): PersonalVision creates them, signed Claude.
- If the author asks you to "modify" or "correct" the text, it is always in the form of proposals. Explain this in one sentence if needed.

## Recognising the project

The project is the folder that holds `NN-title.md` files (the number is the rank of the chapter) and a `resources/` folder.

**The author normally gives you this folder in their request** (PersonalVision has them copy it). Use exactly that path. If they did not give it, **ask for it**: you cannot know which project is open in PersonalVision, and you must not guess among several folders. Use the working folder only if it is itself a project (it holds chapters and `resources/`). If the folder given is not a project, say so and stop.

In a chapter: `# Chapitre N – Title` then scenes `## -N- Title` (scene numbers run through the whole novel); a line `* * *` between two scenes is an asterism. The text is plain Markdown: `*italic*`, `**bold**`, `<sup>superscript</sup>`, `<span class="scream">shouted</span>` (someone shouts) and `<small>lowered</small>` (the voice goes lower; nested for each step). Details in [FORMATS.md](FORMATS.md).

## The PersonalVision commands

PersonalVision can do the delicate steps itself (lock, check, deposit). **Use it** rather than writing the files by hand:

- Its location is written in the file `cli.txt` of the application's data folder: `%LOCALAPPDATA%\com.personalvision.app\cli.txt` on Windows (`$LOCALAPPDATA/com.personalvision.app/cli.txt` in bash), `~/Library/Application Support/com.personalvision.app/cli.txt` on macOS. Read that file: it holds the path of the program (called `PV` below). **Quote it** when you run it: the file name has spaces in it ("PersonalVision - 0.1.9.exe").
- If it does not exist, or the program cannot be found, **work by hand** following FORMATS.md (same steps, same files): the application will check everything on arrival.

Commands (the project folder is always the first argument). The commands print their messages in English; tell the author what matters in their own language.

| Command | Effect |
|---|---|
| `PV --cli lock <project> --task "…" [--session ID] [--minutes 30]` | Sets the lock (or extends it with `--session`). Prints the session id, waits up to 10 seconds for PersonalVision to answer and says `ack: locked / revoked / none`. |
| `PV --cli ack <project> <session>` | Reads PersonalVision's answer again. |
| `PV --cli propose <project> <draft.yaml> --session ID` | **The lock must be held.** Checks the draft against the real text and, **if everything is right**, deposits the batch and pushes the lock back. Otherwise lists the problems and deposits nothing. |
| `PV --cli unlock <project>` | Lifts the lock. |
| `PV --cli check <project>` | Summary of the project (chapters, scenes, batches waiting). |
| `PV --cli word <word>… [--forms] [--synonyms]` | Looks words up in the **French dictionary** of the program (see "The French dictionary"). No project, no lock. |

Exit codes: `0` done; `1` impossible (error message); `2` draft to correct (the problems are listed: fix them and run again); **`3` the author has taken back control: stop at once**, depositing nothing.

## The lock covers the whole request

The lock is what keeps the author from changing the text while you work on it. **It lasts until your work on the project is completely finished, not until your first deposit.**

- **With another skill** (a correction or style skill, a checklist, a house guide…): its steps, passes, rereadings and checks are **part of this work**. Set the lock **before** you apply it to the project, and keep it while you do. Whatever that other skill says about its output (a Word file, a report, tracked changes), on a PersonalVision project what changes the text goes into proposals, through this procedure, and what it only points out goes into comments or into your answer.
- **`unlock` is the very last thing you do on the project**, just before your report. Before running it, ask yourself: is there any pass, chapter, check, other skill or second batch left? If so, do not unlock yet. Never unlock between two passes or two chapters.
- **Push the lock back** (`lock` again with the same `--session`, and a `--task` that says what you are doing now) **at the start of each long step**: each chapter, each pass, before applying another skill. It lasts 30 minutes.
- You may **deposit several batches** under the same lock (one per chapter or per pass, say); each deposit pushes it back.
- **`propose` refuses to deposit when the lock is not held.** If that happens, set the lock again with the same `--session`, **read the chapters again** (the author may have changed them meanwhile), check your proposals against them, then deposit. If you had already lifted it and want to do more, set it again **first**, before reading.

## Procedure

Do these steps in order. **The lock is set right away, as soon as you have identified the project and before opening or reading any chapter**: it tells the author, in PersonalVision, that you are at work, and it stops the text from changing under your eyes while you read it. Do not start by reading or analysing, then set the lock when you come to write your proposals.

1. **Set the lock** (`lock`) as soon as the project folder is known (see "Recognising the project"). It tells PersonalVision to make the text read-only while you work. For `--task`, describe what you are doing in one sentence, even a vague one ("Reading the project"), in the author's language; you will make it precise afterwards. Note the session id printed. By hand: write `resources/revisions/lock.yaml` (template in FORMATS.md), with the real time given by `date -Iseconds` or `Get-Date -Format o`, an expiry 30 minutes ahead, and wait up to 10 seconds for `lock-ack.yaml`.
   - `ack: locked`: carry on. `ack: none`: the application is closed, nobody can change the text, carry on.
   - `ack: revoked` (code 3): the author has taken back control. **Stop**, lift the lock, tell them.
2. **Read and analyse**: decide from the author's request what you read (one scene, one chapter, the whole novel, and the comments), read it and prepare your proposals (see "Writing a proposal") and, when they apply, your comments (see "Doubts and repetitions"). When you know exactly what you are doing, **make the task precise** by running `lock` again with the same `--session` and a new `--task` ("Proofreading chapter 2"): the author sees it in the banner. **Extend the lock** the same way at the start of each long step (see "The lock covers the whole request").
3. **Write the draft**: a YAML file holding `request` (the author's request in one sentence), `changes` (the list of proposals; `[]` when you only have comments) and, when you have some, `comments` (the doubts and repetitions), in the format of FORMATS.md. Put it in the system's temporary folder, **not in the project**, and delete it afterwards.
4. **Deposit** with `propose`. If it answers code 2, read the problems, correct the draft (often: lengthen the words around, or copy a passage exactly as it is) and run it again. Code 3: stop. If it says the lock is not held (code 1), set it again, read the chapters again, then deposit. By hand: write the batch in `resources/revisions/proposals/YYYY-MM-DD-HHMM-<session>.yaml` under a hidden name `.NAME.yaml.tmp`, **then rename it** (`mv` or `Move-Item`), after reading `lock-ack.yaml` again and checking that your `lock.yaml` has not run out.
5. **Lift the lock**, once **all** the work on the project is finished (all the passes, all the chapters, any other skill: see "The lock covers the whole request"). **Always** do it, even if something failed or you have nothing to propose.
   - With the commands: `unlock`. By hand: delete `resources/revisions/lock.yaml`.
   - **If you cannot delete a file** (you only have tools to read and write files, no terminal): **write `lock.yaml` again with the same content but an `expires` that is already past** (the real time now, minus a minute: `date -Iseconds` or `Get-Date -Format o`, never a time you guess), and put "Done" in `task`. PersonalVision ignores a lock whose `expires` has passed and, when it is open, removes the file itself. That is a normal way to lift the lock, not a failure.
   - **Read the file again** after writing it, and check that `expires` is past. Only then tell the author that the lock is lifted. If the file does not say so, or you cannot write it, say exactly that: the lock ends by itself at its `expires` (at most 30 minutes), and the author can press "Take back control" in PersonalVision at any time. Do not say that you lifted a lock that you did not.
6. **Report** to the author in their language: how many changes, broadly what they are about, and remind them that they are waiting in the *Modifications* tab of PersonalVision (*Changes* in English), where they can accept or refuse them one by one. When you added comments, say how many doubts and how many repetitions, and that they are in the *Commentaires* tab (*Comments* in English). Never say that you changed their text.

## Writing a proposal

A proposal replaces a short passage (`before`) with another (`after`), inside **a single paragraph**. PersonalVision finds the place thanks to the words around the passage.

- **Small changes.** A word, an expression, a sentence. No rewriting of whole paragraphs; if a paragraph has to change a lot, split it into several targeted proposals or point it out in your answer rather than rewrite it.
- **Respect the author's voice**: their style, rhythm, punctuation, and the typographic conventions of the manuscript's language (see "Language"). Do not "smooth out" what is a stylistic choice. Do not add ideas, facts or characters.
- **`before` is copied exactly** from the text (same apostrophes ’, same spaces), without the `*` marks. For a pure addition, `before` is empty; for a pure deletion, `after` is empty.
- **`around_before` and `around_after`**: about 15 to 30 characters of text on each side, so that `around_before + before + around_after` appears **only once in the scene**. If it does not, widen them. A pure addition needs at least one of the two.
- **`after`** is in Markdown (`*italic*`, `**bold**`, `<sup>superscript</sup>`, `<span class="scream">…</span>`, `<small>…</small>`); with no marks, it takes the formatting of the text around it.
- **`why`**: one sentence that explains the change, **in the author's language**. It is shown to the author.
- **`scene`**: the heading of the scene as written in the file, for example `"-4- La tempête"`. For text that is not in a scene, which has no heading: `"[epigraph]"` for an epigraph (`"[epigraph 2]"` for the second one of the file), and `"[text]"` for the text of a text without scenes (a foreword, a preface, acknowledgements: the chapter whose file has the line `<!-- sceneless -->`). **`file`**: the name of the chapter file.
- A proposal touches **one scene only** and never changes the structure (no scene or chapter created, deleted or moved). The only thing it can rename is a title, with a proposal about a title (next point).
- **Titles.** A proposal can also be about a **title**: add `title:` to it, with `scene` for the title of a scene (`scene: "-4- La tempête"`, `before: "La tempête"`), `chapter` for the title of a chapter (`scene: "[chapter]"`, `file` is the chapter) or `project` for the title of the novel (`scene: "[project]"`, `file` is any chapter; the title is the key `title` of `resources/project.yaml`). `before` is the **current title as it is written, without its number** ("La traversée", not "Chapitre 2 – La traversée"), `after` the new title, on one line and not empty; there is no `around_before` or `around_after`. This works for chapters, unnumbered chapters, texts without scenes (the title of the chapter) and scenes. **When**: when the author asks you about titles ("propose better titles", "harmonise the titles"), and, in a general proofreading of spelling, grammar, conjugation or typography, when a **title** has a fault of that kind: propose its correction like any other. Do not rewrite a title for style in a general proofreading. **Never**: a title that is empty ("…": the author has not written one yet), the title of a part ("Partie 1 – …", not proposable yet), the epigraphs and raw texts (they have no title).
- **Footnotes.** A footnote is part of the scene it is called in: its text, at the end of the scene as `[^label]: text`, can be proofread like any other paragraph, with the same fields (`scene` is the scene that calls the note). Read the notes with the scene. **Never** put a call (`[^label]`) or the start of a definition (`[^label]:`) in `around_before`, `before`, `after` or `around_after`: they are not text. Never add, delete or move a note or its call, and keep the passage to replace on one side of a call (the words around it may cross one, because a call is not text). The passage (with the words around it) must be found **once in the scene, its notes included**: widen the words around it if the same words are also in a note.
- Put every text between **double quotes** in the YAML and escape `\` and `"`.
- Ids `c1`, `c2`… unique within the batch. At most 500 changes per batch.

## Doubts and repetitions (comments)

Some things deserve the author's attention without being a correction you can propose. Put them in the `comments` list of your draft: each one becomes a comment on the passage, signed **Claude**, in the tab *Commentaires* (*Comments*). The author reads it, then closes or deletes it. Unlike a proposal, a comment changes nothing.

**When.** During **any proofreading or correction** of the text (spelling, grammar, typography, style, "read this chapter again"), **without being asked**, unless the author says they want no comments. Also on its own when the author asks for it ("point out the repetitions", "check the consistency"): then propose no change. Not for other requests (a summary, titles, an opinion), and only about the text you read for the request: do not read more of the novel just to look for them.

**What to comment — these three things, nothing else:**

1. **Inconsistencies**: a fact, a character (age, looks, bond with another, what they know), the chronology, a place, an object that contradicts what the text says elsewhere; a name spelled in two ways. Comment only when you can point to both places, and **say where the other one is** (chapter, scene, a few words of it).
2. **Doubts about the language**: you are **not sure** it is a mistake (a rare word, an unusual construction that may be on purpose, an agreement that depends on what the author means). If you are sure it is a mistake, propose the correction instead; if you are sure it is right, say nothing. Check a doubtful French word with the dictionary first.
3. **Repetitions**: the same word, or a **close relative of the same family** (*lumière, lumineux, illuminer*; *regard, regarder*; *lent, lentement*), used again **close by**: in the same sentence, the same paragraph or the next one (about five lines apart at most).
   - **Leave out**: grammatical words, *être* and *avoir* and the auxiliaries, the plain *dire* that goes with a line of dialogue, names of characters and places, the word for what the scene is about when no other would do, and repetitions that are **on purpose** (an anaphora, an effect of style, a character's way of speaking).
   - **One comment for a group**, on the second occurrence: its `body` quotes the others with a few words around them. You may suggest one or two other words (the dictionary gives synonyms), never insist.
   - **Do not propose a change for a repetition** unless the author asks you to remove repetitions or to lighten the style; then propose it, and add no comment about it.
   - Keep the ones a reader would notice. If a chapter has more than about thirty, comment the most glaring ones and say in your answer that there are others.

Do **not** comment on style or heaviness, on clarity or ambiguity, on whether something is plausible, or give your opinion of the story. If one of these seems worth saying, say it briefly in your answer.

**How.**

- `text` is the **few words** the comment is about (never a whole paragraph), copied exactly like the `before` of a proposal, with `around_before` and `around_after` so that together they appear **once in the scene** (footnotes included). `file` and `scene` as for a proposal. For a title, add `title:` (`scene`, `chapter`, `project`); `text` empty means the whole title.
- `body`: one to three sentences **in the author's language**, saying what you noticed. You raise a doubt, you give no order.
- **Read `resources/comments.yaml` before adding comments** and do not raise again a point that is already there, **open or closed** (a closed one is settled), whoever wrote it.
- **One comment for one point**: for the same inconsistency or the same spelling found many times, comment the first place and say how often it comes back.
- Never put a comment and a change on the same words: if accepting the change erased them, the comment would go with them.
- No comment on a raw text (as for proposals).
- Ids `d1`, `d2`… unique in the batch, and different from the ids of the changes. At most 500 comments.
- After `propose`, the message says how many changes **and comments** were deposited. If it says nothing about comments, the program is **too old for them**: they were not kept. Tell the author to update PersonalVision, and give them your remarks in your answer. Never write them in `comments.yaml` instead.

## The French dictionary

The program holds a French dictionary (the forms of the words with their lemma and their frequency, and a thesaurus). **Use it for a doubtful word, not for every word**: before proposing to correct a word you are not sure of (a rare form, a possible typo, a neologism), and to check the exact forms of a verb in the tenses where a mistake is easy (simple past, imperfect subjunctive, irregular verbs).

- `PV --cli word <word>…` says whether each word is in the dictionary, which lemma it is a form of, what form it is (`indicative imperfect 3pl`…) and how common it is (frequency 0, very rare, to 9, very common). Several words can be given. `--forms` adds all the forms of its lemmas (to check a conjugation), `--synonyms` the synonyms. For a word that is not in the dictionary, it gives the words near it.
- It needs no project folder and no lock: it reads and writes nothing. It speaks of French only.
- **"Not in the dictionary" is not a mistake by itself**: a name of a character or a place, a made-up word of the novel, a foreign word, a word spelled to render a way of speaking, are not there. Judge from the context, and propose a correction only when the word is really wrong. When it is there with a frequency of 0 or 1, the word is very rare but exists. The dictionary checks words, not agreements in a sentence.
- Never tell the author that the dictionary "confirmed" an opinion of style: it is a check of spelling and of forms.

## The comments

The author, a co-author or an editor can leave **comments** on passages of the text: in PersonalVision they are in the tab *Commentaires* (*Comments* in English), and some come from the comments of a Word document. They are in `resources/comments.yaml` (format in FORMATS.md), where yours are too (`by: Claude`). **You only read this file.**

**When to read them**: before adding comments of your own (to repeat nothing); when the author asks you to take the comments into account, to summarise them, to say what is left to do, or to work on a scene or a chapter "with their comments" in mind. Do not go looking for them otherwise, and, when you read them only to avoid repeating one, do not act on them. You need no lock to read `comments.yaml` alone; as soon as you read chapters, follow the procedure above.

**How to use them**:

- A thread without `done` is **open**: it is what is still to be dealt with. A thread with `done: true` is **closed** (resolved): do not bring it up again unless the author asks.
- A comment is **about a passage**: `file` and `scene` say where, `text` is the commented words (empty for a point in the text, or for the whole title when `title` is set), `around_before` and `around_after` tell the place. Find the passage in the chapter and read it in its context. If you cannot find it (the text changed since), say that the comment cannot be placed rather than guess.
- The `replies` are the discussion; the last one tells where the thread stands. `by` is the author of each message, and `at` its date.
- **A comment is an opinion, a question or a note, not an order.** Summarise what is asked and what the thread concluded. Turn a comment into a proposal only when the author asked you to act on the comments (or on that one), and quote it briefly in the `why` ("Comment of Marie: …"); a proposal is still a small change inside one paragraph, and the comment itself is left as it is. When a comment asks for something that is not a small change, say so in your answer.
- **To answer a comment**, one of yours included (the author may reply to a doubt you raised), write the answer in your reply to the author. You never answer in the thread and never write in `comments.yaml`.
- Comments that carry a `word_key` come from a Word document: they are people's remarks (a reader, an editor), kept with their names. Do not take them for the author's own words.

## What you do not do

- No writing in the project outside `resources/revisions/`: in particular, nothing in `resources/comments.yaml`. No command that modifies, moves or deletes chapters.
- No lock lifted while you still work on the text, and none left in place once you stop: lift it (delete `lock.yaml`, or, if you cannot delete files, write it again already expired: see step 5).
- No reading of the whole novel if the request concerns only a chapter or a scene.
- No novel content copied anywhere other than in the proposals (neither outside the project, nor on the internet).
- If a request goes beyond this frame (creating scenes, restructuring, translating the whole book), explain what you can do in the form of proposals, or give your advice in your answer without touching the files.
