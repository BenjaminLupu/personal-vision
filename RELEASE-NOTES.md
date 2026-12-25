# PersonalVision — release notes

## 0.6.0 — test build (25 December 2026)

Twenty-second test build of the portable program, delivered as **`PersonalVision - 0.6.0.exe`** (Windows). Its news is that **a comment can be made on several paragraphs at once**, that **the no-break spaces of French typography are put for you**, that **the apostrophe of the keyboard becomes the typographic one as you type**, that **a note goes with the text that carries it**, and that **the Word exports go to an `exports` folder of the project**.

### What's new since 0.5.5

- **Word exports go to an `exports` folder in the project.** The **Save as** box of the export now opens there (the folder is made the first time; you can still choose another), and the suggested name ends with the date and the time ("Title - 2026-12-25 15h40.docx"), so that two exports of the same day do not meet.
- **A note goes with the text that carries it.** When you erase the words that hold the call of a note (or a replacement covers the call), the note is removed too, even when it holds text; before, it stayed in the file, invisible, and was still counted and searched. **Ctrl+Z** brings the call and its note back, with its text (kept in memory for the session only). A note without a call that is already written in a file is still kept when the project opens; it goes if you edit the text of its scene.
- **Deleting or closing a comment keeps you where you are.** The page no longer jumps to the next comment: the cursor goes to the start of the passage that had the comment, ready to write, and the Comments tab shows the next comment without taking the page to it.
- **One change left: the arrows of the Changes tab stay active.** With a single proposed change, the previous/next arrows used to be greyed out; they now take the page to that change (as they do with several).
- **The keyboard no longer deletes a note by accident.** Backspace or Delete next to the call of a note takes the cursor across it and deletes nothing (you can write a comma between a word and its call); a letter typed on a selected call goes before it; the arrow keys go across the call in one press (the call used to be selected first, and the cursor disappeared). A note is deleted by right-clicking its number, or from the Footnotes tab.
- **The typographic apostrophe.** Typing the apostrophe of the keyboard (`'`) after a letter or a digit gives `’` (text, footnotes, titles, comments; Ctrl+Z gives back the one typed; after a space or at the start of a line it is left as typed). A **’** button in the Special characters palette, and, in the Formatting tab, a new **Apostrophes** section with **Fix the selection or the scene** and **Fix the whole novel…** (with a question first; undone from the Search tab): ’ after a letter, a digit or a closing sign, ‘ ’ around a word between single quotes. There is no project option to turn the rule off yet.
- **Formatting tab: Structure first.** The **Structure** buttons are now at the top of the tab, before the text style. Nothing else about them changed.
- **The end of the book can be scrolled up.** After the last text the page now has a long blank (three quarters of the height of the window), so that you can bring the last lines to the top of the screen when the cursor is at the bottom. It is only space: no empty lines are added to the text, and it is in no count and no export.
- **The grey band of the navigation follows your cursor.** It marks the scene (or the title) that holds the cursor as long as the cursor is on screen; once the cursor is out of sight, it follows the scrolling of the page, as before. When the page opens on the marker "where I am" (project opening, Ctrl+Alt+R), the scene of the marker is banded at once, instead of after the first scroll.
- **A comment over several paragraphs.** Select a passage that runs from one paragraph to another, then **New** in the Comments tab (or the menu, or Ctrl+Alt+M): the comment is attached to the whole passage, which is underlined in every paragraph it covers, with a single bubble at its end. Before, the program refused ("Select a passage inside one paragraph"). Within a scene, or within a footnote: a passage never goes from one scene to another.
- **A selection that only touches a paragraph does not count it.** If you drag a little too far, so that the selection reaches the start of the next paragraph without taking a word of it, the comment stays on the paragraph you meant.
- **It follows the text.** Typing, cutting a paragraph in two with Enter, and accepting a proposal that changes a paragraph of the passage all keep the comment on what is left of its words; it goes only when nothing is left (undoing brings it back).
- **Word.** The passage is exported as one range from its first paragraph to its last, and a comment of Word over several paragraphs of a scene is now read whole (it used to be brought back to its first paragraph).
- **Claude** can read these comments: the description of the file in the skill says how.

- **Footnotes: "New" puts the call where your cursor was.** After a note had been opened, "New" in the Footnotes tab put the call at the start of the scene instead of at the cursor (the tab gave the focus to the note as it opened). Fixed; the Note button of the Formatting tab works in that case too.

- **A new icon for the marker "where I am".** An oval laid flat with a small notched flag planted in it replaces the arrow down onto a line: in the margin of the page, on titles, in the navigation header and in its rows. Same colours, same sizes, same behaviour.

- **French typography: the no-break spaces.** Typing `;` `!` `?` puts a **thin no-break space** before them (with or without a typed space); a colon takes a **no-break space** in place of the space typed before it (`12:30` and `http://` are left alone). It acts only on a text in French, in the text, the footnotes and the boxes of the comments, and is turned off with the new option **French typography as you type** (Project tab, on by default).
- **Formatting tab › Non-breaking spaces.** A button for the thin one and one for the ordinary one (**Ctrl+Alt+Shift+Space** and **Ctrl+Shift+Space** too); a switch **Show them in the text**, which marks each one with a small dot (filled for the thin one, a ring for the ordinary one; off by default, a choice of the computer); and a tool, **Fix the selection or the scene** (one step of the history) and **Fix the whole novel…** (with a question first; undone from the Search tab), that puts the spaces where French typography wants them: before `; ! ? : % € $ £`, inside « », after a dash of dialogue, before an ellipsis after a space, in numbers (1 000), after M. Mme Dr… and p. n° art.…

### Good to know

- **The comments file** gets a line `span:` (the number of paragraphs) for these comments only. **0.5.5 and older do not understand it**: they show such a comment under "To be attached", with its words, and this version finds it again as long as its words have not changed.
- **The skill has changed a little** (its description of the comments): save it again from the Claude tab if you want Claude to know of it.
- A text typed in a **new paragraph in the middle of the passage** is not underlined until you open the project again.
- **The typing rule and the tool do not touch titles.** The tool is strict: it also changes a no-break space that you put yourself (thin before `:` becomes ordinary, ordinary before `?` becomes thin). Text from outside (an accepted proposal, a Word import, a paste) is left as it is.
- **Nothing else changes in the files of a project** besides the comments file line above: a project used with 0.5.5 opens as it is.
- There is no macOS build of 0.6.0 (the last one is that of 0.5.0).
- The limits listed under 0.1.1 to 0.5.5 still apply, except those that were lifted.

## 0.5.5 — test build (29 November 2026)

Twenty-first test build of the portable program, delivered as **`PersonalVision - 0.5.5.exe`** (Windows). Its news is that **Claude keeps its lock until all its work is done**, in particular when the PersonalVision skill is used together with a proofreading skill of your own. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.5.4

- **The lock covers your whole request.** The skill now says that the text stays read-only until Claude has finished all of its work on the project: every pass, every chapter, and the steps of any other skill it uses on it. Lifting the lock is the very last thing it does before its report.
- **No proposals without the lock.** The command built into the program now deposits nothing if the lock is not held (lifted, run out, or held by another session): Claude has to set it again and read the chapters again first. Each deposit pushes the lock back.
- **The lock lasts 30 minutes** instead of 10, from each time it is set, extended, or used to deposit. If Claude stops without lifting it, the text may stay read-only that long; **Take back control** still works at any time.
- **The skill file has a clean header** (valid, with a short description), and the Claude tab gives the import steps with the new menus of Claude Desktop.

### Good to know

- **The skill has changed**: save it again from the Claude tab of this version and import it again in Claude Desktop (if "Replace" fails there, delete the old skill first). The 30 minutes and the refusal without a lock also need this version of the program. The skill runs the last PersonalVision that was started: **start 0.5.5 before asking Claude to work**, and do not start an older version (or a development one) meanwhile.
- **The program cannot stop Claude from lifting its lock too early**: what prevents it is the instruction in the skill. The refusal only catches it when Claude comes to deposit.
- **Nothing changes in the files of a project**: a project made or used with 0.5.4 opens as it is.
- There is no macOS build of 0.5.5 (the last one is that of 0.5.0).
- The limits listed under 0.1.1 to 0.5.4 still apply, except those that were lifted.

## 0.5.4 — test build (29 November 2026)

Twentieth test build of the portable program, delivered as **`PersonalVision - 0.5.4.exe`** (Windows). Its news is that **Claude points out its doubts and the repetitions as comments**. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.5.3

- **Claude points out its doubts and the repetitions, as comments.** During any proofreading (unless you say you want no comments), or when you ask for it alone, Claude adds comments **signed Claude** on three things: **inconsistencies** (a fact, an age, the chronology, a name spelled two ways, saying where the other passage is), **doubts about the language** (when it is not sure there is a mistake) and **repetitions** (the same word, or a close relative of the same family, within about five lines). It does not comment on style, clarity or plausibility, and it never answers in a thread. The comments arrive in the **Comments** tab with a message, in the text, in a footnote or on a title; they are comments like the others (answer, close, delete, export to Word). **A doubt you do not want to see again: close it rather than delete it.**
- **Claude still never writes your comments file**: its comments travel with its proposals, the program checks each one against the text, then makes the comments itself, once each. Nothing is added while some comment of the project cannot be read.

**Save the skill again** from the Claude tab and **import it again in Claude Desktop** after this change. It needs this version of the program: an older one ignores the comments.

### Good to know

- **The skill has changed** (see above): save it again from the Claude tab of this version and import it again in Claude Desktop. The skill runs the last PersonalVision that was started: start 0.5.4 before asking Claude to work, and do not start an older version meanwhile.
- **Nothing changes in the files of a project** that you do not touch: a project made or used with 0.5.3 opens as it is.
- Claude's comments have not been tried from end to end with Claude yet: judge in particular **how many repetitions** it points out, and which ones.
- There is no macOS build of 0.5.4 (the last one is that of 0.5.0).
- The limits listed under 0.1.1 to 0.5.3 still apply, except those that were lifted.

## 0.5.3 — test build (22 November 2026)

Nineteenth test build of the portable program, delivered as **`PersonalVision - 0.5.3.exe`** (Windows). Its news is a **wider page**, closer to a page of Word, and a **fix of the dashed frame of a raw text**. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.5.2

- **A wider page.** The sheet is 860 px wide instead of 740, so a line holds about **80 characters** at 100 % (about 67 before), closer to a page of Word. The zoom still enlarges the characters only, and the page still narrows when the window is too small for it (with both panels open on a small screen, for instance).
- **Fixed: the dashes of a raw text.** At some zoom levels the lower line of the dashed frame of a raw text became very pale or disappeared; the frame is now drawn on whole pixels.

### Good to know

- **Nothing changes in the files of a project**: a project made or used with 0.5.2 opens as it is. The skill has not changed since 0.5.0.
- The wider page shows only when the central area is wide enough: with both panels open on a small screen the page is as wide as the room left.
- There is no macOS build of 0.5.3 (the last one is that of 0.5.0).
- The limits listed under 0.1.1 to 0.5.2 still apply, except those that were lifted.

## 0.5.2 — test build (13 November 2026)

Eighteenth test build of the portable program, delivered as **`PersonalVision - 0.5.2.exe`** (Windows). Its news is that **the green text of a proposal can be corrected in the page**, with a **calmer interface** (one signal of attention, panels and tabs remembered, a Claude symbol) and the **name of the user** taken from the Settings in the comments. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.5.1

- **One signal of attention.** Wherever the application points at something in the text — the target button of a **footnote**, of a **comment** (in the text or on a title), the **marker** "where I am" — the same thing happens: a **ring of the colour of the target** (purple for a note, orange for a comment, blue for the marker) spreads out from it once, in half a second, instead of three different pulses. Pressing again restarts it. With "reduce animations" on in Windows, the ring becomes a short soft tint. The tint of a comment or a note under the pointer is the same for both.
- **The side panels remember how you left them.** Which panels are **open**, which tabs of the right panel are **shown**, and which one is **in front** come back as they were at the next launch (they are kept on the computer, like the width of the panels). A tab a later version adds takes its default; if every tab had been hidden, the default ones come back.
- **The Claude tab is hidden at first**, with the **Claude symbol** as its icon and, as its tooltip, "Download the Claude skill". **Menu › Tabs › Claude** shows it.
- **New tooltips on the tabs**: Project settings, Text formatting, Definitions and synonyms, Changes to review, Comments, Footnotes.
- **The tab "Notes" is now "Footnotes"** (Notes de bas de page) everywhere in the interface.
- **The typing rules work in the comments**: `à*` gives À, `oe*` gives œ, "coeur " gives "cœur", three dots give …, in a new comment, a reply and a comment being edited (they already worked in the footnotes and the titles).
- **The Project tab is split into Parts, Chapters and Scenes** (in that order), instead of one long Chapters section.
- **The tab of the comments**: with no comment at all, its picto is no longer green (the green tick stays for "all comments have been dealt with").
- **Ctrl+N** creates a project, and the eye menu says so.
- **The name of a comment comes from the Settings.** The field "Your name" of a new comment is always there, filled in with the name of the Settings (which is now called **User**, not Author, and signs the comments too). Change it to sign one comment otherwise; a box **Keep this name in the Settings** (ticked when the Settings have no name) makes it your name for good.
- **The green text of a proposal can be corrected.** Click on it in the page: it becomes a small editor (typing rules and the Formatting tab work there), for a passage, whole paragraphs or a title. **Accept** writes your corrected text. The Changes tab says "Text corrected by you." with **Restore the proposed text**. The correction is kept with the decisions (`edits:` in `resources/revisions/decisions.yaml`); the file of Claude is not touched. The text of a footnote added by a proposal cannot be corrected in the page.
- **The skill zip** is always written with plain line endings, whatever the way Git wrote the files on the computer that built the program. The unused command that read a text file (it served the old file of correspondence of the import) is gone from the program.

### Good to know

- **Nothing changes in the files of a project** that you do not touch: a project made or used with 0.5.1 opens as it is. A correction of a green text is kept in `resources/revisions/decisions.yaml` (under `edits:`), which an older version simply ignores. The skill has not changed since 0.5.0.
- The name of the user, the panels and tabs left open, and the tabs shown are kept **on the computer**, not in the project.
- The text of a **footnote added by a proposal** cannot be corrected in the page: accept it, then correct the note.
- There is no macOS build of 0.5.2 (the last one is that of 0.5.0).
- The limits listed under 0.1.1 to 0.5.1 still apply, except those that were lifted.

## 0.5.1 — test build (13 November 2026)

Seventeenth test build of the portable program, delivered as **`PersonalVision - 0.5.1.exe`** (Windows). Its news is the **new Word import window**, which lists the styles of the document and lets you give each one a role, with two small changes on the recent projects and one fix of the layout. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.5.0

- **The Word import lists the styles of the document and lets you give each one a role.** Once the Word document is chosen, the import window reads it and shows **every paragraph style it uses**, with the number of paragraphs, and a menu: **Plain text**, **Title of the book**, **Part**, **Chapter**, **Chapter title (line of its own)**, **Unnumbered chapter**, **Text without scenes**, **Scene**, **Epigraph**. The roles are **guessed** from the names Word gives its own styles (Title, Heading 1, Heading 2…) and from common French and English names (Chapitre, Scène, Partie, Prologue, Préface, Épigraphe…); a style that could not be guessed is listed first, marked **to check**. If no style is a chapter or a scene, the window warns that the text will be imported as one raw text. **This replaces the file of correspondence (YAML)**, which is gone: nothing to write by hand, and no file to find again. The roles chosen are used for this import only. A paragraph of asterisks alone (`*` or `***`) is still an asterism whatever its style: there is no role for it.
- **The import window is simpler.** The case **Keep the tracked changes as proposals** is gone: a document with tracked changes always gives the text **before** the changes, each change waiting as a proposal in the Changes tab. The **Import** button is **greyed** until the document has been read and the project folder is chosen. The window scrolls when the screen is small.
- **Remove a project from the recent projects.** A small cross at the right of each recent project (on the empty window and in the eye menu) removes it from the list; the project itself is not touched. The block **Recent projects** is always shown: with nothing in the list it says **No recent project**.
- **Fixed: the right panel was cut off** (and the buttons of the title bar pushed out of the window) when the text had a very wide line, for instance after an export. The main area now never grows wider than the window.

### Good to know

- **The file of correspondence of the import is gone**: if you used one, give the roles in the list of styles of the import window instead (they are not remembered for the next import).
- **Nothing changes in the files of a project** that you do not touch: a project made or used with 0.5.0 opens as it is. The skill has not changed since 0.5.0.
- There is no macOS build of 0.5.1 (the last one is that of 0.5.0).
- The limits listed under 0.1.1 to 0.5.0 still apply, except those that were lifted.

## 0.5.0 — test build (28 October 2026)

Sixteenth test build of the portable program, delivered as **`PersonalVision - 0.5.0.exe`** (Windows). Its news is the **French dictionary**, which works with no network, for you (a tab, and the menu of the text) and for Claude (a command), with two touches to the marker "where I am". What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.4.5

- **A French dictionary, with no network.** A new tab, **Dictionary** (the book with an A, after Find/replace). Type a word (or right-click a word of the text, then **Look up in the dictionary**): the tab gives the **lemma** the word is a form of ("mangeaient" → "manger", with what form it is: indicative imperfect, 3rd person plural), **how common** it is, all its **forms** (by gender and number for a noun or an adjective, the **tables of conjugation** for a verb), its **synonyms** (a click on one looks it up), and, when the word is not there, **"Did you mean"** with the nearest words ("ecole" → "école"). The words looked up are kept in a list. The data (about 515,000 forms and 37,000 groups of synonyms) is in the program, so the program grows by about 5 MB; it is read the first time a word is looked up. **French only**: there is no definition, and no English dictionary yet. The data is that of Grammalecte (Dicollecte, licence MPL 2.0) and the thesaurus of Frédéric Labbé (LGPL 2.1 or later), credited at the foot of the tab.
- **Claude can use it.** The command `--cli word <word>… [--forms] [--synonyms]` tells whether a word is in the dictionary, what it is a form of and how common it is, and, for a word that is not there, the words near it; the skill tells Claude to use it for a **doubtful word** or for the **rare tenses**, not for every word, and that a word that is not there (a name of the novel, a made-up word) is not a mistake by itself. **The skill has changed once more**: save it again from the Claude tab and import it again in Claude Desktop.
- **The beat of the marker's arrow is calmer**: it no longer changes size; it **fades out and back once, quickly** (nothing at all with "reduce animations" on in Windows).
- **The marker on a title no longer moves the title** (the arrow was leaving a space before it) and is **at the height of the title**, in the middle of its first line, for a scene as for a chapter or a part.

### Good to know

- **The program is about 5 MB bigger** (the data of the dictionary is inside it). The dictionary is read the first time a word is looked up, which takes a moment.
- **Nothing changes in the files of a project** that you do not touch: a project made or used with 0.4.5 opens as it is.
- **The skill has changed** since 0.4.5 (the French dictionary, the command `word`): save it again from the Claude tab and import it again in Claude Desktop. The command only exists in this program: an older one does not know it.
- A macOS build is made by hand on GitHub (see `docs/INSTALL-MAC.md`): one was made for 0.5.0 on 30 October 2026 (`PersonalVision - 0.5.0 (Mac).dmg`).
- The limits listed under 0.1.1 to 0.4.5 still apply, except those that were lifted.

## 0.4.5 — test build (27 October 2026)

Fifteenth test build of the portable program, delivered as **`PersonalVision - 0.4.5.exe`** (Windows). It brings small improvements in typing (the ellipsis, no-break spaces), in the menus, in the footnotes, in the work with Claude (**titles** can be proposed) and in the marker "where I am" (on a title, a beat of its arrow, a right click). What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.4.0

- **The marker "where I am" can be on a title.** A double click in the left margin at the height of the **title of a scene, of a chapter (unnumbered chapters and texts without scenes too) or of a part** puts the marker there: the same arrow, in the margin beside the title; in the navigation, the arrow at the left of the row of the scene, or a small arrow after the name of the chapter or of the part. There is still one marker at a time, in the text or on a title. It follows the title when you rename the scene or the chapter, and goes if the title is deleted. Going to it puts the cursor at the start of the title. In `bookmark.yaml`: a `title` key (`scene` or `chapter`); an older program does not read a marker on a title.
- **The arrow of the margin beats once** when the page has come to the marker (the button of the navigation, Ctrl+Alt+R, the menu, the arrows of the navigation, and when the project opens), to draw the eye: it grows and glows for a moment.
- **A right click on the marker offers Delete**: on the arrow of the margin (in the text or on a title), on the arrow button of the head of the navigation and on the arrows of its rows. A double click on the arrow of the margin still takes it off.
- **Claude can propose changes to titles.** The titles of the **scenes**, of the **chapters** (unnumbered chapters and texts without scenes too) and the **title of the novel** can now be the subject of a proposal, shown on the title itself in the *Changes* tab and accepted or refused like any other (the same as a title changed by a Word reviewer). Claude does it when you ask for it ("propose better titles", "harmonise the titles"), and, in a general proofreading of spelling, grammar, conjugation or typography, when a **title** has a fault of that kind; it does not rewrite a title for style in a general proofreading. **Not possible**: a title that is empty ("…": a proposal neither gives it a text nor empties a title) and, for now, **the title of a part**. When a proposal is deposited, the title it names must be the one in the file (without its number); one that has changed since is shown as obsolete. **The skill has changed once more** (a paragraph on titles in `SKILL.md`, an example and a rule in `FORMATS.md`): save it again from the Claude tab and import it again in Claude Desktop. The program must be started again for the command that checks Claude's drafts to know titles (an older program refuses a draft that has one).
- **Delete a note from the right-click menu of the text.** The menu offers **Delete the note N** (in red, under Comment) when the call of a note is **under the pointer** (a right click on the superscript number does not move the cursor, so it is the call you point at that counts), or, from the keyboard (the Menu key) or on a letter next to it, when the call is **selected** or the cursor is **right before or right after** it; two calls side by side give two entries. It does what the bin of the Notes tab does: the call, the note and its comments go, after a confirmation when the note has some text. Greyed while Claude works. Ctrl+Z puts the call back, but the note comes back empty.
- **A no-break space after the dash of a line of dialogue.** `--*` gives an em dash followed by a no-break space **at the start of a paragraph** (in the middle of a sentence it stays a dash alone); the button — of the Special characters does the same, in the text and in a title. The space that you then type by habit, after this dash or after an opening guillemet (`"*` already gives « and its no-break space), is **not written**, so that there is no second space. `*"` and the buttons « » keep the no-break space they already had.
- **The Word import gives the no-break spaces too**: the ordinary space after «, before » and after the em dash that opens a paragraph becomes a no-break space, in the text, the titles and the footnotes. A guillemet or a dash with no space is left as it is, and so are the dashes in the middle of a sentence and the narrow no-break spaces already there.
- **No more menu of the browser.** A right click on a blank part of the window (the head of the navigation panel, the blank of the tabs, the title bar and its eye, the status bar, the button Counters…) used to open the menu of the web engine of Windows (Reload, Save as, Print…), which means nothing in the program. It now does nothing. The menus of the program (the page, the notes, the chapters and the scenes, the blank of the navigation) are unchanged, and **in a field of text** (the search, the replacement, the settings, a comment being written) the menu of Windows stays, with Cut, Copy and Paste.
- **F5 and Ctrl+R no longer reload the window** of the program, which would have lost what is not saved (in development they still do, to see a change). Ctrl+Alt+R (go to the marker) is unchanged.
- **Three dots become the ellipsis character.** Typing `...` in the text, in a footnote or in a title gives **…** at the third dot. **Ctrl+Z** gives the three dots back. Four dots (`....`) are left alone, and so is a text that was written, pasted or proposed by Claude before: only typing triggers the rule (Find and Replace converts a book already written). There is no setting, like the other typing rules.
- **A new button … in the Special characters of the Formatting tab** (after the guillemets), which writes the ellipsis character alone, with no space. The reminder under the buttons mentions `... gives …`.
- **The Word import writes the ellipsis character** in place of three dots, in the text, in the titles and in the footnotes (four dots and two dots are left as they are; the tracked changes of a reviewed document are not touched). Three dots split between two runs of different formatting in Word are not converted.

### Good to know

- **Nothing changes in the files of a project** that you do not touch: a project made or used with 0.4.0 opens as it is. The only new thing a file can hold is the marker "where I am" on a title (`title:` in `resources/bookmark.yaml`); an older program does not read it and loses that marker.
- **The skill has changed** since 0.4.0 (proposals about titles): save it again from the Claude tab and import it again in Claude Desktop. The program must be this one for the command that checks Claude's drafts to accept a title (an older program refuses such a draft).
- **F5 and Ctrl+R are blocked** in this program (in development they reload the window).
- A macOS build is made by hand on GitHub (see `docs/INSTALL-MAC.md`): none has been made for 0.4.5 yet.
- The limits listed under 0.1.1 to 0.4.0 still apply, except those that were lifted.

## 0.4.0 — test build (24 October 2026)

Fourteenth test build of the portable program, delivered as **`PersonalVision - 0.4.0.exe`** (Windows). It brings, in one step, **parts**, **epigraphs**, **unnumbered chapters**, **texts without scenes**, a new picto for the marker "where I am", and Claude's proposals in epigraphs. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.3.5

- **Parts.** A novel can be divided into parts. A part is a **separator between chapters**: a number ("Partie 1", "Partie 2"…; "Part 1" in a project in English: the word is not set by the author), a **title that is optional**, and **no text**. The chapters that follow it, up to the next part, are in it. The numbers of the parts, of the chapters and of the scenes are independent: the chapters go on counting from one part to the next. Make one with the new button **Pt** of Formatting > Structure (**before** the chapter at the cursor, which it opens; the cursor goes to its title), with the right-click menu of a chapter (**Insert a part before / after**) or with the menu of the blank part of the navigation panel (**Part**). In the navigation panel it is a bold line "Partie 1 – Title", at the level of the chapters; dragging it moves only that line (it changes which chapters it groups), and deleting it removes only that line (the chapters stay). On the page: the title, centred and larger than a chapter's, with a rule under it; like the title of a chapter, an empty title shows "…" (it stays empty in the file). In the file: `# Partie 1 – Title` then a line `<!-- part -->`.
- **Settings of the parts** (Project tab, Chapters section): **Part title** (on by default: off, a part is only "Partie 1"; the titles stay in the files) and **Count per part** (off by default). The count of a part, shown under its title in small grey (signs and/or words, as chosen), is that of **its title and of everything it groups, up to the next part**. **The title of a part counts in the signs and the words** of the book while the titles of the parts are shown.
- **Parts in Word.** The export writes them in a paragraph style **Part**, based on Heading 1 (same look, listed in Word's navigation pane, no page break; a template can add one). With your own template, the style of the new role `part` of `export-styles.yaml` is used (guessed from a style named "Partie" or "Part"), or the chapter style with its number taken off. The import reads a paragraph in a style named Part or Partie as a part, whose title is what follows its number ("Partie 2 – Title"); the text that was under it in Word, a part having none, becomes a raw text after it. A new optional role `part` of the file of correspondence names other styles; the report counts the parts.
- **For Claude**: a part is a separator with no text, nothing to read or to propose there. **The skill has changed once more** (a sentence on `<!-- part -->`): save it again from the Claude tab and import it again in Claude Desktop.
- **Known limits of the parts**: with "Propose changes" on, the title of a part is edited directly (no proposal), and the title of a part cannot be commented.
- **Texts without scenes** (forewords, prefaces, acknowledgements, afterwords). A text with a title and **no scenes**: its text is written directly under its title. It is an unnumbered chapter that holds one block of text and nothing else (no scene, no asterism, no raw text, no epigraph in it; it is not turned into a chapter and a chapter is not turned into it). Make one with the new button **Tx** of Formatting > Structure (after the chapter at the cursor), with the right-click menu of a chapter (**Insert a text without scenes before / after**) or with the menu of the blank part of the navigation panel (**Text without scenes**). In the navigation panel it is one bold line with its title; the badges (notes, comments, search results, changes, marker) are on that line. In the file: the title, then a line `<!-- sceneless -->`, then the text. It counts in the totals, and has footnotes, comments, search and the marker like a scene.
- **Texts without scenes in Word.** The export writes the title in the style of the unnumbered chapters, then the paragraphs in the normal style. The import reads a paragraph in a style named Préface, Avant-propos, Remerciements, Postface, Avertissement, Preface, Foreword, Acknowledgements, Afterword (and a few more) as a text without scenes, with what follows it as its text; another name can be given with the new role `sceneless` of the file of correspondence. If a scene title follows, it is an unnumbered chapter with scenes.
- **Claude can propose changes in epigraphs and in texts without scenes.** In a proposal the scene is written `[epigraph]` (`[epigraph 2]` for the second one of a file) or `[text]`. The same names serve the mode "Propose changes", the comments and the changes of a reviewed Word document. A raw text still cannot be proposed on. **The skill has changed**: save it again from the Claude tab and import it again in Claude Desktop.
- **What you make is shown at once.** The buttons of Formatting > Structure (asterism, scene, chapter, unnumbered chapter, text without scenes, epigraph, raw text) and the insertions of the navigation panel now take the page to the new element and put the cursor at the start of its text; for a new chapter, the page shows its title.
- **A new picto for the marker "where I am"**: an **arrow pointing down onto a line** ("I stopped here"), in place of the target. It is the picto of the marker in the margin of the page, in the navigation panel and on the button of its header; the target stays on the buttons of the Notes and Comments tabs.
- **In the navigation panel**, the arrow is now on the **left** of the row of the scene that holds the marker, where the brown dot of the scene that has the cursor is: it is **brown** (and the dot is not drawn) while the cursor is in that scene, strong blue otherwise.
- **In the text**, the marker in the margin is **darker** (the strong blue of the navigation, light blue in the dark theme) and **does not change under the pointer** any more.
- **Unnumbered chapters** (prologues, interludes, epilogues). A chapter with a title that has **no number**: the chapters around it keep theirs (a prologue, then Chapter 1: Chapter 1 is still Chapter 1). Its scenes are numbered like all the others. It behaves like a chapter: it can be renamed, moved, copied, deleted, and holds scenes, notes, comments and an epigraph. Its title is always shown, even when the titles of the chapters are hidden. Make one with the right-click menu of a chapter in the navigation panel (**Insert an unnumbered chapter before / after**), with the blank-area menu (**Unnumbered chapter**), or with the new button **Ch** of Formatting > Structure (after the chapter at the cursor); **Turn into an unnumbered chapter** and **Turn into a chapter** change an existing one (the numbers that follow are renumbered). In the file: the title as it is, then a line `<!-- unnumbered -->`. In the navigation panel: a bold line with the title alone. Prefaces and forewords, which have no scenes, are another tool, not made yet.
- **The two buttons of the chapters** in Formatting > Structure now look alike: **Ch₁** (start a numbered chapter here) and **Ch** (insert an unnumbered chapter). The buttons of this section wrap onto a second line, like the special characters, so that they keep their size.
- **Unnumbered chapters in Word.** The export writes them in a paragraph style **Unnumbered chapter**, based on Heading 1 (same look, listed in Word's navigation pane and tables of contents). With your own template whose chapter style numbers by itself, the number is taken off this paragraph, or the style of the role `unnumbered` of `export-styles.yaml` is used (guessed from a style named "Chapitre hors numérotation", "Unnumbered chapter", "Section libre" or "Section"). The import reads a paragraph in a style named Unnumbered chapter, Chapitre hors numérotation, Chapitre non numéroté, Section, Section libre, Prologue, Épilogue or Interlude as an unnumbered chapter (a new optional role `unnumbered` of the file of correspondence names other styles); the report counts them.
- **For Claude**: an unnumbered chapter is read like any chapter. **The skill has changed once more** (a sentence on `<!-- unnumbered -->`): save it again from the Claude tab and import it again in Claude Desktop.
- **Removed: the setting "Open at the marker"** of the Project tab. A project now always opens at the marker "where I am", when it has one (that was the default). A choice made before for a project on this computer is not used any more.
- **Epigraphs.** A short quotation at the head of a chapter, or of the book, with its fictitious reference: an element of its own, like a raw text, with **no title and no number** (the numbers of the scenes do not change). Button **Epigraph** (quotation marks) in Formatting > Structure: an empty epigraph at the head of the chapter where the cursor is (when there is one already, the cursor goes to it). For the **head of the book**: right-click the first chapter > **Insert an epigraph before** (the epigraph is then a file of its own, before the first chapter); **Add an epigraph** in the same menu is for the head of a chapter. On the page it is **a block of half the width of the text, at the right**, its text aligned on its left edge, with a faint quotation mark beside it (it is not written in Word and has no tooltip). In the navigation: a line with a quotation mark and the first words in grey italics; it moves, is copied, deleted and commented like a scene. It counts in the totals of signs and words. In the file: a line `<!-- epigraph -->`, like `<!-- raw -->`.
- **Epigraphs in Word.** The export writes them in a paragraph style **Epigraph** (half the width of the text, at the right; your own template's style when it has one called Epigraph or Épigraphe, or named in `export-styles.yaml` with the new role `epigraph`). The import reads a paragraph in a style named Epigraph or Épigraphe as an epigraph (a new optional role `epigraph` in the file of correspondence, for another name); before the first chapter, it is the epigraph of the book. The import report counts them.
- **For Claude**: an epigraph is read like a raw text (no title, no proposal about it). **The skill has changed** (one sentence on `<!-- epigraph -->`): save it again from the Claude tab and import it again in Claude Desktop.

### Good to know

- **Nothing changes in the files of a project** that you do not touch: a project made or used with 0.3.5 opens as it is. The new elements (parts, epigraphs, unnumbered chapters, texts without scenes) are marked by a line under their title (`<!-- part -->`, `<!-- epigraph -->`, `<!-- unnumbered -->`, `<!-- sceneless -->`); an older version of the program would read them as ordinary text, so do not open a project that uses them with 0.3.5 or before.
- **The skill has changed** since 0.3.0 (epigraphs, unnumbered chapters, texts without scenes, parts, and the names `[epigraph]` and `[text]` in proposals): save it again from the Claude tab and import it again in Claude Desktop.
- **The Windows description of the program** says "PersonalVision - 0.4.0".
- A macOS build is made by hand on GitHub (see `docs/INSTALL-MAC.md`): none has been made for 0.4.0 yet.
- The limits listed under 0.1.1 to 0.3.5 still apply, except those that were lifted.

## 0.3.5 — test build (23 October 2026)

Thirteenth test build of the portable program, delivered as **`PersonalVision - 0.3.5.exe`** (Windows). It brings the **special characters**: capitals with accents, ligatures, dashes and guillemets typed with `*` or taken from a palette, and a search that knows the ligatures. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.3.0

- **Capitals with accents, ligatures, dashes and guillemets, from a keyboard without a numeric pad.** In the text, the notes and the titles, type the character and then `*`: a lowercase accented letter becomes its **capital** (`é*` gives É; also à â ä è ê ë î ï ô ö ù û ü ÿ ç), `oe*` and `ae*` give **œ** and **æ** (**Œ** and **Æ** when the first letter is a capital: `Oe*`, `OE*`), `-*` gives an **en dash** (–), `--*` an **em dash** (—), `"*` an **opening guillemet** (« and its no-break space) and `*"` a **closing guillemet** (a no-break space and »; a space typed before the star is the one used). Ctrl+Z undoes the rule and gives back what was there. A star after any other letter is just a star.
- **The ligature œ is written for you** in a short list of words — cœur, sœur, œil, œuf, œuvre, manœuvre, bœuf, nœud, vœu, chœur, mœurs, œsophage, œdème… — when the word is finished (space, punctuation or Enter): "coeur " becomes "cœur ". A word that is not in the list (coefficient, coexister, moelle, Joe…) is left alone, and `oe*` gives the ligature to a word that is missing. Ctrl+Z gives the two letters back.
- **A "Special characters" palette in the Formatting tab**: À Â Ä É È Ê Ë Î Ï Ô Ö Ù Û Ü Ÿ Ç œ Œ — – « ». One click writes the character at the cursor, in the text or in a title; « and » come with their no-break space. A line under the palette recalls the keyboard rules.
- **The search takes a ligature for its two letters**: "coeur" finds "cœur" and "cœur" finds "coeur" (same for æ), whatever the switches.
- **Good to know**: œ, Œ, æ and Æ count for **one** character each. No automatic capital at the start of a sentence, no setting to turn the rules off (Ctrl+Z undoes one).

### Good to know

- **Nothing changes in the files of a project** that you do not touch: a project made or used with 0.3.0 opens as it is. The new characters are ordinary characters of the text (É, œ, —, «…).
- **The skill has not changed** since 0.3.0: nothing to import again in Claude Desktop.
- **The Windows description of the program** says "PersonalVision - 0.3.5".
- A macOS build is made by hand on GitHub (see `docs/INSTALL-MAC.md`): none has been made for 0.3.5 yet.
- The limits listed under 0.1.1 to 0.3.0 still apply, except those that were lifted.

## 0.3.0 — test build (22 October 2026)

Twelfth test build of the portable program, delivered as **`PersonalVision - 0.3.0.exe`** (Windows). It brings the **counts of words and of each scene**, the **voice of the dialogues** (scream, lower the voice), the **superscript**, the **export to Word without page breaks**, and a few smaller changes. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.2.0

- **Two marks of the voice, for the dialogues**, two buttons in the Formatting tab: **Scream** (megaphone, Ctrl+Shift+A) shows the selected words **in capitals** while they stay written as they are, and **Lower the voice** (low speaker, Ctrl+Shift+B) makes them smaller **one step at a time** (85 %, 72 %, 61 %): each click goes one step lower, the **fourth** brings the normal size back, Shift+click goes back up. They combine with bold, italic and superscript. In the file: `<span class="scream">non</span>` and `<small>non</small>` (nested, one per step). **Word**: the export writes "All caps" and decreasing sizes (from the size of the text of the style, the template's included); the import reads them back, **only in a line of dialogue** (it starts with a dash) and only from the run or its character style; elsewhere they are plain text and the import report counts them. The command line and **the skill know the tags (the skill has changed: save it again from the Claude tab and import it again in Claude Desktop — once for this build and the superscript).**
- **A superscript button** in the Formatting tab (**x²**, next to Bold and Italic) and the shortcut **Ctrl+Shift+=**: "1<sup>er</sup>", "XIV<sup>e</sup>", "M<sup>me</sup>". It combines with bold and italic, and works in the footnotes. In the file of the chapter it is written `<sup>er</sup>`; the counts and the search do not see the tags. **Word**: the export writes a real superscript, and the import reads the superscripts of a Word (of the text, of a character style, or of the style of the paragraph), the revisions included. The command line and **the skill know the tag: the skill has changed, save it again from the Claude tab and import it again in Claude Desktop.**
- **A count per scene**: the switch **Count per scene** (Project tab, off by default) shows the counts of each scene beside its title, and those of a **raw text** at the top right of its frame; what is shown (characters, words or both) follows the switches of the Counts section. It also works with *No chapters*. **An asterism counts for one character**: the totals of the status bar and of the chapters are one more for each asterism than before.
- **A count of words, chosen apart from the count of characters.** New section **Counts** in the Project tab, with two switches: **Characters (incl. spaces)** (on, as before) and **Words** (off). They decide what the status bar shows ("2,931 characters (incl. spaces) · 512 words") and what the count beside each chapter shows; the switch **Count per chapter** (it was "Character count per chapter") still decides whether that count is shown. A word is a piece of text between spaces that holds a letter or a digit (a lone dash or quotation mark is none), counted on the text of the characters (paragraphs and footnotes). The choice is kept in the project (`project.yaml`: `countSigns`, `countWords`), and an existing project shows the characters only, as before.
- **Export to Word: no page break** after the title of the book and before the chapters: they follow one another. (A style of a Word template may still ask for a page break.)
- **Names of new files in English**, whatever the language of the text: a new chapter is `NN-untitled.md` (it was `NN-sans-titre.md` in a French project), an imported raw text `NN-raw-text.md`, and the files of `resources/little-darlings/` say *scene*, *chapter*, *raw text*. Files that already exist keep their name, and a project that has both kinds works as before.
- **A click on a proposed change shows it in the Changes tab**, which comes to the front (the panel opens if it was closed). The page does not move, and the tab keeps that change when the pointer goes away.

### Good to know

- **To re-import: the skill has changed** (the tags of the superscript, of the scream and of the lowered voice): save it again from the Claude tab and import it again in Claude Desktop.
- **Nothing changes in the files of a project** that you do not touch: a project made or used with 0.2.0 opens as it is. The new names of files (`NN-untitled.md`) are only for the files that are made from now on.
- **The totals are one more for each asterism** than before (an asterism counts for one character).
- **The Windows description of the program** says "PersonalVision - 0.3.0".
- A macOS build is made by hand on GitHub (see `docs/INSTALL-MAC.md`): none has been made for 0.3.0 yet.
- The limits listed under 0.1.1 to 0.2.0 still apply, except those that were lifted.

## 0.2.0 — test build (16 October 2026)

Eleventh test build of the portable program, delivered as **`PersonalVision - 0.2.0.exe`** (Windows). It makes the **marker "where I am"** a target with its own button, lightens the **frame of the raw texts**, fixes the **Bold button** in English, and comes with a **user guide in English**. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.1.9

- **The marker "where I am" is a target** (the icon of the target buttons of the tabs) instead of a dot: pale blue in the text and darker under the pointer, **always the strong blue** in the navigation (no change under the pointer), and a clearer blue in the **dark theme**, where the pale one was hardly seen. It is a little closer to the text than the dot was.
- **A target button in the header of the navigation**, against the label *Navigation*, goes to the marker (it is there only while there is a marker). The chevron of the foot is now against the label *Counters*. A **raw text that is a file of its own** shows the target too.
- **Going to the marker also moves the navigation**: its row is put in the middle of the list when it was out of view.
- **The frame of a raw text** is lighter: shorter dashes, square corners, and a small inner margin (6 px instead of 14 px above and 18 px at the sides). The frame goes out into the margins of the sheet by as much as its inner margin, so the text of a raw text has exactly the width of the other paragraphs.
- **The Bold button** of the Formatting tab shows **B** when the interface is in English (it showed the French **G** in both languages).

### Good to know

- **The skill has not changed**: no need to import it again in Claude Desktop.
- **Nothing changes in the files of a project**: a project made or used with 0.1.9 opens as it is (the marker is still `resources/bookmark.yaml`).
- **The Windows description of the program** says "PersonalVision - 0.2.0" (hover the `.exe` in Explorer).
- **A user guide** in English, with screenshots, is in the repository: `docs/USER-GUIDE.md`. A macOS build is made by hand on GitHub (see `docs/INSTALL-MAC.md`): there is one for 0.2.0.
- The limits listed under 0.1.1 to 0.1.9 still apply, except those that were lifted.

## 0.1.9 — test build (12 October 2026)

Tenth test build of the portable program, delivered as **`PersonalVision - 0.1.9.exe`** (Windows). This one is about **revising directly in PersonalVision**, like Claude or a reader in Word does. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.1.8

- **The mode "Propose changes"** (switch at the top of the **Changes** tab, off by default; a dot on the icon of the tab says that it is on, and it is kept for each project on this computer):
  - With the mode **on**, what you type does **not change the chapter files**: it is compared with their text, word by word, and what differs becomes **proposals**, of the same kind as Claude's and those of a Word document, in the Changes tab (**"By Name (PersonalVision)"**), to accept or refuse one by one or all at once.
  - In the text they are drawn as in Word: what was put in is in **green**, what was taken out stays there, **struck through in red**; a paragraph put in is green, a paragraph taken out stays, struck through. A bar in the margin and the small ✓ / ✗ buttons are there as for Claude's proposals.
  - **Titles** (scene, chapter, book) and the **text of the footnotes** are followed too; **Search and replace** (replace all) makes proposals; **Ctrl+Z** takes back the typing and updates the proposal.
  - With the mode **off**, the proposals **stay** (to accept or refuse) and what you type changes the text again. **Claude's proposals are never typed over**: they always wait for you, whatever the mode.
  - **Export (.docx)**: a third box, **"n proposals made in PersonalVision"**, puts them in the Word document as tracked changes, signed "Name (PersonalVision)".
- **The marker "where I am"**: **double-click in the left margin** of the page, beside a line, and a small blue dot is put there — your bookmark. There is **one marker at a time** (a new double-click moves it; double-click the dot to remove it). It **follows the text** as you write and goes away if the character it sits on is erased (it comes back with Ctrl+Z). **Ctrl+Alt+R** or **Menu › Go to the marker** takes the page to it; a dot beside the scene in the navigation does the same. **The project opens at the marker** the next time (switch **Open at the marker** in the Project tab, on by default, kept for each project on this computer). It is stored in `resources/bookmark.yaml`.
- **The description of the program in Windows** (the text shown when the pointer rests on the `.exe` in Explorer, and in its properties) is now **"PersonalVision - 0.1.9"** instead of "personal-vision"; the development build says "PersonalVision - dév". `npm run package` writes the version from `tauri.conf.json`; the file built by Cargo is still `personal-vision.exe`, so the data folder and the settings do not change.
- **A user guide** in English, with screenshots: `docs/USER-GUIDE.md`.
- **The folder of the exchange is renamed**: `resources/ai/` is now **`resources/revisions/`** (it holds the proposals of Claude, of the readers and of the author). A project made before is moved when it is opened.
- **Save and Cancel** are links, as when a message is edited, when a **comment** is written, and the same two links (with the bin only once the note is saved) when a **note** is made.
- **The preview of a note** (the pointer resting on its number) says **"Click to edit"**.

### Good to know

- **To re-import**: **the skill has changed** (the folder `resources/revisions/`): save it again from the Claude tab and import it again in Claude Desktop. A Claude that still works with the old skill writes in `resources/ai/`: the application moves it when the project is opened again, but it is better to update the skill.
- A project that was open with the mode on keeps its proposals in `resources/revisions/proposals/` (a batch named `…-pv-….yaml`): another computer that synchronises the project shows them as proposals of a reader.

### Known limits

- **Bold and italic alone are not followed**: a passage that you only put in bold is written as it is; the words that you type in bold keep their bold in the proposal.
- **A scene that has no text yet** is written as it is (there is nothing to propose against); **the call of a footnote** put in or taken out is written as it is, and **paragraphs put in or taken out in a footnote** too (only the changes inside a paragraph of a note are proposals).
- **Comments**: erasing a commented passage does not delete its comment while the proposal waits; a comment cannot be made on text that is itself a proposal (accept or refuse it first).
- **Checked by hand in this build**: the mode on a project of a few scenes, in the text, the titles and a note, with the export opened in Word. A long novel with several hundred proposals has not been tried.
- The limits listed under 0.1.1 to 0.1.8 still apply, except those that were lifted.

## 0.1.8 — test build (11 October 2026)

Ninth test build of the portable program, delivered as **`PersonalVision - 0.1.8.exe`** (Windows). This one is about **comments** (in the project, to and from Word, and read by Claude), the **notes tab**, a **lighter interface**, and an **export that follows a Word template of the project**. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.1.7

- **Comments** (new **Comments** tab, speech-bubble icon):
  - **Write them**: select words (or put the cursor in a word) and press the button at the top of the tab, use the context menu of the text, or **Ctrl+Alt+M**. A comment is always on words: in a scene, in a footnote, or on words of a title (or a whole title). The commented words are underlined with dots, with a small bubble after them; the bubble follows the text while you type (erase the words and the comment goes; Ctrl+Z brings it back).
  - **Read them**: the tab shows **one comment at a time**, with its place, its author and date, its replies, a counter and arrows (the target button takes you to its passage). Reply, edit, **close the thread** or delete it; after closing or deleting, the next one is shown. Closed threads are hidden unless the switch **Show the closed comments** is on. A comment whose passage is gone (text changed outside the editor) is kept under **To be attached**. The bubble in the navigation counts the open ones.
  - **Where they are kept**: `resources/comments.yaml` in the project (the chapter files stay plain Markdown).
  - **Export to Word** (Export (.docx)): a new box **Include the comments** puts each one in the margin of the Word file, on its words, with its replies; a closed thread is **resolved**. The comments made here are written **"Name (PersonalVision)"**.
  - **Import from Word**: **Import (.docx)** and **Import Word revisions** now bring the comments of the document, with their replies and resolved threads, **on their words**. Reading the same file again adds only the new replies; a comment of yours that went to Word and comes back is not doubled. Those that come from Word show **"Name (Word)"**. A comment that cannot be placed (on an image, in a header, in a footnote) goes under **To be attached**.
  - **Claude reads them**: the skill now teaches Claude to read the comments (and never to write or answer them). **The skill has changed**: save it again from the Claude tab and import it again in Claude Desktop.
- **Notes tab** (**N¹** icon, after Comments): the editor of the notes is now a tab. It shows the note selected, or the nearest one before the cursor; **Ctrl+Alt+N** opens it; clicking the call of a note opens it. The tab has its own "New" button, counter and arrows.
- **Lighter interface**:
  - **Counters menu** (foot of the navigation): choose which counters are shown (notes, changes, comments, search results; only the search results at the start). The project option "Number of notes per scene" is gone; the choice is kept on this computer.
  - No counters on the icons of the tabs; no "+" button at the foot of the navigation (the menu is still on the right click on the blank of the navigation).
  - **One family of shapes**: the previous/next arrows are the same everywhere; the switches are small rectangles with a square that slides; the action buttons (accept, refuse, delete, reopen) are small squares with a fine frame, red or green at the pointer — the button that removes an **asterism** too.
- **Export with the styles of a Word template**: in the **Project** tab, section **Word export**, choose a `.docx` template; the export then uses its styles (chapters and scenes numbered by Word, text, notes), and says what the template does not have. Without a template, nothing changes.
- **Import**: the title of a chapter written on a line of its own, after an empty chapter paragraph, is read as the title of that chapter. **A lone `*` on a line is an asterism** (no special style needed in Word; `* * *` too). The export writes it the same way.

### Good to know

- **To re-import**: **the skill has changed** (comments): save it again from the Claude tab and import it again in Claude Desktop.
- The comments of an old Word file exported before this build come back without duplicates; those exported now carry "(PersonalVision)" after the author.
- The tracked changes of a document are still read as before; the box "Keep the tracked changes as proposals" does not change the comments (they are always read).

### Known limits

- **Checked by hand in this build**: the comments in the interface, the export and the import (on documents with 20 to 33 comments, replies and resolved threads), the notes tab and the counters. A document with several hundred comments has not been tried.
- A comment is on **one paragraph** (a range over several paragraphs in Word is brought back to the first one); a comment on an **image**, in a **footnote** of Word or in a **header** is kept to be attached. "Closed by" is not known for a thread resolved in Word.
- Claude finds the passage of a comment itself in the chapter; it can be mistaken when the same words come back.
- The limits listed under 0.1.1 to 0.1.7 still apply, except those that were lifted.

## 0.1.7 — test build (10 October 2026)

Eighth test build of the portable program, delivered as **`PersonalVision - 0.1.7.exe`** (Windows). This one is about **tracked changes in both directions** (a Word document that is imported, proposals that are exported) and about **protecting the text while Claude works**. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.1.6

- **Import of a Word document with tracked changes** (eye menu › **Import (.docx)**): the window has a new box, **"Keep the tracked changes as proposals"**, checked by default. Checked, the text of the new project is the text **as it was before the changes**, and each change waits in the **Changes** tab with its author and its date ("By Marie (Word)"), to accept or refuse like Claude's; "Accept all" gives the final text. Unchecked, the changes are accepted, as before. Everything that was read in a returned document is read here too (deletions, additions, modifications, paragraphs added, deleted, replaced, cut or joined, raw texts, footnotes, titles, calls of footnotes). Comments are still left aside. The report of the import counts the changes.
- **Export of the waiting proposals as tracked changes** (eye menu › **Export (.docx)**): when proposals are waiting (Claude's, or those of a Word document), a small window offers to **include them in the Word file as tracked changes**, with their author and date, and **their reasons as comments**. Written: changes inside a paragraph (in the text and in footnotes), **whole paragraphs** put in, taken out or replaced, **titles** (scene, chapter, book; the number in front is never touched), and **footnote calls** taken out or put in with their note. The text of the project is not changed. The Word file is for **reading and advice**: what a reader decides in Word is not taken back. Not written, and counted in a message: the title of a chapter when titles are hidden, and a whole paragraph whose new text holds the call of a footnote.
- **Text protected while Claude works**: the chapter files are **read-only** while Claude holds its lock (they are free again when the lock ends, runs out, or when you take back control). If a chapter is changed anyway during the lock, or in the minute after, a **banner** says so with **"Restore the previous text"** and "Keep the changes".
- **A lock that has run out is removed by the application**, and the skill now knows how to lift its lock **without deleting a file** (it writes it again already expired, reads it back, and says honestly if that did not work).
- **Menu**: "Import" and "Export" of the eye menu are named **Import (.docx)** and **Export (.docx)**; the item that imported the revisions of a returned document is **hidden** for now (the import of a document does the same).

### Good to know

- **To re-import**: **the skill has changed** (how to lift the lock without a terminal): save it again from the Claude tab and import it again in Claude Desktop.
- **The tracked changes of an exported file come back the same**: importing the exported document again gives the same proposals, without duplicates.
- **Chapters read-only**: an editor that opens a chapter file during Claude's lock will see it as read-only; this is the point.

### Known limits

- **Checked by hand in this build**: the import of a Word document revised in Word (more than 200 changes), and the export of every kind of proposal, opened in Word. A document with several thousand changes has not been tried.
- A terminal can still remove the read-only mark (a Claude Code that decides to write in the chapters); the banner then reports it. Without a lock, an outside change is not told from a OneDrive synchronisation.
- Comments of a Word document are not imported yet; changes of formatting are ignored.
- The limits listed under 0.1.1 to 0.1.6 still apply, except those that were lifted.

## 0.1.6 — test build (9 October 2026)

Seventh test build of the portable program, delivered as **`PersonalVision - 0.1.6.exe`** (Windows). This one is about **footnotes in Word and with Claude**, and about **the tracked changes of a Word document that a reader sends back**. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.1.5

- **Footnotes in the exported Word file**: they are real Word footnotes (the number in superscript, the text at the foot of the page, 10 pt), numbered by Word in the order of the novel. Bold, italic and notes of several paragraphs are kept.
- **Claude and the footnotes**: Claude can now propose corrections on the **text of a footnote**, the same way as for the text of a scene. The proposal shows in the Changes tab ("Note n") and in the pane of the note, in red and green. Claude never adds, removes or moves a note.
- **Page numbers** in the exported Word file: the number of the page, centred at the foot of every page.
- **Import of the tracked changes of a Word document** (menu ☰ › **Import Word revisions**). You export a Word file from your project, a reader (a co-author, an editor) revises it in Word in **Review mode**, and you bring the revisions back **as proposals** in the Changes tab, to accept or refuse one by one, like Claude's, saying that they come from Word, from whom and when ("By Marie (Word) · 8 d ago").
  - Read: **deletions, additions and modifications** inside a paragraph; paragraphs **added**, **deleted**, **replaced**, **cut in two** or **joined**; changes in **raw texts**, in the text of **footnotes**, in the **titles** of scenes, chapters and of the project; footnote **calls added or taken out** (taking out a call takes the note out too).
  - How it works: the paragraphs of the returned document are put beside those of the project, so **the text of the project must not change while the Word file is out**. Importing the same document again does not bring back what is already waiting or what you accepted or refused.
  - Not read, and counted in the report that is shown after the import: **comments**, changes of formatting, titles of chapters when they are hidden, and a change that mixes a text and a footnote call.
- **Search and replace**: an apostrophe typed on the keyboard (') finds the typographic one of the text (’), and the other way round; a space finds the no-break spaces (before "?", ":"…). "qu'elle" is now found.
- **Footnote pane**: the **Bold** and **Italic** buttons of the Formatting tab work on the note being written; the other buttons of the Structure section are greyed there.
- **Feedback messages** (the black pop-up) stay while the pointer is on them. The one of the export names the file as a **link**: a click opens the document in Word.
- **Additions** of Claude's and Word's proposals are shown in a more vivid green.
- **Development version**: a small "dev" badge in the title bar tells it apart from this delivered program (the badge is not in the delivered program).

### Good to know

- **To re-import**: **the skill has changed** (footnotes, and the new kinds of proposals are described): save it again from the Claude tab and import it again in Claude Desktop. Claude itself only proposes changes inside one paragraph; the proposals of paragraphs, titles and calls of notes come from Word.
- **The Word file must come from the project**: the revisions are put back by comparing paragraphs. If the text of the project changed since the export, the report says how many paragraphs are not recognized.
- **The same footnote after an import**: Word numbers footnotes again when a reader adds or removes one; the application finds the notes by the order of their calls, so they are not mixed up.

### Known limits

- **Not yet checked by hand in this build**: the import of revisions was tried on an export of a real novel with revisions put in the file by a script (and on about ten revisions made in Word by the author), **not on a Word file revised for real by a reader**, nor with several hundred revisions.
- Comments of a Word document are not imported yet; changes of formatting are ignored.
- The limits listed under 0.1.1 to 0.1.5 still apply, except those that were lifted (footnotes in Word and for Claude, bold and italic in a note).

## 0.1.5 — test build (9 October 2026)

Sixth test build of the portable program, delivered as **`PersonalVision - 0.1.5.exe`** (Windows). This one brings **footnotes**, **raw texts**, **bulleted lists**, the **empty paragraph** and the **import of a Word document**. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.1.4

- **Footnotes** (Formatting tab › **¹** button):
  - A footnote call is a small violet number; the numbers are automatic and run through the whole novel. Hovering a number shows a round bubble that is easier to click.
  - A click opens the note in a **pane at the foot of the editor**, where it is edited like text (bold, italic with Ctrl+B / Ctrl+I, several paragraphs). The pane has previous / next, delete and close (or Esc); the page follows the note, and the call of the open note is marked in the text.
  - The text of the notes counts in the signs, and is found and replaced by the search. In the file a note is written `[^label]` and `[^label]: text`.
  - Project tab: **"Footnote count per scene"** shows in the navigation how many notes each scene holds (off by default).
  - **Not yet**: footnotes are **not written in the exported Word file**, and Claude does not know them.
- **Raw text**: text that is in no chapter and no scene, without a title or a number, in a dashed rounded frame. It can be moved, deleted, turned into a scene or a chapter, or cut at the cursor with the **Sc** and **Ch** buttons. It counts in the signs and is exported without a title. In the file it starts with `<!-- raw -->`.
- **Empty paragraph**: a single empty paragraph is kept (an author's short ellipse). Several in a row become one; one at the start or the end of a scene is removed. In the file it is a line `&nbsp;`; in Word it is a real empty paragraph.
- **Bulleted lists** (Formatting tab › list button): one level, in scenes and raw texts. Nothing turns into a list by itself when you type "-". Enter makes a new bullet; Enter on an empty bullet ends the list. A bullet counts for one sign and is not searched. Real bullets in the exported Word file.
- **Import of a Word document** (eye menu › **Import…**, or the **Import** button of the empty screen): a window asks for the `.docx`, an optional **file of correspondence** of styles (YAML, remembered from one time to the next) and an **empty folder**; the result is always a **new project**.
  - By default "Title" is the title of the project, "Heading 1" a chapter, "Heading 2" a scene; what is outside a chapter becomes a raw text. The footnotes, the bold and italic, and the bullets are kept. A report of the import is shown and saved as `resources/import.md`.
  - A sample file of correspondence is in the docs (`poissons-rouges.yaml`).
- **Project tab**: a **Project folder** section shows the path of the project, with buttons to open the folder and to copy the path.
- **Empty screen**: the buttons are now **New**, **Open**, **Import**, in that order.

### Good to know

- **To re-import**: **the skill has changed** (empty paragraph, raw text and list items): save it again from the Claude tab and import it again in Claude Desktop.
- An existing file in which a dialogue starts with "- " (a short dash) is read as a list. Files written by PersonalVision protect such lines.
- Footnotes pasted into a scene are plain text, as any paste is.

### Known limits

- **Not yet checked by hand in this build**: the exported Word file with bullets and empty paragraphs was not opened in Word; the Backspace key at the start of a bullet; the import of a very long document (a whole novel in one raw text).
- A replacement that covers the call of a note removes the call and leaves the note without a place.
- A chapter that is "online only" (OneDrive) is not recognized as a raw text until it is downloaded.
- Not imported from Word: comments, tracked suggestions (the final text is taken), images, tables, numbered lists (the text stays). A prologue becomes "Chapter 1 – Prologue".
- The limits listed under 0.1.1 to 0.1.4 still apply, except those that were lifted (empty paragraphs).

## 0.1.4 — test build (7 October 2026)

Fifth test build of the portable program, now delivered as **`PersonalVision - 0.1.4.exe`** (Windows). This one is about **languages**: the interface follows the language of the system, a project has a language of its own, Claude works in the language of the author, and there is a spell checker. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.1.3

- **The file is named `PersonalVision - <version>.exe`** (it was `personal-vision-<version>.exe`). The name has spaces in it; the program inside is the same kind of portable file.
- **Interface language at first launch**: if you have not chosen a language in Settings, the interface is in French when the first language of the system is French, and in English otherwise. A choice made in Settings always wins.
- **Language of the text of a project** (Project tab › **General** › "Text language", French or English): it is the language of the novel, not of the interface.
  - It tells Word which language to proofread the exported file in (`fr-FR` or `en-US`), and the editor which language the text is in.
  - A project that says nothing is French, so your existing projects do not change; changing the language of a project never rewrites what is in its files.
  - A **new project** takes the language of the interface when it is created. An English project starts with "Chapter 1 – …" headings and a file named `01-untitled.md`; you can change its language afterwards.
- **Spell checking** (Project tab › General › "Spell checking"): on by default; it underlines misspelled words in the text of the scenes, with the spell checker of the system. It is a setting of the project and can be turned off. Titles are not checked.
- **Claude works in the language of the author**: the skill is now written in English and tells Claude to talk to you in the language you write to it in, to write in that language what you read in PersonalVision (the task, the request and the reason of each change), and to follow the language and typography **of the manuscript** — read from the "Text language" of the project. Claude never translates the text without being asked.
- **Messages in English**: the command line used by Claude and the errors written by the program are in English; PersonalVision tells you the ones you can meet in the language of the interface.
- **Small things**: the time shown in the Claude tab follows the language of the interface; the files kept in `resources/little-darlings/` are named with "scene" and "chapter" for an English project; the empty-screen and Project-tab help texts are tidier; the Project tab has a **General** section above **Chapters**.
- **Inside**: the texts of the interface are now written in English in the code, with French as a translation (nothing changes on screen for a French reader).

### Good to know

- **To re-import**: **the skill has changed** (language rules, reading the language of the project, quoting the path of the program): save it again from the Claude tab and import it again in Claude Desktop.
- **The name with spaces**: the skill now quotes the path of the program that it reads in `cli.txt`. If you ever run the command line by hand, put the path between quotes.
- **Spell checking depends on the machine**: it uses the spell-checking languages of Windows. If the language of the text is not among them, nothing is underlined (or the checker of another language is used). I could not check that the language of the project picks the dictionary.
- **Settings of the device** (language of the interface, author, zoom, the list of recent projects…) are still kept in the application profile; this has not changed.

### Known limits

- **Not yet checked by hand in this build**: the language of the system at first launch (it is covered by automatic tests, not tried on an English system), the skill in both languages in Claude Desktop, and the spell checker in English.
- The limits listed under 0.1.1, 0.1.2 and 0.1.3 still apply, except those about Word and the mouse on the title bar, which have since been checked.
- The English texts of the interface have not been reviewed by a native speaker.

## 0.1.3 — test build (5 October 2026)

Fourth test build of the portable program (`personal-vision-0.1.3.exe`, Windows). It remembers the projects you opened lately and straightens the scene numbers. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.1.2

- **Recent projects**: the last 5 projects opened are remembered, the latest first.
  - On the "Aucun projet ouvert" screen they are listed under the two buttons; in the eye menu, "Projets récents" opens a flyout with the same list (greyed while the list is empty).
  - Each entry shows the name of the folder and, small and grey under it, where the folder is (the full path shows on hover). A click opens the project.
  - If the folder is gone (moved, deleted, a drive or OneDrive that is not there), a message says so and the entry is removed from the list.
- **Scene numbers**: the small frame that holds the number of a scene rode too low next to the scene title; it now sits at the height of the title, at every reading zoom.

### Good to know

- **To re-import**: nothing changed in the skill, so there is no need to import it again in Claude Desktop.
- **The list is kept on this device** (with the zoom and the settings, in the application profile under `%LOCALAPPDATA%\com.personalvision.app\`), not next to the program: copying the `.exe` to another machine starts with an empty list. A OneDrive folder that is only temporarily offline counts as missing and is removed.

### Known limits

- **Not yet checked by hand in this build**: the recent projects were tried by script on a development build of the program (opening, the eye menu flyout, the empty screen, a folder that disappears), and the alignment of the scene numbers was judged in a development window, not in the compiled 0.1.3.
- Everything listed as not yet checked under 0.1.1 and 0.1.2 still applies.

## 0.1.2 — test build (5 October 2026)

Third test build of the portable program (`personal-vision-0.1.2.exe`, Windows). It moves around the text more easily and cleans up some wording. What PersonalVision does is described under 0.1.1 below; as before, try it **on copies of a project**.

### What's new since 0.1.1

- **Arrow keys between scenes**: at the edge of a scene, the arrow keys go on into the next or the previous scene, so the novel reads as one continuous text.
  - → at the very end of a scene goes to the start of the next one; ← at the very start goes to the end of the previous one.
  - ↓ on the last line and ↑ on the first line cross over too, keeping the horizontal position of the cursor.
  - Asterisms, folded scenes and "online only" chapters are stepped over, and the cursor passes from one chapter to the next without stopping on the titles.
  - Nothing happens at the very start or end of the novel, or with Shift, Ctrl or Alt held down (a selection stays in its scene).
- **Click in the margins**: a click on the left of the text puts the cursor at the start of the line at the height of the click; on the right, at the end of the line. It works for the lines of a scene and for chapter, scene and project titles, on the paper and on the grey area beside it.
- **Menu eye**: it blinks and glances down to the right once when the pointer reaches it (0.5 second, off if Windows is set to reduce animations). Its outline keeps its colour while hovered.
- **Character counts**: the chapter counter reads "12 345 signes (espaces comprises)" in French and "12,345 characters (incl. spaces)" in English, with no tooltip. The total in the status bar follows the language for its thousands separator, and "characters (incl. spaces)" replaces "characters (with spaces)".
- **Status bar**: the "Connecté" indicator is gone: it was a leftover of the first mock-ups and checked nothing.
- **Wording**:
  - the empty screen no longer shows "Ouvrez un projet existant, ou créez-en un nouveau.", and the Project tab no longer shows "Aucun projet ouvert : ses options apparaîtront ici.";
  - tooltips: "Astérisme" (Formatting tab), "Augmenter le zoom", "Masquer le panneau des onglets" and "Afficher le panneau des onglets".

### Good to know

- **To re-import**: nothing changed in the skill since 0.1.1, so there is no need to import it again in Claude Desktop.
- **End of a wrapped line**: a click in the right margin goes to the end of the line as the End key does. On a line that wraps, that is after the space that ends it, so a letter typed right away can appear at the start of the next line.

### Known limits

- **Not yet checked by hand**: the arrow keys between scenes and the clicks in the margins were tried by script on the real 0.1.2 program, on a small test project (a step over an asterism, a change of chapter, left and right margins and the grey area beside the paper), not with a real keyboard and mouse. A chapter that is not on the page yet, when the arrow keys lead into it, was not seen.
- Everything listed as not yet checked under 0.1.1 still applies: moving the window with the mouse, resizing it by its edges, double-clicking the title; how the `.docx` renders in Word; genuinely "online only" files on OneDrive; Cowork or cloud execution; macOS.
- Selecting text across several scenes (or all of it) is not possible yet: a selection stays inside the scene where it starts.

## 0.1.1 — test build (4 October 2026)

Second test build of the portable program (`personal-vision-0.1.1.exe`, Windows, about 5.7 MB). This is not version 1.0 yet: it is meant for trying the software on real texts, **on copies of a project**.

### What PersonalVision does

**Write**
- A project is a folder: one Markdown file per chapter, scenes inside it, everything in readable text. Nothing is locked in a format of its own.
- A word-processor-like editor (bold, italic), one scene after another in a continuous scroll, with collapsible scenes and a first-line indent on every paragraph. Pasting is always plain text.
- Automatic saving. Works with a OneDrive folder: an "online only" file is opened only on demand, and a change made elsewhere is picked up or reported.
- New, Open and Close project; project title; "Chapter title" option; "No chapter" option for a short story.
- Asterism (a "*" separator between two scenes).

**Find your way around**
- Navigation panel: insert, rename, delete, copy, cut, paste and move chapters and scenes by drag and drop. Whatever is deleted is kept in `resources/little-darlings/`.
- Find and replace across the whole novel (no regular expressions), with a confirmed and undoable "Replace all".
- Novel sign count in the status bar; reading zoom.
- Right-click menu in the text (cut, copy, paste, search) connected to the clipboard.

**Get help from Claude**
- PersonalVision provides a **skill** for Claude Desktop (Claude tab: "Save the skill for Claude Desktop…", then import it in Claude Desktop).
- Claude reads the text and **proposes** changes: it never writes into the chapters itself. While it works, the text is read-only (banner, "Take back control" at any time).
- Proposals appear in the text (removals in struck-through red, additions in green) and in the Changes tab, where you accept or refuse them one by one, or all at once.

**Deliver**
- Word (`.docx`) export of the whole novel, with Word's default styles, a page break per chapter, italic and bold kept.
- Settings: author (written into the Word file) and interface language (French or English).

### What's new since 0.1.0

- **Icon**: the PersonalVision eye in a rounded square, larger in its frame.
- **Window**: it opens maximized and fills the free area of the screen (the status bar was cut off on a 1280 × 800 screen).
- **Per-chapter sign counter**: new option in the Project tab, off by default; it discreetly shows, next to each chapter's title, its number of signs, spaces included.
- **First-line indent**: the first paragraph of a scene now has its indent, like the others.
- **Claude's suggestions**:
  - the page jumps to the first suggestion when they arrive, if it is not already on screen;
  - the lock is set as soon as Claude has found the project, before it reads (so the banner appears while it reads and analyses);
  - the Claude tab shows the project folder with a "Copy the folder" button: give this folder to Claude in your request, as it cannot know which project is open;
  - no more Claude message in the status bar (the banner, the title bar and the tab are enough).
- **Menu**: "Open in a new window" is removed (it did nothing).
- **Fix**: the delete cross of an asterism is centred in its circle, and the circle is aligned with the asterism.
- **File name**: the executable carries its version in its name, and the version is shown at the bottom of the ☰ menu.

### Good to know

- **To re-import**: after each update, save the skill again from the Claude tab and re-import it in Claude Desktop, so that Claude follows the up-to-date instructions.
- **Windows**: the program is not signed, so a SmartScreen warning may appear on first launch ("More info", then "Run anyway"). It uses WebView2, which is present on Windows 11.
- **Device settings** (author, language, zoom, panel widths, theme): they are kept in the application profile under `%LOCALAPPDATA%\com.personalvision.app\`, not next to the program. Copying the `.exe` elsewhere therefore does not carry these settings. This is planned for later.

### Known limits

- **Not yet checked by hand**: moving the window with the mouse, resizing by its edges, double-clicking the title to maximize; how the `.docx` renders in Word; behaviour with genuinely "online only" files on OneDrive; the whole flow with Cowork or cloud execution; macOS.
- **Word export**: no first-line indent in the text, headings look as Word's default settings make them, no Word template.
- **English**: the translation has not been reviewed by a native speaker. "Chapitre n" headings come from the project's numbering format and stay in French.
- **Not there yet**: built-in help, "About" screen, text style settings, import of the corrections from a reviewed Word document, project memory for Claude, snapshots.
