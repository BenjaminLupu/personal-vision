# PersonalVision — User Guide

**Version described: 0.6.0 (test build, Windows).**

PersonalVision is a light, portable writing program for long texts. This is an experiment to build writing software that aligns with how I currently use Word, OneDrive, and Claude.



## Contents

1. [The interface at a glance](#1-the-interface-at-a-glance)
   - [1.1 Starting PersonalVision](#11-starting-personalvision) · [1.2 The main window](#12-the-main-window) · [1.3 The title bar and the main menu](#13-the-title-bar-and-the-main-menu) · [1.4 The navigation panel](#14-the-navigation-panel) · [1.5 The page](#15-the-page) · [1.6 The tabs panel](#16-the-tabs-panel) · [1.7 The status bar, zoom, panels and theme](#17-the-status-bar-zoom-panels-and-theme)
2. [Main feature: writing and organising your book](#2-main-feature-writing-and-organising-your-book)
3. [Main feature: searching and replacing](#3-main-feature-searching-and-replacing)
4. [Main feature: comments](#4-main-feature-comments)
5. [Main feature: revising — Claude, Word reviewers and yourself](#5-main-feature-revising--claude-word-reviewers-and-yourself)
6. [Main feature: Word import and export](#6-main-feature-word-import-and-export)
7. [Details: saving, OneDrive and several computers](#7-details-saving-onedrive-and-several-computers)
8. [Details: character counts, the marker "where I am", and other small things](#8-details-character-counts-the-marker-where-i-am-and-other-small-things)
9. [Details: settings and project options](#9-details-settings-and-project-options)
10. [Details: what a project looks like on disk](#10-details-what-a-project-looks-like-on-disk)
11. [Details: how Claude and PersonalVision exchange files](#11-details-how-claude-and-personalvision-exchange-files)
12. [Details: keyboard and mouse reference](#12-details-keyboard-and-mouse-reference)
13. [Details: known limits](#13-details-known-limits)
14. [Troubleshooting](#14-troubleshooting)

---

## 1. The interface at a glance

### 1.1 Starting PersonalVision

- **There is nothing to install.** PersonalVision is a single file, `PersonalVision - 0.6.0.exe`. Put it anywhere (a folder, a USB stick, OneDrive) and double-click it. It needs the "WebView2" component of Windows, which is built into Windows 11 (on an old Windows 10, it may have to be added from Microsoft's website).
- **It never needs the internet.** It has no account, no sign-in, and sends nothing anywhere. (Claude Desktop, the assistant you can use alongside it, is a separate program with its own connection; see [section 5.3](#53-working-with-claude).)
- **A project is a folder.** The first time you start the program, nothing is open:

![The empty window: No project open, with the buttons New, Open and Import, and the list of recent projects](images/no-project.png)

*Figure 1 — The window when no project is open. **New** creates a project in an empty folder, **Open** opens an existing project folder, **Import** creates a project from a Word document. The five most recently opened projects are listed underneath (a small cross at the right of each one removes it from the list; the project itself is not deleted). With no recent project, the block says “No recent project”.*

You can also start the program with a project folder (for example by dragging the folder onto the `.exe` in Windows Explorer).

### 1.2 The main window

![The main window with eleven numbered markers](images/interface-overview.png)

*Figure 2 — The main window, with a project open.*

| #      | What it is                       | What it does                                                                                                                          |
| ------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **1**  | **Menu button** (the eye logo)   | Opens the main menu: save, open, import, export, panels, settings.                                                                    |
| **2**  | **File name and save indicator** | The name of the chapter file you are reading; a dot says whether your work is saved (see [1.3](#13-the-title-bar-and-the-main-menu)). |
| **3**  | **Theme and window buttons**     | Switch between light and dark theme; minimise, maximise, close.                                                                       |
| **4**  | **Navigation panel** (left)      | The structure of your book: title, chapters, scenes. Click to jump.                                                                   |
| **5**  | **The page** (centre)            | Your whole book as one continuous sheet of paper.                                                                                     |
| **6**  | **Tab column**                   | Up to eight tabs: Project, Formatting, Find/replace, Dictionary, Changes, Comments, Footnotes and Claude (this last one is hidden at first: see [1.6](#16-the-tabs-panel)). Rest the pointer on an icon for what it is for.                                                      |
| **7**  | **Tab content** (right panel)    | The tools of the selected tab.                                                                                                        |
| **8**  | **Counts**                       | Number of characters (including spaces) and/or of words in the whole book, as the project chooses.                                                                            |
| **9**  | **Reading zoom**                 | Make the page larger or smaller on your screen.                                                                                       |
| **10** | **Fold/unfold both panels**      | One click hides both side panels, for a distraction-free page; click again to bring them back.                                        |
| **11** | **Panel edge button**            | Hides (or shows) one panel.                                                                                                           |

The look is deliberately quiet: the interface steps back, and **the colour terracotta is used for whatever you can click or whatever is active**. Blue marks proposed changes, yellow marks search results, purple marks footnotes, and amber marks comments. The window opens maximised.

The two side panels can be resized by dragging their inner edge (double-click the edge to restore the default width). Their widths are remembered on your computer.

### 1.3 The title bar and the main menu

PersonalVision draws its own title bar. From left to right:

- **The menu button** — the eye logo with a small arrow. Its menu contains:

![The main menu](images/main-menu.png)

*Figure 3 — The main menu.*

| Entry                             | What it does                                                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Save** (Ctrl+S)                 | Saves immediately (PersonalVision also saves by itself; see [section 7](#7-details-saving-onedrive-and-several-computers)).    |
| **New** (Ctrl+N)                  | Creates a project in an *empty* folder you pick. A folder that already contains anything is refused.                           |
| **Open** (Ctrl+O)                 | Opens an existing project folder. The project that was open is saved first.                                                    |
| **Recent projects**               | The last five projects, with their location; the cross at the right of a project removes it from the list (the project is not deleted). A project whose folder no longer exists is removed from the list, with a message. |
| **Import (.docx)**                | Creates a new project from a Word document ([section 6.3](#63-importing-a-word-document)).                                     |
| **Export (.docx)**                | Writes your whole book to a Word file ([section 6.1](#61-exporting-to-word)).                                                  |
| **Close**                         | Closes the *project* (not the program). Unsaved typing is saved first.                                                         |
| **Navigation** / **Tools**        | Show or hide the left and right panels (a tick means shown).                                                                   |
| **Tabs**                          | Show or hide each tab of the right panel individually (the way to bring back a tab you closed).                                |
| **Go to the marker** (Ctrl+Alt+R) | Takes the page to your "where I am" marker ([section 8.2](#82-the-marker-where-i-am)). Grey if you have no marker.             |
| **Settings**                      | Your name and the language of the interface ([section 9.1](#91-settings-this-computer)).                                       |
| *Version 0.6.0*                   | At the foot of the menu.                                                                                                       |

The menu closes by itself shortly after the pointer leaves it, or when you press Esc or click elsewhere.

- **The file name** (centre): the chapter file you are currently *reading* — it changes as you scroll.
- **The save dot**: **green** = everything is saved; **grey** = you have typed something not yet saved (it is saved after a short pause); **red** = a save failed (hover for the reason). After a save, the date and time of the last save appear beside the dot. The dot blinks once when a save finishes. While Claude is working on your text, it shows **Read-only** instead.
- **The theme button** (moon/sun): light and dark theme. The program starts in the theme of your Windows settings; the button changes it for the current session.
- **Minimise, maximise/restore, close.** Closing the window quits the program (unsaved typing is saved first; if it cannot be saved, you are asked whether to stay or quit anyway).

You can move the window by dragging the title bar, and maximise it by double-clicking it.

### 1.4 The navigation panel

![The navigation panel with scene numbers, an asterism line, and counters](images/navigation-panel.png)

*Figure 4 — The navigation panel. Chapters are in bold; the chapter you are working in is in terracotta. Scenes are listed under their chapter with their number in a small rounded box. A "\*" line is an asterism (a scene break). The pills on the right are counters.*

What you see, from top to bottom:

- **The project title** (first line, in bold). Click it to go to the top of the page and edit the title.
- **Chapters and scenes.** Click any of them and the page jumps there instantly, with the cursor at the beginning. A small dot marks the scene where your cursor is; a light grey band marks the place you are *reading*: the scene that holds your cursor as long as the cursor is on screen, otherwise the place the page has scrolled to. When the marker "where I am" takes the page somewhere (when the project opens, Ctrl+Alt+R), the band is on its scene at once.
- **Epigraphs** appear as a line with quotation marks and their first words in grey italics (see [2.3](#23-asterisms-raw-texts-footnotes-and-lists)). **Asterisms** appear as a centred "\*" between two scenes, and **raw texts** (text not yet placed in a scene; see [2.3](#23-asterisms-raw-texts-footnotes-and-lists)) as a line of grey italics with their first words.
- **Counters** (the coloured pills on the right of a scene): the number of notes (purple), proposed changes (blue), comments (amber) and search results (yellow) in that scene. Clicking a pill takes you to the first one. Which counters are shown is chosen with the **Counters** menu at the foot of the panel:

![The Counters menu](images/navigation-counters.png)

*Figure 5 — The Counters menu. Only "Search results" is on at first; your choice is remembered on this computer.*

Right-click in the panel to insert, move, cut, copy, paste, rename or delete chapters and scenes — see [section 2.4](#24-organising-the-book-from-the-navigation-panel).

If you work on short stories, the project option **No chapters** removes the chapter level: scenes become the first level of the list.

### 1.5 The page

![The page with seven numbered markers](images/page-elements.png)

*Figure 6 — The page, with some of its elements.*

The whole novel is one continuous sheet of paper, from the title to the last chapter, in Times New Roman. You scroll through it as through a long document; PersonalVision loads the chapters around the one you are reading, so it stays fast however long the book is. After the last text there is a long blank, so that the end of the book can be scrolled up to the top of the screen and the cursor is not stuck at the bottom of the window; it is only space, not empty lines, and it is in no count and no export.

| #     | Element                                                   | Meaning                                                                                                                                       |
| ----- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | **Chapter title** with a small grey **character counter** | The chapter title, numbered automatically ("Chapter 1 – …"). The counter is an optional project setting.                                      |
| **2** | **Scene title**                                           | A scene has only a title. Its number (in the small rounded box) is automatic, runs through the whole novel, and is not part of what you type. |
| **3** | **Commented words**                                       | Dotted underline and a small bubble: someone left a comment here ([section 4](#4-main-feature-comments)).                                     |
| **4** | **Change bar in the left margin**                         | A blue bar next to a proposed change ([section 5](#5-main-feature-revising--claude-word-reviewers-and-yourself)).                             |
| **5** | **A proposed change**                                     | Text proposed for removal stays, struck through in red; text proposed for addition is in green.                                               |
| **6** | **Footnote call**                                         | A small purple superscript number; hover it to read the note ([2.3](#23-asterisms-raw-texts-footnotes-and-lists)).                            |
| **7** | **Asterism**                                              | A centred "\*" separating two scenes.                                                                                                         |

A few more things to know about the page:

- Your text is *not* typed in Markdown: it is a word-processor view. Bold and italic are applied with Ctrl+B and Ctrl+I, the superscript with Ctrl+Shift+=, a shout with Ctrl+Shift+A and a lowered voice with Ctrl+Shift+B.
- Paragraphs have a first-line indent on screen (a display rule only; the files are not changed).
- A click in the white margin to the left of a line puts the cursor at the **beginning** of that line; a click in the margin to the right puts it at the **end** (like the Home and End keys). A **double-click in the left margin** puts the "where I am" marker ([8.2](#82-the-marker-where-i-am)).

### 1.6 The tabs panel

The right panel has a column of up to eight icons. Each opens a tab; only one is visible at a time. Rest the pointer on an icon to see what its tab is for. The name of the open tab and a cross to close it are at the top of the panel (closing the last tab hides the panel; **Menu › Tabs** brings tabs back). The **Claude** tab is hidden the first time: show it with **Menu › Tabs › Claude**. PersonalVision remembers, from one launch to the next, which tabs are shown, which one is in front and whether each side panel is open.

| Icon           | Tab              | What it is for                                                                                                                                           |
| -------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open book      | **Project**      | Settings of the current project: language, spell checking, chapters, Word template.                                                                      |
| **T**          | **Formatting**   | Bold, italic, and the structure buttons (asterism, footnote, bullet list, new scene/chapter, unnumbered chapter, text without scenes, part, epigraph, raw text).                                                  |
| Magnifier      | **Find/replace** | Search and replace across the whole book.                                                                                                                |
| Book with an A | **Dictionary**   | The French dictionary, with no network: the forms of a word, its conjugation, its synonyms ([8.4](#84-the-french-dictionary)).                          |
| Annotated page | **Changes**      | Proposed changes from Claude, from a Word reviewer, and from yourself — and the **Propose changes** switch. A dot on the icon says that this mode is on. |
| Speech bubble  | **Comments**     | Read, write and answer comments.                                                                                                                         |
| **N¹**         | **Footnotes**    | Read and edit footnotes.                                                                                                                                 |
| Claude symbol  | **Claude**       | The skill to give to Claude Desktop, and what Claude is doing. Hidden at first: **menu › Tabs › Claude** shows it.                                                                                                            |

Here are the first two, which you will use most:

![The Project tab](images/tab-project.png)

*Figure 7 — The Project tab: the project folder (with buttons to open it in Explorer and to copy its path), language of the text, spell checking, the counts, chapter options (with the titles and the counts of the parts), and the Word template.*

![The Formatting tab](images/tab-formatting.png)

*Figure 8 — The Formatting tab (the **Structure** buttons are now at the top, before the text style; the image is older): the Bold, Italic, Superscript, Scream and Lower the voice buttons, then the Special characters palette (capitals with accents, Ç, œ and Œ, dashes, guillemets and the ellipsis) with a reminder of the keyboard rules, then the Structure buttons: asterism (\*), footnote (¹), bulleted list, "Sc" (start a scene here), "Ch₁" (start a numbered chapter here), "Ch" (insert an unnumbered chapter), "Tx" (insert a text without scenes), "Pt" (insert a part before the chapter), "Epigraph" (quotation marks), and "Add a raw text" (dotted square).*

The other tabs are described with their features: Find/replace in [section 3](#3-main-feature-searching-and-replacing), Comments in [section 4](#4-main-feature-comments), Changes and Claude in [section 5](#5-main-feature-revising--claude-word-reviewers-and-yourself), Footnotes in [2.3](#23-asterisms-raw-texts-footnotes-and-lists).

### 1.7 The status bar, zoom, panels and theme

- **Bottom left — counts.** "2,931 characters (incl. spaces) · 512 words": the whole book, updated as you type. Characters and words are chosen apart in the Project tab ([8.1](#81-character-counts)).
- **Bottom right — reading zoom.** **−** and **+** change the size of the page from 80 % to 150 % in steps of 10 %. This is a personal reading preference: it never changes your files, and each computer remembers its own value.
- **Bottom centre — the fold button.** Hides or shows both side panels at once. **The Tab key does the same thing, everywhere** — including inside the text — so Tab never inserts a tab character or moves between fields.
- **The small buttons on the edge of each panel** hide that panel alone. When a panel is hidden, a narrow strip on the window's edge brings it back.
- **A dark theme** exists, and looks like this:

![The main window in the dark theme](images/interface-dark.png)

*Figure 9 — The dark theme.*

At the bottom of the screen a small dark bubble sometimes appears for a couple of seconds to confirm something ("Moved: …", "Pasted: …", "Path copied.") or to explain a refusal. Keep the pointer on it to keep it open.

---

## 2. Main feature: writing and organising your book

### 2.1 Projects, chapters and scenes

**A project is a folder.** Inside, each **chapter is one file** (`01-the-harbour.md`, `02-the-salt-road.md`…), in the order of their names, and the little program-specific settings sit in a `resources` subfolder. ([Section 10](#10-details-what-a-project-looks-like-on-disk) shows the whole layout.) The files are plain Markdown text: you never have to look at them, but any text editor can open them.

**A chapter contains scenes.** Each scene has a title and a body of text. The structure is:

```
Book title
 └─ Chapter 1 – The Harbour
     ├─ 1  Before dawn
     └─ 2  The letter
 └─ Chapter 2 – The Salt Road
     ├─ 3  Departure
     └─ …
```

- **All text lives in scenes.** A chapter can be empty (just a title) while you plan your book; a freshly created chapter comes with one empty scene titled "…".
- **A title you leave empty reads "…"** (three dots). The "…" is a placeholder: write a title whenever you like.
- **Numbering is automatic.** Chapters are numbered in order ("Chapter 1 – "), scenes are numbered in order *across the whole novel* (they do not start again at 1 in each chapter). When you move, insert or delete a chapter or scene, the numbers — and the numeric prefixes of the chapter file names — are renumbered by themselves. You can change the wording of the numbers ("Chapter 3 – " vs "Part III: ") in `resources/styles.yaml` ([section 10](#10-details-what-a-project-looks-like-on-disk)).
- **The book title** is optional. It is shown, centred, above the first chapter, and is edited in place.
- **Parts.** A novel can be divided into parts ("Partie 1", "Partie 2"…): a part is a separator between chapters, with a number, a title that is optional and no text; the chapters that follow it, up to the next part, are in it. See [2.4](#24-organising-the-book-from-the-navigation-panel).
- **Unnumbered chapters** (prologues, interludes, epilogues). A chapter can be left out of the numbering: it has a title (always shown, even when the titles of the chapters are hidden) and no number, and the numbered chapters around it keep theirs. Its scenes are numbered like all the others. It is otherwise a chapter: it holds scenes, notes, comments and an epigraph, and is renamed, moved, copied and deleted like one. See [2.4](#24-organising-the-book-from-the-navigation-panel).

**To create a project:** Menu › **New**, pick or create an empty folder. You get one chapter with one scene, ready to write. **To work on an existing project:** Menu › **Open** (Ctrl+O). The project that was open is saved first.

**To edit a title** (chapter, scene or book): click on it in the page and type; **Enter** validates and moves the cursor to the start of the text below. You can also rename from the navigation panel (see [2.4](#24-organising-the-book-from-the-navigation-panel)).

### 2.2 Writing in the page

- **One continuous page.** Arrow keys carry on from one scene into the next; the cursor does not stop at titles.
- **Bold and italic**: Ctrl+B and Ctrl+I, or the buttons of the **Formatting** tab. **Superscript** ("1<sup>er</sup>", "XIV<sup>e</sup>", "M<sup>me</sup>"): the **x²** button of the same tab, or **Ctrl+Shift+=**; it combines with bold and italic.
- **The voice of a line of dialogue** (two buttons of the **Formatting** tab, which show the meaning and not the effect): **Scream** (megaphone, **Ctrl+Shift+A**) is for someone who shouts: the words stay as you write them and are shown **in capitals**; click again to take it off, or switch it on and type. **Lower the voice** (low speaker, **Ctrl+Shift+B**) is for someone whose voice goes down: each click makes the selection **one step smaller** (85 %, 72 %, 61 % of the size), and the **fourth click** brings the normal size back; **Shift+click** goes back up one step. Select the whole sentence and click once, then the end of the sentence and click again, and so on, to lower the voice word after word. They combine with bold, italic and superscript. A **line break** inside a paragraph is Shift+Enter.
- **Special characters, without a numeric pad.** Capitals with accents, ligatures, dashes and guillemets are written by typing the character and then `*` (the star does not stay in the text), or with the **Special characters** palette of the **Formatting** tab (one click writes the character at the cursor, in the text or in a title):
  - a lowercase accented letter and `*` give its **capital**: `é*` gives É (also à â ä è ê ë î ï ô ö ù û ü ÿ ç);
  - `oe*` and `ae*` give **œ** and **æ**; with a capital first letter (`Oe*`, `OE*`, `Ae*`) they give **Œ** and **Æ**;
  - `-*` gives an **en dash** (–) and `--*` an **em dash** (—); at the **start of a paragraph** (a line of dialogue) the em dash is followed by a **no-break space** (the **—** button does the same);
  - `"*` gives an **opening guillemet** « followed by a no-break space, and `*"` a **closing guillemet** » preceded by a no-break space (a space typed before the star is the one used: `fin *"`). After an accented letter, type the space first (`café *"`), otherwise `é*` is read first and gives É. The space that you type by habit right after « or after the dash of a line of dialogue is not written (it would be a second one).
  - **three dots** typed give the **ellipsis** character (…) at the third dot; Ctrl+Z gives the three dots back. Four dots (`....`) are left as typed. The palette has a **…** button too. A Word document that you import gets its three dots written as … in the text, the titles and the footnotes, and its spaces after «, before » and after the dash that opens a paragraph written as no-break spaces.
  - **Ctrl+Z** undoes the rule and gives back what was there. A star after any other character is just a star.
  - These rules work in the **titles**, in the **footnotes** and in the boxes of the **comments** (a new comment, a reply, a comment being edited), not only in the text.
  - **The ligature œ is written for you** in a short list of words (cœur, sœur, œil, œuf, œuvre, manœuvre, bœuf, nœud, vœu, chœur, mœurs, œsophage, œdème…): when the word is finished (space, punctuation or Enter), "coeur " becomes "cœur ". A word that is not in the list (coefficient, coexister, moelle…) is left alone; for one that is missing, type `oe*`. Ctrl+Z gives the two letters back.
- **Typographic apostrophes.** The apostrophe of the keyboard (`'`) becomes the typographic one (`’`) as you type it **after a letter or a digit** (`l'arbre` gives `l’arbre`), in the text, the footnotes, the titles and the boxes of the comments; **Ctrl+Z** gives back the one you typed. After a space or at the start of a line it is left as typed (it may open a quotation). The **’** button of the **Special characters** palette writes one at the cursor. In the **Formatting** tab, **Apostrophes**, **Fix the selection or the scene** rewrites the apostrophes of the keyboard (one step that Ctrl+Z undoes) and **Fix the whole novel…** does it everywhere after a question (it can be undone from the Search tab): ’ after a letter, a digit or a closing sign, and ‘ ’ around a word between single quotes. This rule does not depend on the language of the text.
- **French typography: the no-break spaces.** French wants a **thin no-break space** before `;` `!` `?` and a **no-break space** before `:`, inside the guillemets and after a dash of dialogue, so that a sign is never left alone at the start of a line. PersonalVision puts them for you, and has a tool to put them in a text that is already written:
  - **As you type**: `;` `!` `?` get a thin no-break space before them, whether or not you typed a space (a space you typed is replaced); a colon takes a no-break space **in place of the space you typed** before it (with none, nothing is added, so `12:30` and `http://` are left alone). Nothing is done after an address, after another sign (`?!`), or where a no-break space is already there. Ctrl+Z gives back what you typed. It works in the text, the footnotes and the boxes of the comments, only when the **text language** of the project is French, and it can be turned off with **French typography as you type** in the Project tab ([9.2](#92-project-options-the-project-tab)).
  - **Seeing them**: in the **Formatting** tab, **Non-breaking spaces**, the switch **Show them in the text** marks each one with a small blue dot: **filled** for the thin one, a **ring** for the ordinary one. It is a choice of the computer (off by default), and changes nothing in the text.
  - **The two buttons** of that section write a **thin** or an **ordinary** no-break space at the cursor (in the text, a note or a title), and so do **Ctrl+Shift+Space** (ordinary, as in Word) and **Ctrl+Alt+Shift+Space** (thin).
  - **The tool**: **Fix the selection or the scene** works on the selection or, with none, on the whole scene (or the note) where the cursor is, in one step that **Ctrl+Z** undoes. **Fix the whole novel…** works on every loaded chapter, says first how many spaces it will fix and where, and asks for confirmation; the last one can be undone from the Search tab (like **Replace all**). The rules: thin before `;` `!` `?` and `%`, ordinary before `:`, `€` `$` `£`, inside « » (also when the space is missing), after the dash that starts a line of dialogue, before an ellipsis that follows a space, thin between the groups of digits of a number (1 000 000), and ordinary after M. Mme Mlle Dr Pr St Mgr and after p. pp. n° art. chap. vol. fig. when a number follows. The tool is strict: it also changes a no-break space that you had put yourself (a thin one before `:` becomes ordinary, an ordinary one before `?` becomes thin). Titles are not touched.
  - Text that comes from outside (a Claude proposal that you accept, a Word import, something pasted) is **left as it is**: use the tool when you want.
- **Paste is always plain text.** Whatever you paste from Word or a web page loses its formatting (bold and italic included) so that your text stays clean; several lines become several paragraphs.
- **Undo (Ctrl+Z / Ctrl+Y) works scene by scene**: it undoes the typing of the scene where your cursor is, and only that. Structural operations (moving, deleting scenes and chapters…) cannot be undone with Ctrl+Z (see [2.4](#24-organising-the-book-from-the-navigation-panel) for how deleted text is kept).
- **A selection stays inside one scene.** Ctrl+A selects the current scene only.
- **Spell checking** uses the checker of Windows and its installed languages, underlining misspelled words in red. It can be turned off in the Project tab ([9.2](#92-project-options-the-project-tab)).
- **Right-clicking a blank part of the window** (a title bar, the status bar, the blank of a tab…) does nothing; in a field of text (the search, the settings…) the usual Cut, Copy and Paste menu appears. F5 and Ctrl+R do not reload the window (in the program, not in development).
- **The right-click menu** in the text offers Cut, Copy, Paste, Comment (Ctrl+Alt+M), Open the comment (on a commented passage), **Look up in the dictionary** ([8.4](#84-the-french-dictionary)), **Delete the note N** (when you right-click the number of a footnote, or when it is selected or right next to the cursor: the call and the note go, after a confirmation if the note has some text) and Find.
- **An empty paragraph** is allowed, as a way to mark a short ellipsis between two paragraphs. Only one empty paragraph at a time is kept (several in a row become one), and an empty paragraph at the very start or end of a scene is removed. It counts for no characters and is exported to Word as a real empty paragraph.
- **PersonalVision changes your typography only by the rules above.** Dashes, quotation marks and non-breaking spaces are what you type or paste, apart from the typing rules (`*`, the words that take œ, and the no-break spaces before `; ! ? :` of a text in French) and the tool of the Formatting tab, which you start yourself.

### 2.3 Asterisms, raw texts, footnotes and lists

All of these live in the **Structure** section of the **Formatting** tab. They act on the text where your cursor is. What they make is shown at once: the page scrolls to it and the cursor is at the start of its text (for a new chapter, the page shows its title).

**Asterism — the scene break "\*"** (button **\***). An asterism marks a pause or an ellipsis between two scenes without a title. It is not a scene itself: it has no number, no text. 

- In the middle of a scene's text, the button **splits the scene in two**: the first part keeps its title, the asterism goes between, and the rest becomes a new scene titled "…".
- At the end of a scene that has another scene after it, it is simply added between the two. 
- To remove one, hover it in the page and click the small bin to its right; no confirmation is asked since nothing is lost. 
- It can be cut, copied, pasted and dragged in the navigation panel like a scene. Two asterisms cannot sit side by side.
- In Word, it is written as a lone "\*" on its own line, centred. (Importing a Word document, a paragraph made only of asterisks — `*`, `* * *`, `***` — is read as an asterism.)

**Footnotes** (button **¹**, or the **Footnotes** tab). The call is a small purple number in the text; the number is automatic, continuous across the whole novel, and renumbered whenever notes are added, removed or moved. 

- **Rest the pointer** on the number: a round highlight appears and a small bubble shows the text of the note, with "Click to edit" underneath.

![Preview of a footnote when the pointer rests on its number](images/footnote-preview.png)

*Figure 10 — The preview of a note.*

- **The keyboard never deletes a note.** The call counts as one character, but **Backspace** or **Delete** next to it only takes the cursor across it (so that you can write a comma between a word and its call), and a letter typed on a selected call goes before it. The **arrow keys** go across the call in one press. A note is deleted on purpose: right-click its number (**Delete the note**), or from the Footnotes tab. Selecting a whole passage that contains calls and deleting it removes them with the rest: **the notes go with their calls**, even when they hold text, and **Ctrl+Z** brings the call and its note back (the text of a note that went is kept in memory for the session only).
- **Click** the number to open the note in the **Footnotes** tab (Ctrl+Alt+N does it from the keyboard; Esc brings the cursor back to the text).
- In the **Footnotes** tab you see **one note at a time**: **New** (puts the call of a new note at the cursor), a counter ("3 of 90 notes"), previous/next arrows, a target button that takes the page back to the note's call, a link telling where the note is, the **note text** (editable; bold and italic; several paragraphs), and a bin.

![The Footnotes tab](images/tab-notes.png)

*Figure 11 — The Footnotes tab.*

- A new note is "in progress": use **Save** or **Cancel** (Cancel removes the call and the note without asking). The bin appears once the note is saved, and asks for confirmation if the note has text.
- Deleting the call deletes the note, and vice versa (Backspace or Delete next to the call).
- Notes are searched, counted in the character totals, and exported to Word as **real footnotes** (at the bottom of the page).

**Bulleted lists** (button **Bulleted list**). One level, bullets only. The button turns the paragraph at the cursor (or the selected paragraphs) into a list; a second click turns them back. Enter creates a new bullet; Enter on an empty bullet ends the list. Typing "-" does *not* start a list automatically (dialogue often starts with a dash). They are exported to Word as real bullet lists.

**Raw text** (button **Add a raw text**, dotted square). A raw text is text that is **not yet in any chapter or scene**: no title, no number, shown in a frame of short dashes with square corners. Use it for notes to yourself, for material you will place later, or for what an import could not classify. You can move it, delete it, or turn it into a scene or a chapter. At the cursor inside a raw text, **Sc** ("start a scene here") and **Ch** ("start a chapter here") split the text: what comes before stays raw text, what comes after becomes the scene or chapter. A raw text counts in the character totals and is searched; it is exported to Word without a title.

**Epigraph** (button **Epigraph**, quotation marks). An epigraph is a short quotation at the head of a chapter or of the book, for example the extract of an imaginary book with its fictitious reference. It is an element of its own, like a raw text: **no title, no number**, so the numbers of the scenes do not change.

![An epigraph at the head of a chapter](images/epigraph.png)

*Figure 12 — An epigraph at the head of a chapter: a block of half the width of the text, at the right, with a faint quotation mark beside it. The second paragraph (the reference) was put in italics by hand.*

- **The button** puts an empty epigraph at the **head of the chapter where the cursor is**, before its first scene, and the cursor goes into it. When the chapter has one already, the cursor goes to it. There is no automatic style: italics, bold and the line of the reference are yours, as in any paragraph (a new paragraph with Enter; a line break with Shift+Enter).
- **The head of the book**: right-click the first chapter in the navigation panel and choose **Insert an epigraph before**; it is then a file of its own, before the first chapter. The same menu has **Add an epigraph** (at the head of this chapter).
- **On the page**, the block has half the width of the text and sits at the right, the text aligned on its left edge, with no indent of the first line. The faint quotation mark in the margin only tells you it is an epigraph (it has no tooltip and does nothing when clicked, it is not written in Word).
- **In the navigation panel** it is a line with quotation marks and its first words in grey italics. You can drag it, cut, copy, paste, delete it (its text is then kept in `resources/little-darlings/`) and comment it like a scene, but not rename it (no title) or put an asterism in it.
- **It counts** in the totals of characters and words, and is searched. In Word it is written in a paragraph style **Epigraph** (see [6.1](#61-exporting-to-word) and [6.3](#63-importing-a-word-document)).

### 2.4 Organising the book from the navigation panel

**The navigation panel is where the structure is managed.** There is no way to turn a line of text into a title: you create chapters and scenes with the menu, and write inside them.

Right-click a **chapter** for: **Insert a chapter before / after**, **Add a scene**, **Insert a part before / after**, **Insert an unnumbered chapter before / after**, **Insert a text without scenes before / after**, **Turn into an unnumbered chapter** (or, on one that already is, **Turn into a chapter**), **Insert an asterism / a raw text**, **Add an epigraph** (at the head of the chapter), **Insert an epigraph before** (the epigraph of the book, when it is the first chapter), **Cut**, **Copy**, **Paste**, **Rename**, **Delete**. Right-click a **scene** for the same operations at scene level (**Insert a scene before / after**…). A raw text offers **Turn into a scene** and **Turn into a chapter**. Right-clicking the blank part of the panel opens a menu to add a chapter, a part, an unnumbered chapter, a text without scenes or a scene.

**Unnumbered chapters.** In the navigation panel an unnumbered chapter is a bold line with its title alone ("Prologue", "Interlude"), with no "Chapter n –". To make one: **Insert an unnumbered chapter before / after** in the menu of a chapter, **Unnumbered chapter** in the menu of the blank part of the panel, or the button **Ch** (no number) of **Formatting › Structure**, which puts a new one **after the chapter at the cursor** (for a prologue before the first chapter, use **Insert an unnumbered chapter before** on Chapter 1). A new one has the title "…", that you write over like the title of a chapter, and one scene. **Turn into an unnumbered chapter** and **Turn into a chapter** convert a chapter that already exists, without touching its text; the chapters after it are renumbered. In the file, the title is written as it is, followed by a line `<!-- unnumbered -->`. Prefaces and forewords, which have no scenes, are texts without scenes (below).

**Parts.** A part divides the novel: "Partie 1", "Partie 2"… (the word follows the language of the text, "Part" in English, and is not set by you). It is a **separator**: a number, a **title that is optional**, and **no text**. The chapters that follow it, up to the next part, are in it. The parts have their own numbers: the numbers of the chapters and of the scenes go on from one part to the next, and are not changed by a part. To make one: the button **Pt** of **Formatting › Structure**, which puts a new part **before the chapter at the cursor** (a part precedes the chapters it groups) and takes the cursor to its title; **Insert a part before / after** in the menu of a chapter; or **Part** in the menu of the blank part of the panel. In the navigation panel a part is a bold line "Partie 1 – Title" (just "Partie 1" without a title), at the level of the chapters. **Dragging a part moves only that line**, which changes the chapters it groups, and **deleting it removes only that line**: the chapters stay, and the parts after it are renumbered. On the page the title is centred, larger than a chapter's, with a rule under it. Like the title of a chapter, an empty title shows "…" (the default); here it stays empty in the file, as the title is optional. A part cannot hold text, a scene, an epigraph or a raw text. In the file: `# Partie 1 – Title` then a line `<!-- part -->`. The Project tab has two settings: **Part title** (on: "Partie 1 – Title"; off: "Partie 1" only, the titles stay in the files) and **Count per part** ([8.1](#81-character-counts)).

**Texts without scenes.** A foreword, a preface, acknowledgements or an afterword has a title and **no scenes**: its text is written directly under its title. It is an unnumbered chapter (no number; the chapters around it keep theirs) that holds **one block of text and nothing else**. To make one: the button **Tx** of **Formatting › Structure**, which puts a new one **after the chapter at the cursor**; **Insert a text without scenes before / after** in the menu of a chapter (for a foreword before the first chapter: **before** on Chapter 1); or **Text without scenes** in the menu of the blank part of the panel. A new one has the title "…", that you write over like the title of a chapter, and an empty text. In the navigation panel it is one bold line with its title, with no lines under it (it has no scenes); the badges of notes, comments, search results, changes and the marker "where I am" are on that line. On the page there is no scene title and no scene number: the text follows the title. It has footnotes, comments, search and the marker like a scene, and counts in the totals. **What it cannot hold**: a scene, an asterism, a raw text, an epigraph (these are refused). **No conversion**: a chapter is not turned into a text without scenes, nor the other way round (make a new one, and move the text into it). In the file, the title is followed by a line `<!-- sceneless -->`, then the text.

- **Insert**: a new chapter arrives with a scene "…" and your cursor in it; a new scene is titled "…".
- **Rename**: the line becomes an input field right there; Enter validates, Esc cancels, an empty title becomes "…". The file name of a chapter does not change when you rename its title (only its numeric prefix follows its position).
- **Move by drag-and-drop**: drag a **scene** between other scenes, or onto a chapter title (it goes to the end of that chapter); drag a whole **chapter** before or after another. A straight terracotta line shows where it will land. Numbering is updated at once.
- **Cut, Copy, Paste** work only from the right-click menu in the navigation panel (Ctrl+C/X/V keep acting on the text). **Cut then Paste is a move; Copy then Paste is a duplicate** (the copy's title gets "(copy)"). The pasted item goes *after* the line you right-clicked; a scene pasted on a chapter goes to the end of that chapter. A cut item stays visible, greyed, until you paste it.
- **Delete** asks for confirmation. **Nothing is ever lost**: a deleted scene or chapter that contains text is saved into `resources/little-darlings/` inside the project (a nod to "kill your darlings"), as an ordinary file you can open or move back by hand. There is no Restore button yet. A deleted empty scene or chapter leaves nothing.
- **Chapters "online only"** (OneDrive) are greyed and cannot be moved, copied, cut or renumbered; see [section 7](#7-details-saving-onedrive-and-several-computers).

Each operation is applied as a whole: if something goes wrong while writing to the disk, the project stays exactly as it was.

---

## 3. Main feature: searching and replacing

Open the **Find/replace** tab (magnifier), or press **Ctrl+F**. If text is selected, it becomes the search text.

![The Find/replace tab, searching for "mule"](images/tab-search.png)

*Figure 13 — The Find/replace tab. Search settings above, results below.*

**Search settings**

- **Find** and **Replace with** fields.
- **Aa** — match case. **ab** — whole word. **é** — ignore accents (on by default).
- **Clear** empties both fields and puts the cursor back in "Find".
- There are **no regular expressions**: whatever you type is searched literally.
- **Ligatures**: "coeur" finds "cœur" and "cœur" finds "coeur" (same for æ and ae), whatever the switches. A keyboard apostrophe (') finds a typographic one (’) and vice versa. A normal space finds non-breaking spaces (like the one before "?" or ":") and vice versa. In replacements, what you type is written exactly as typed.

**Results**

- The search runs **across the whole book**, in every chapter (even those not on screen), including footnotes and unsaved typing. It does not search chapter and scene *titles*.
- Every match is **highlighted in yellow** in the page; the current one is stronger. Scenes with matches show a yellow pill with their count in the navigation panel.
- The counter reads "2 of 12 matches · 4 chapters". Use the **arrows**, or press **Enter** (next) and **Shift+Enter** (previous) in the Find field. The page scrolls to the match; your cursor stays in the field. The search wraps around after the last match.

**Replacing**

- **Accept** (✓) replaces the current match and moves to the next; **Refuse** (✗) moves to the next without changing anything.
- **Replace all** reports first how many replacements will be made and in how many chapters, and asks you to confirm. Afterwards, an **Undo the last global replacement** button appears under it, which restores the scenes that were changed (a scene you modified since is left as it is, and you are told). It only covers the last global replacement, until you close the project. Ctrl+Z does not undo replacements.
- The replacement keeps the bold and italic of the text it replaces.
- The replace buttons stay greyed until "Replace with" has something in it (so you cannot delete a word by accident), and until there is something to replace. With a single match only ✓ is active.
- If the **Propose changes** mode is on ([5.4](#54-propose-changes-revising-your-own-text)), replacements become *proposals* instead of being written directly: accept or refuse them in the **Changes** tab.

---

## 4. Main feature: comments

Comments work like those of Word: they are attached to words, can be answered, and can be closed when dealt with. They are meant for you, a co-author, an editor — and for Claude, which reads them and can add its own to point something out (see [Claude's comments](#claudes-comments)), but never answers, changes or closes any.

![The Comments tab showing one comment and its reply](images/tab-comments.png)

*Figure 14 — The Comments tab shows one comment at a time, with its reply and a box to answer.*

**Write a comment.** Select some words (or just put the cursor in a word) and do one of:

- the **New** button at the top of the Comments tab;
- **Comment** in the right-click menu of the text;
- **Ctrl+Alt+M**.

A box opens in the tab with the quoted passage: write, then **Save** (or Ctrl+Enter); Esc or **Cancel** abandons. The box has a **Your name** field, filled in with the name of the Settings (**User**); change it to sign this one comment otherwise. If it is not the name of the Settings, a box **Keep this name in the Settings** appears (ticked when the Settings have no name yet): tick it to make it your name from now on. A comment must be signed, so a name is always asked. A comment is always attached to words, in one scene, in one footnote, or in a title (scene, chapter, book): **over one paragraph or several**, from the first selected word to the last. A selection that only touches a paragraph (dragged one step too far, so that it reaches its start without a word of it) does not count it. With no selection, it takes the word at the cursor.

**Read and answer.** The tab shows **one comment at a time**: the passage in italics, the author and date, the text, and its replies (a single level, like in Word). Under it, a box to answer and the **Reply** button. At the top: a counter ("1 of 2 comments") with previous/next arrows and a **target button** that takes the page back to the passage.

- Hover a message to see its **pencil** (edit) and, on a reply, a **bin**. An edited message is marked "edited".
- The round **tick** closes the thread; the **bin** deletes the whole thread (with confirmation). After either, **the page does not move**: your text cursor goes to the start of the passage that had the comment, and the tab shows the next comment (use its arrows or its target button to go there). For a comment on a title or in a note, the cursor stays where it was.
- **Closed** threads are hidden — in the tab and in the text — unless you turn on **Show the closed comments**. A closed thread can be read but not answered, until you **Open it again**.
- Clicking a commented passage in the page (dotted underline, or its small bubble) shows the comment in the tab. In the navigation panel, an amber bubble with a number counts the open comments of each scene.

**They follow your text.** The passage is tracked as you type: if you edit around it, the comment stays on its words; if you erase all the words, the comment is deleted (Ctrl+Z brings it back). Moving text with a proposal, or deleting the scene, behaves sensibly. If the text a comment was about changed *outside* the editor (another program, a synchronisation), the comment cannot find its place any more: it is kept in a **To be attached** section at the bottom of the tab, with its original passage, until you delete it.

**With Word.**

- On **export**, tick **Include the comments**: each one becomes a real Word margin comment on its words, with its replies; closed threads are marked as resolved. Comments written in PersonalVision are signed "*Name* (PersonalVision)".
- On **import**, a Word document's comments come in with their replies and resolved threads, placed on their words. Those from Word show "*Name* (Word)". Importing the same file again adds only new replies; nothing is duplicated.
- See [section 6](#6-main-feature-word-import-and-export).

Comments are stored in `resources/comments.yaml` in the project, *not* in the chapter files, which stay clean.

### Claude's comments

When Claude proofreads or corrects your text, it also adds comments **signed Claude** for what is worth your attention but is not a correction. They arrive with a message ("3 comments of Claude are added"), in the Comments tab and on their words; if Claude proposed no change, that tab opens. They concern **three things only**:

| Claude comments on…       | For example                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- |
| **Inconsistencies**       | An age, a fact, the chronology, a place or an object that contradicts another passage (Claude says where it is), a name spelled two ways. |
| **Doubts about the language** | A rare word or an unusual construction that may be on purpose. When Claude is sure there is a mistake, it proposes a correction instead. |
| **Repetitions**           | The same word, or a close relative (*lumière, lumineux*), within about five lines. One comment for a group, with one or two other words when useful. Grammatical words, *être*, *avoir*, *dire* in dialogue, names, and repetitions made on purpose are left out. |

It does not comment on style, clarity or plausibility. You can ask for **"no comments"**, or for the comments **alone** ("point out the repetitions in chapter 2"). Repetitions are not turned into proposals unless you ask Claude to remove them.

They are comments like the others: answer them (for yourself or a co-author: Claude does not answer in a thread, ask it in Claude Desktop), close them, delete them, export them to Word. Claude reads the existing comments before adding any, **closed ones included**, and does not raise a point twice. **So close a doubt you do not want to see again**: if you delete it, Claude cannot know it ever existed and may point it out again at the next proofreading.

---

## 5. Main feature: revising — Claude, Word reviewers and yourself

PersonalVision has one idea for revision, borrowed from "Track Changes": **nothing changes your text until you say so.** A change *proposed* by someone — Claude, a Word reviewer, or yourself — waits in the **Changes** tab. You **accept** it (the text changes) or **refuse** it (the text stays). One by one, or all at once.

### 5.1 The Changes tab

![The Changes tab showing a proposal from Claude](images/tab-changes.png)

*Figure 15 — The Changes tab. A proposal shows the text **Before** (struck, red) and **After** (green), the reason given, and the Accept/Refuse buttons.*

- The switch at the top, **Propose changes**, is explained in [5.4](#54-propose-changes-revising-your-own-text).
- Below, **Proposed changes**: who proposed (e.g. "By Claude (PersonalVision skill)", "By Alex Morgan (PersonalVision)", "By Marie (Word)"), how long ago, and the counter "1 of 3 changes" with previous/next arrows. Moving through them takes the page to each one; with a single change left, an arrow takes the page back to it.
- For the selected proposal: its place ("Chapter 1 · scene 1 'Before dawn'"), **Before** and **After**, and the author's **Reason** when there is one.
- **✓ (Accept)** applies the change. **✗ (Refuse)** keeps the text as it was. **Accept all** and **Refuse all** do all of them after asking you to confirm.
- **No longer apply**: proposals whose passage has changed since they were made (you edited the text meanwhile) are never applied; they are listed here with the reason, and **Ignore them** clears the list. **Refused batches** lists the groups of proposals you refused.

**In the page**, a proposed change is drawn like in a word processor, but without highlighting: text proposed for removal stays, **struck through in red**; text proposed for addition is in **green**; a whole paragraph proposed for removal stays struck through, and a proposed new paragraph appears in green between the others. A blue bar in the left margin marks each one. **Click on a change** in the text and it is shown in this tab, which comes to the front (the panel opens if it was closed); the tab keeps it when the pointer goes away, and the arrows go on from there. When the pointer rests on a change, a thin frame appears with two small round buttons, **✓** and **✗**, right above it:

![A proposed change in the text with its Accept and Refuse buttons](images/changes-in-text.png)

*Figure 16 — Hovering a proposed change in the page.*

**Correcting the green text.** The proposed text is not always quite right: **click on it** (in the page) and it becomes a small editor, with the cursor where you clicked. Type your correction; the typing rules (`à*`, `oe*`…) and the **Formatting** tab (bold, italic, superscript…) work there. It works for a word or a passage, for whole proposed paragraphs (**Enter** starts a new paragraph) and for a proposed title (**Enter** or **Esc** ends the correction). Nothing to confirm: **Accept** writes **your** text into the book. The Changes tab then says "Text corrected by you." and offers **Restore the proposed text**. Your correction is kept with your decisions (in `resources/revisions/decisions.yaml`), so it survives closing the project; the file of Claude is never touched. If you erase the whole green text, accepting the proposal simply removes the passage. For a footnote call added by a proposal, the text of the note cannot be corrected in the page: accept it, then correct the note.

In the navigation panel, a **blue pill** counts the pending changes of each scene (turn it on in the Counters menu).

The proposals can touch the text of scenes, the text of footnotes, scene/chapter/book titles, and the calls of footnotes (a footnote added or removed).

### 5.2 Three sources of proposals

All three produce the same kind of proposal and are handled in the same tab:

| Source                               | How it arrives                                                                                                                                                    |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Claude**                           | You ask Claude (in Claude Desktop) to read or improve a chapter; it deposits proposals in the project folder. See [5.3](#53-working-with-claude).                 |
| **A Word reviewer**                  | You import a Word document whose reviewer used Track Changes; each insertion, deletion or modification becomes a proposal ([5.5](#55-tracked-changes-from-word)). |
| **You**, with **Propose changes** on | What you type while the mode is on becomes proposals ([5.4](#54-propose-changes-revising-your-own-text)).                                                         |

### 5.3 Working with Claude

Claude is the AI assistant from Anthropic. PersonalVision does not contain it, has no key or account, and never connects to the internet: **you use Claude Desktop** (with your own Claude subscription) on your computer, and give it a small add-on, the **PersonalVision skill**, that teaches it how to work on a PersonalVision project.

**The golden rule: Claude never writes in your chapters.** It reads the project and *proposes*; only PersonalVision changes your text, when you accept. Even a mistake in the skill cannot damage your manuscript.

**One-time setup** (the **Claude** tab shows these steps; if the tab is not in the column, **Menu › Tabs › Claude** shows it):

![The Claude tab](images/tab-claude.png)

*Figure 17 — The Claude tab: state, project folder, and the skill to import into Claude Desktop.*

1. In the **Claude** tab, click **Save the skill for Claude Desktop…** and save the file `personalvision-skill.zip`.
2. In Claude Desktop, go to **Customize › Skills**, click **+ › Create skill › Upload a skill** and choose that file. Code execution must be on (**Settings › Capabilities**, "Create and edit files"). These are the names given by Anthropic's help pages when this guide was written; they may change.
3. Open your project in PersonalVision, and ask Claude what you like in Claude Desktop.

**Re-import the skill after an update of PersonalVision that changes it** (the release notes say so; the tab reminds you). PersonalVision cannot tell whether the skill is already installed. If replacing the old one fails in Claude Desktop, delete it first (click the skill, turn it off, then **… › Delete**) and upload the new file; keep only one PersonalVision skill.

**Telling Claude which project.** PersonalVision does not tell Claude which project is open. Click **Copy the folder** in the Claude tab and paste the folder path in your request: for example *"Project folder: C:\Novels\the-salt-road — read chapter 2 again and lighten the style."* The skill works in your language: Claude answers in the language you write to it and respects the language and typography of your manuscript.

**While Claude works, your text is read-only.** A blue banner appears over the page — "Claude is working on your text — *task*" — with a **Take back control** button. The title bar says "Read-only", and the Claude tab (if you have shown it) shows what Claude is doing, since when, and when the lock would expire (30 minutes after it was last set or extended; Claude extends it as it goes on). You can still read, scroll, navigate, search and zoom; you cannot type, restructure, format, replace or accept proposals. The chapter files themselves are set to read-only by Windows during that time, as a safety net. If you click **Take back control** (after a confirmation), Claude is told and stops; what it has already proposed is kept. If you close the window or open another project while Claude works, you are warned.

**The lock lasts as long as the work.** Claude keeps it until it has finished everything you asked for on this project, including the steps of **another skill of yours** used along with PersonalVision's (a proofreading skill, for instance): every pass and every chapter. It may leave several groups of proposals on the way. If its lock has run out or has been lifted, PersonalVision's command refuses its proposals: it must set the lock again and read your text again first. The program cannot force Claude to keep the lock; if the banner disappears while you can see that Claude is still working on the project, wait for it to finish before changing the text.

![The page while Claude works: banner, Read-only in the title bar, and the Claude tab](images/claude-working.png)

*Figure 18 — While Claude works: the blue banner with "Take back control", "Read-only" in the title bar, and the Claude tab showing the task and the time elapsed.*

**When Claude has finished**, the lock lifts, the **Changes** tab opens by itself with a message ("Claude has finished: 12 changes to review"), and the page goes to the first proposal. Review them as in [5.1](#51-the-changes-tab).

**What Claude reads:** your chapters, notes, and your **comments** (it treats them as opinions, not orders; it never answers, changes or closes them; if you want it to act on a comment, you say so, and it makes a proposal that quotes the comment). Spelling and grammar are not built into PersonalVision: you ask Claude for them and get proposals to accept, with its own **comments** for its doubts and the repetitions ([Claude's comments](#claudes-comments)).

**Titles.** Claude can also propose to change the **title of a scene, of a chapter or of the novel** ("propose better titles for chapter 2"): the proposal is shown on the title, in the Changes tab, and you accept or refuse it like the others. During a general proofreading (spelling, grammar, conjugation, typography) it also corrects a fault in a title, but it does not rewrite titles for style unless you ask. It does not touch a title that is empty ("…") nor, for now, the title of a part. After this change, save the skill again from the Claude tab and import it again in Claude Desktop.

**If something unexpected writes into a chapter while Claude works** (for example another program), PersonalVision notices and shows a warning banner with **Restore the previous text** and **Keep the changes**.

### 5.4 Propose changes: revising your own text

Turn on the **Propose changes** switch at the top of the **Changes** tab to revise your own text the way a reviewer would in Word, without touching the files until you decide.

![The Changes tab with Propose changes on: the icon of the tab carries a dot](images/revise-mode.png)

*Figure 19 — With the mode on, the tab icon carries a small blue dot. This proposal is a sentence typed while the mode was on.*

- **Off by default.** The state of the switch is remembered **for each project, on this computer**. It is greyed while Claude is working.
- **On:** what you type does **not** change the chapter files. The editor shows your typing, and the files keep the original text; the *difference*, word by word, becomes proposals ("By *your name* (PersonalVision)"), shown in green (added) and red-struck (removed) in the page. A paragraph you add is green; a paragraph you remove stays, struck through. Ctrl+Z undoes your typing and updates the proposal.
- **Off again:** the proposals remain (to accept or refuse), and what you type changes the text directly, as usual.
- **Claude's proposals never go through this mode**: they always wait for your decision.
- **What is tracked:** the text of scenes; changes inside the paragraphs of footnotes; the titles of scenes, chapters and the book (the file title stays until you accept); and **Replace all** from the search tab.
- **What is written directly, even with the mode on:** bold or italic applied alone (formatting is not tracked; text typed in bold keeps its bold in the proposal); typing in a scene that has no text yet; adding or removing the *call* of a footnote, and adding or removing paragraphs inside a footnote; and all **structure** operations (cut, move, delete, asterisms…).
- Two small cautions: erasing a commented passage does not delete its comment while the proposal is waiting, and you cannot comment text that is itself only a proposal (accept or refuse it first).
- On **export**, your proposals can be written to Word as tracked changes ([6.1](#61-exporting-to-word)).

### 5.5 Tracked changes from Word

If a reviewer (an editor, a co-author) works on a Word export of your book using Track Changes, bring their revisions back **as proposals** rather than as accepted text:

1. Menu › **Import (.docx)**, choose the document and an *empty* folder for the new project ([6.3](#63-importing-a-word-document)).
2. The project text is then the text *before* the changes (the import always works this way); each insertion, deletion, modification, added or removed paragraph, title change and footnote change becomes a proposal "By *Reviewer* (Word)", with the date, in the Changes tab. **Accept all** gives back the final text of the document.
3. Importing the same file again does not duplicate proposals you already have, and those you accepted or refused do not come back.

---

## 6. Main feature: Word import and export

### 6.1 Exporting to Word

**Menu › Export (.docx)** writes your whole book to a Word file. The export window opens when your project has comments or waiting proposals; otherwise you go straight to the **Save as** box.

![The export window](images/export-dialog.png)

*Figure 20 — The export window.*

- **Include the comments** — each comment becomes a Word margin comment ([section 4](#4-main-feature-comments)).
- **Include the waiting proposals as tracked changes** — each proposal becomes a real tracked change (insertion, deletion), signed with its author and date; reasons can be put in comments (**Put the reasons in comments**). One box per source lets you choose which to include: Claude's, a Word reviewer's, or your own. *Your text itself is not changed by this.*

What the exported document looks like (default settings):

- **A4 pages, 2.5 cm margins**, Word's classic styles — **Title**, **Heading 1** for chapters, **Heading 2** for scenes, **Normal** for the text — with the automatic numbers already written in the headings ("Chapter 3 – The Harbour", "-12- Arrival").
- **No page break**: the title of the book (when it has one) comes first, the first chapter follows it, and every chapter follows the previous one on the same page. The **page number is centred** in the footer (a Word field that Word keeps up to date). A style of your own template may still ask for a page break before the chapters: that is then done in the template.
- **Bold, italic, superscript, scream and lowered voice** kept (a real superscript in Word; a scream is "All caps", a lowered voice a smaller size for each step); **parts** in a paragraph style **Part** ("Partie 1 – Title", based on Heading 1: same look, no page break), **unnumbered chapters and texts without scenes** (the heading, then the paragraphs of the text) in a paragraph style **Unnumbered chapter** based on Heading 1 (same look, no number); asterisms as a centred "\*"; **epigraphs** in a paragraph style **Epigraph** (a block of half the width of the text, at the right); empty paragraphs kept; bullet lists as real Word lists; **footnotes as real footnotes** at the bottom of the page, numbered by Word.
- Options of the Project tab apply: with **Chapter title** off, the heading carries only "Chapter *n*"; with **No chapters**, no chapter headings.
- The export includes your typing that is **not yet saved**.
- The **Save as** box opens in the **`exports`** folder of the project (made the first time; you can pick another folder), and the suggested name is "*Book title (or folder name)* - *date* *time*.docx" (for example "The Salt Road - 2026-12-25 15h40.docx"), so that two exports of the same day do not meet. When it is done, the message at the bottom of the window has a link that opens the file in Word.

### 6.2 Exporting with your own Word template

If you want the exported book to follow the look of one of your own Word documents:

1. Open the **Project** tab, in the **Word export** section, and click **Choose…** to pick a `.docx` template.
2. A copy is kept inside the project (`resources/export-template.docx`, so it travels with the project through OneDrive), and a file `resources/export-styles.yaml` is written, saying which style of your template is used for each part: the book title, chapters, scenes, text, asterisms, epigraphs, unnumbered chapters, parts, bullets, footnote text and footnote call. You can correct it by hand.
3. The export now uses **the styles** of the template; Word does the numbering through those styles, so the numbers are *not* typed into the text. Styles the template lacks are replaced by the text style and listed in a message at the end of the export. **Replace…** and **Remove** are in the same section.

Only styles (with their numbering and theme) are taken from the template: **page size, margins, headers, footers and title pages of the template are not**.

### 6.3 Importing a Word document

**Menu › Import (.docx)** (or **Import** on the empty window) creates a **new project** from a Word document. It never touches an existing project.

![The import window](images/import-dialog.png)

*Figure 21 — The import window.*

You choose:

- the **Word document**. Once it is chosen, the window reads it and lists **the styles it uses** (see below);
- the **role of each style**, in the list that appears;
- an **empty project folder** (the box lets you create one). The **Import** button stays greyed until the document has been read and the folder is chosen.

If the document has tracked changes, the project text is the text *before* the changes, and each change waits as a proposal in the Changes tab ([5.5](#55-tracked-changes-from-word)).

**The styles of the document.** The list shows, for each paragraph style of the Word document, the number of paragraphs that use it, and a menu to give it a role:

| Role                              | What a paragraph of this style becomes                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Plain text**                    | Ordinary text (the default for body styles).                                                     |
| **Title of the book**             | The title of the novel.                                                                          |
| **Part**                          | A part.                                                                                          |
| **Chapter**                       | A numbered chapter.                                                                              |
| **Chapter title (line of its own)** | The title of the chapter, when it is written on the line after an empty chapter paragraph.     |
| **Unnumbered chapter**            | A chapter without a number (prologue, epilogue, interlude…).                                     |
| **Text without scenes**           | A text with a title and no scenes (preface, foreword, acknowledgements…).                        |
| **Scene**                         | A scene.                                                                                         |
| **Epigraph**                      | An epigraph.                                                                                     |

The roles are **guessed** from the names that Word gives its own styles (Title, Heading 1, Heading 2…) and from common French and English names (Chapitre, Scène, Partie, Prologue, Préface, Épigraphe…). A style whose role could not be guessed, and that is not an ordinary body style, is listed first with a small **to check** mark: choose its role (the mark goes away). If no style is a chapter or a scene, the window warns you that the text will be imported as one raw text. **A paragraph made only of asterisks (`*` or `***`) is an asterism whatever its style**: there is no role for it. The roles you choose are used for this import only; they are not remembered for the next one.

**What is read:**

- With the roles guessed by default, the style **Title** becomes the book title, **Heading 1** the chapters, **Heading 2** the scenes. If the document has only Heading 2 and no Heading 1, the project is created *without chapters* (a short story).
- **Bold, italic and superscript**, **footnotes** (end-notes become footnotes), **capitals and smaller sizes** read as a scream and a lowered voice — **only in a line of dialogue** (a line that starts with a dash): elsewhere they are plain text, and the report says how many passages were left as they are, **bulleted lists**, and the **comments** with their replies.
- A paragraph made only of asterisks is an **asterism**; several empty paragraphs in a row become one.
- A paragraph in a style named **Part** or **Partie** is a **part**: its title is what follows its number in the paragraph ("Partie 2 – Title"; a bare "Partie 2" gives a part with no title). A part has no text: what was under it in Word, before the next title, becomes a raw text after it.
- A paragraph in a style named **Unnumbered chapter**, **Chapitre hors numérotation**, **Chapitre non numéroté**, **Section**, **Section libre**, **Prologue**, **Épilogue** or **Interlude** is an **unnumbered chapter** (it starts one, like a chapter, but is not numbered; any other style can be given this role in the list of styles).
- A paragraph in a style named **Préface**, **Avant-propos**, **Remerciements**, **Postface**, **Avertissement**, **Preface**, **Foreword**, **Acknowledgements**, **Afterword** (or **Texte sans scène**, **Text without scenes**) is a **text without scenes**: it starts one, and what follows it, up to the next title, is its text (if a scene title follows, it is an unnumbered chapter with scenes). Any other style can be given this role in the list of styles.
- A paragraph in a style named **Epigraph** or **Épigraphe** is an **epigraph** (consecutive paragraphs are one epigraph); before the first chapter, it is the epigraph of the book. Any other style can be given this role in the list of styles.
- The numbers written in your Word headings are removed; PersonalVision numbers them itself.
- Everything the import cannot place in a chapter (text before the first chapter, for instance) becomes **raw text**. A Word with no usable headings becomes one big raw text that you can then split with **Sc** and **Ch**.

**What is left out** (and said in the report): pictures, tables, headers and footers, tables of contents, colours, underline, highlighting, alignment, font sizes, and numbered lists (the text is kept, the number is lost).

**The import report**: a window at the end of the import, also saved in the project as `resources/import.md`. It gives the numbers of chapters, scenes, asterisms, raw texts, list items, notes, comments and pending changes created, and everything that was left out, with counts. **Try an import on a copy and read the report.**

---

## 7. Details: saving, OneDrive and several computers

### 7.1 Saving

- **Automatic saving.** Two seconds after you stop typing, PersonalVision saves the scenes you changed (and never waits more than 30 seconds while you keep typing). **Ctrl+S** or **Save** in the menu saves immediately, and so does closing the window or the project.
- **Safe writing.** Each file is written to a temporary file and then renamed over the real one, so a crash — or a synchronisation happening at that moment — cannot leave a half-written chapter. Only the chapters you touched are rewritten.
- **The save dot** in the title bar tells the state ([1.3](#13-the-title-bar-and-the-main-menu)). Failures are visible (red dot, message), never silent.
- **No built-in version history yet.** If you work in a OneDrive folder, OneDrive's own version history of each file is your safety net. A `Delete` of a scene or chapter keeps its text in `resources/little-darlings/`.

### 7.2 Using PersonalVision with OneDrive

PersonalVision is made to live in a folder synchronised by OneDrive (or any similar service), and to be used on **several computers** with the same project. Here is exactly how it behaves.

**What PersonalVision does to be a good citizen**

- A project is plain files. There is **no database and no lock file in the project folder** (a lock file would be synchronised and could wrongly block your other computer).
- Files are saved safely (see above), and **only the files you touched** are rewritten, so OneDrive has little to upload.
- The program itself can live in your OneDrive too (it is a single file), but **settings of a computer stay on that computer** (see [9.1](#91-settings-this-computer)).
- **No internet is needed.** Everything works offline; OneDrive catches up when it can.

**When a file changes under your feet.** PersonalVision watches the files of the project. If one changes on disk — OneDrive has just delivered a newer version from another computer, or another program wrote to it:

- a chapter with **no unsaved typing** from you is **reloaded**, with a discreet message ("'*file*' reloaded: changed outside the application.");
- a chapter where you have **unsaved typing** is never overwritten silently: a window asks you to **Keep my changes** (your next save overwrites the file) or **Reload the file**;
- if a chapter file is **added or removed**, or the styles change, the project is reloaded when nothing is waiting to be saved; otherwise a message asks you to save and reopen (Ctrl+O);
- the project settings are reloaded with a message ("Project settings reloaded: changed outside the application.").

**"Online-only" files.** With OneDrive's "Files On-Demand", a file can exist on your computer without having been downloaded. PersonalVision **never downloads such a chapter behind your back** (reading it would download it). It lists it, **greyed**, in the navigation panel with the label "Online-only file: not loaded"; it cannot be edited, moved, copied, renumbered or searched until it is downloaded. The export window warns you and downloads it only after you confirm. To work on such a chapter, make it available on your computer (in Explorer: right-click › **Always keep on this device**), then reopen the project. Operations that would need to renumber an online-only chapter are refused with a message.

**Practical advice**

- **One computer at a time.** PersonalVision does **not warn you** (yet) that the same project is being edited on another computer. Let OneDrive finish syncing before you open the project elsewhere, and avoid editing the same chapter on two computers at once.
- **Watch for "conflict copies".** If OneDrive creates a copy such as `03-the-pans-LAPTOP.md` in the project folder, PersonalVision will treat it as one more chapter (any `.md` file at the root of the project is a chapter) and the numbering will shift. Move such files out of the project folder.
- **One project, one window.** On one computer, a project can only be open in one PersonalVision window: a second attempt says "This project is already open in another window".
- When **Claude** works, it reads the same files; the chapter files are set read-only for the duration, and the proposals it leaves are small files that OneDrive synchronises like the rest. The "Propose changes" proposals you make are files too: another computer sees them as proposals by you.
- **Settings that are about this computer and not the project** — such as whether the "Propose changes" mode is on — are not synchronised.

---

## 8. Details: character counts, the marker "where I am", and other small things

### 8.1 Character counts and word counts

- **The status bar** shows the total of the book, updated while you type: the number of **characters, spaces included**, the number of **words**, or both ("2,931 characters (incl. spaces) · 512 words"). They are chosen apart, with two switches of the **Counts** section of the Project tab: **Characters (incl. spaces)** (on by default) and **Words** (off by default). With both off, no count is shown.
- What counts: the text of paragraphs and of footnotes. A ligature (œ, Œ, æ, Æ) counts for **one** character, like é. Automatic numbers (of chapters, scenes and notes) and interface marks are not counted, so renumbering never changes the total. An empty paragraph counts for zero; a bullet counts for one; a footnote call counts for the digits of its number.
- **A word** is a piece of text between spaces (non-breaking ones too) that holds at least a letter or a digit: "peut-être" and "l'arbre" are one word each, a lone dash, quotation mark or question mark is none. Words are counted on the same text as the characters; they are counted only while the switch is on.
- **Per chapter:** turn on **Count per chapter** in the Project tab to see a small grey count beside each chapter title in the page. It shows what the two switches above choose: characters, words, or both. (It is off by default.)
- **Per part:** turn on **Count per part** (same section) to see, in small grey under the title of each part, the counts of the part: its title and everything it groups, up to the next part. **The title of a part counts** in the characters and the words of the book while the titles of the parts are shown (**Part title** on); the title of a chapter does not.
- **Per scene:** turn on **Count per scene** (same section of the Project tab) to see the same count in small grey beside each scene title — and, for a **raw text**, at the top right of its dotted frame. It also works with **No chapters**. An **asterism** counts for **one character** (the "*" is on the page), so the totals and the chapter counts include it; it shows no count of its own.

### 8.2 The marker "where I am"

A double-click in the **left margin** of the page, beside a line, drops a small **flag planted in an oval** there ("I stopped here"): your bookmark, to pick the work up where you left it. A double-click in the margin at the height of a **title** (of a scene, of a chapter or of a part) puts it on that title.

![The marker, a flag planted in an oval, in the left margin beside a line](images/marker.png)

*Figure 22 — The marker, in the left margin.*

- **There is one marker at a time**: a new double-click moves it. Double-click the flag, or right-click it and choose **Delete**, to remove it (the same right-click menu is on the flag button of the navigation header and on the flags of its rows). It is dark blue in the text (light blue in the dark theme), and does not change under the pointer.
- **It follows the text** as you write, and disappears if the character it sits on is erased (it comes back with Ctrl+Z). On a title, it follows the title when you rename it, and goes if the title is deleted.
- **It is also shown in the navigation panel**, on the left of the row of the scene (or the raw text) that holds it, where the dot of the scene that has the cursor is: the flag is **brown** while the cursor is in that scene (the dot is then not drawn), strong blue otherwise; click it to go there. While there is a marker, a **flag button** also appears in the header of the panel, right after the word NAVIGATION.
- **Ctrl+Alt+R**, **Menu › Go to the marker** and these two flags take the page to it; the navigation scrolls to its row too (centred, when the row was out of view).
- **The project opens at the marker** the next time you open it, when it has one. Each time the page comes to the marker (a command, or the opening of the project), its flag in the margin **fades out and back once**, quickly, to draw the eye. On a title, the cursor goes to the start of the title.
- It cannot be placed on text that is only a proposal (accept or refuse that first).
- It is stored in `resources/bookmark.yaml` in the project.

### 8.3 Other small things

- **Spell checking** — see [9.2](#92-project-options-the-project-tab).
- **Recent projects** — the five last projects, remembered on this computer. A cross at the right of a project (on the empty window and in the eye menu) removes it from the list; the project itself is not touched.
- **Window and panels** — the window opens maximised; panel widths and zoom are remembered.

### 8.4 The French dictionary

The **Dictionary** tab (the book with an A) is a French dictionary that is **in the program**: it works with no network. Type a word in its field and press Enter, or **right-click a word in the text** (or select one) and choose **Look up in the dictionary**.

![The Dictionary tab, after a look-up of "mangeaient"](images/tab-dictionary.png)

*Figure 23 — The Dictionary tab: the lemma ("manger") and what kind of word it is, the form that was typed ("mangeaient": verb, indicative imperfect, 3rd person plural), then the synonyms, and below them the tables **Conjugation** and **Forms**, which open on a click.*

- **What it says about a word**: the **lemma** it is a form of ("mangeaient" is a form of "manger"), what form it is ("verb · indicative imperfect · 3rd person plural"), and **how common** it is (very common, common, not very common, rare). A word can be a form of several lemmas ("est": the verb "être", the noun "est"): each has its own card.
- **The forms**: for a noun or an adjective, grouped by gender and number ("masculine singular: beau, bel"); for a verb, the **conjugation** (infinitive, participles, indicative, conditional, subjunctive, imperative), with the subjects ("j’aime", "que tu aimes").
- **The synonyms**, by kind of word: a click on one looks it up.
- **A word that is not there** gives "“…” is not in the dictionary" and **"Did you mean"**: the nearest words, the most common first ("ecole" gives "école"). Click one to look it up.
- **The list of the words looked up** is kept below, for the session; **Clear** empties it.
- **Spellings**: the dictionary accepts the classical spelling and the rectified spelling of 1990; a form of the rectified spelling is noted.
- **What it does not do**: it gives **no definition**, it has no English dictionary yet, and the names of your characters or the made-up words of the novel are not in it. It checks words, not the agreements in a sentence. It does not underline anything in the text: spell checking is still the one of Windows ([9.2](#92-project-options-the-project-tab)).
- **For Claude**: it can look a word up too (the command `word`, see [11](#11-details-how-claude-and-personalvision-exchange-files)), to check a doubtful word or the forms of a verb in a rare tense.
- **Credits**: the data is that of Grammalecte (Dicollecte, licence MPL 2.0) and the thesaurus of Frédéric Labbé (LGPL 2.1 or later); they are written at the foot of the tab.

---

## 9. Details: settings and project options

### 9.1 Settings (this computer)

**Menu › Settings** opens a small window, with two settings that belong to *your computer*, not to the project:

![The Settings window](images/settings-dialog.png)

*Figure 24 — Settings: your name, and the language of the interface.*

- **User** — your name. It is written in the properties of the Word files you export, and it signs your comments and your proposals ("*Name* (PersonalVision)"). If it is empty when you write a first comment, you are asked for it, and can keep it there from the comment box.
- **Interface language** — **English** or **Français**; the change is immediate. At the very first launch, PersonalVision uses French if your system's first language is French, English otherwise.

Changes count at once; **Done**, the cross, Esc, or a click outside closes the window.

Other settings of the computer are remembered silently: panel widths, **which side panels are open**, **which tabs of the right panel are shown and which one is in front**, zoom, the list of recent projects, the choice of counters in the navigation, the state of the "Propose changes" switch for each project. They live in the program's profile on the computer (not next to the program, not in the project). Copying the `.exe` to another computer therefore does not carry them. The theme is not remembered: it starts from your Windows setting.

### 9.2 Project options (the Project tab)

The **Project** tab holds the settings of the current project (greyed when no project is open). They are saved in `resources/project.yaml`, so they travel with the project.

| Section            | Option                                               | What it does                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Project folder** | path, **Open the project folder**, **Copy the path** | Shows where the project is, for Explorer or to give to Claude.                                                                                                                                                                                                                                                                                                                        |
| **General**        | **Text language** (English / Français)               | The language of your *book*, not of the interface. It sets the correction language in Word exports, the language declared for hyphenation and word selection in the editor, and the word for a chapter without a number ("Chapter" / "Chapitre"). Changing it does not rewrite what is already in your files. A *new* project takes the language of the interface when it is created. |
|                    | **French typography as you type**                    | On by default: puts the no-break space before `;` `!` `?` `:` as you type, for a text in French only (see [2.2](#22-writing-in-the-page)). |
|                    | **Spell checking**                                   | On by default. Underlines misspelled words in red using the spell-checker of Windows and the languages installed there; does not check titles.                                                                                                                                                                                                                                        |
| **Parts** | **Part title** | On by default: a part may have a title after its number ("Partie 1 – Title"). Off shows "Partie 1" only, in the page, the navigation and the export; the titles stay in the files. |
|  | **Count per part** | See [8.1](#81-character-counts). |
| **Chapters** | **No chapters** | For short stories: the text is a series of scenes in one file; no chapter titles or lines in the navigation, no chapter headings in the export. Only offered when the project has exactly one chapter. |
|  | **Chapter title** | On by default: a chapter may have a title after its number. Off hides the titles ("Chapter 1", "Chapter 2"…) in the page, the navigation and the export, but keeps them untouched in the files, so turning it on again brings them back. |
|  | **Count per chapter** | See [8.1](#81-character-counts). |
| **Scenes** | **Count per scene** | See [8.1](#81-character-counts). |
| **Word export**    | **Word template**                                    | See [6.2](#62-exporting-with-your-own-word-template).                                                                                                                                                                                                                                                                                                                                 |

### 9.3 The look of the headings and numbering

The wording of the automatic numbers is defined in `resources/styles.yaml` (in the project) by two or three lines. A new project created from the English interface starts with:

```yaml
heading1:
  numbering:
    format: "Chapter {n} – "
```

and the default scene numbering is `-{n}- `. You can change `format` to anything explicit that contains `{n}`. There is no settings window for this yet; it is a plain text file you edit by hand (PersonalVision shows the file, line and cause of any error).

---

## 10. Details: what a project looks like on disk

Your book is a folder of text files. Everything is readable and editable with any text editor, and the format of the files is kept compatible between versions.

```
the-salt-road/
├── 01-the-harbour.md        one file per chapter; the order is the order of the file names
├── 02-the-salt-road.md
├── 03-the-pans.md
├── exports/                 the Word files that you export (the Save as box opens here)
└── resources/
    ├── project.yaml          project settings: title, options (Project tab)
    ├── styles.yaml           wording of the numbering of chapters and scenes
    ├── comments.yaml         the comments (and replies)
    ├── bookmark.yaml         the marker "where I am"
    ├── import.md             the report of a Word import (imported projects only)
    ├── export-template.docx  the Word template for the export (if you chose one)
    ├── export-styles.yaml    which template style is used for what
    ├── little-darlings/      scenes and chapters you deleted (text kept)
    └── revisions/            exchange with Claude, Word reviewers, and yourself
        ├── proposals/        one file per group of proposals
        ├── decisions.yaml    what you accepted or refused
        └── archive/          groups that were fully dealt with
```

**Inside a chapter file** the format is ordinary Markdown, with a few conventions. You never have to write them, but this is what you would see:

| In the file                                                 | Means                                              |
| ----------------------------------------------------------- | -------------------------------------------------- |
| `# Chapter 1 – The Harbour`                                 | A chapter title (one per file).                    |
| `## -2- The letter`                                         | A scene title (the `-2-` is the automatic number). |
| `* * *` alone on a line                                     | An asterism.                                       |
| `*italic*`, `**bold**`                                      | Italic, bold.                                      |
| `<sup>er</sup>`                                             | Superscript.                                       |
| `<span class="scream">non</span>`                          | Someone screams (shown in capitals).               |
| `<small>non</small>`, `<small><small>non</small></small>`   | The voice is lowered, one step per `<small>` (up to three). |
| `[^1]` in a paragraph, `[^1]: text` at the end of the scene | A footnote call and its text.                      |
| `- item` lines, with no blank line between them             | A bulleted list.                                   |
| `&nbsp;` alone on a line                                    | An empty paragraph.                                |
| `<!-- raw -->`                                              | The start of a raw text.                           |
| `<!-- epigraph -->`                                         | The start of an epigraph.                          |
| `<!-- part -->` under the `# Partie 2 – Title`              | A part: a separator between chapters, no text.     |
| `<!-- unnumbered -->` under the `# title`                   | The chapter has no number (a prologue…).           |
| `<!-- sceneless -->` under the `# title`                    | A text without scenes (a foreword…): its text follows. |

Special characters typed in the text (`*`, `_`, `[`, `<`…) are written with a backslash in front in the file (for example `\<`); this is standard Markdown, and you only ever see it if you open a file in another editor.

**File names.** The numeric prefix (`01-`, `02-`…) of a chapter file follows the chapter's position and is updated when you reorder; the rest of the name never changes when you rename a title. A new chapter is named `NN-untitled.md`, an imported raw text `NN-raw-text.md`, and the files kept in `resources/little-darlings/` use the words *scene*, *chapter* and *raw text* — in English whatever the language of the text. Files that already exist keep their name.

**Errors.** If a settings file has a real syntax error, PersonalVision tells you the file, the line and the problem, and does not start the project until it is corrected. An unknown or missing key is never an error.

---

## 11. Details: how Claude and PersonalVision exchange files

Claude and PersonalVision never talk to each other directly; they leave small files in `resources/revisions/`, each written by **one author only**, so there is never a conflict.

| File                          | Written by                                               | Purpose                                                                                                                                                                                                                                                                                      |
| ----------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lock.yaml`                   | Claude                                                   | "I am working on the text": task, start time, expiry (30 minutes, pushed back at each step and each deposit). Lifted only when all the work is done.                                                                                                                                                                                                 |
| `lock-ack.yaml`               | PersonalVision                                           | "Received" — or "revoked" if you took back control.                                                                                                                                                                                                                                          |
| `proposals/DATE-session.yaml` | Claude, a Word import, or PersonalVision (your own mode) | A group of proposals. Each replaces a short passage by another in one paragraph of one scene (an epigraph is named `[epigraph]`, `[epigraph 2]` for the second one of a file, and the text of a text without scenes `[text]`); the passage is found again by the words around it, and must be found *exactly once*, or the proposal is "no longer applying". A group that is invalid is rejected as a whole, with the reason. A group of Claude may also hold its **comments** (doubts, repetitions): PersonalVision makes them comments of the project, once each, when Claude has finished. |
| `decisions.yaml`              | PersonalVision                                           | What you accepted or refused, your corrections of the green text, and the comments of Claude already added; fully dealt-with groups move to `archive/`.                                                                                                                                                                                                                    |

A stale lock (Claude interrupted, computer switched off) is ignored once its expiry passes, and PersonalVision deletes it itself when it opens the project and when it expires. Folders from older versions (`resources/ai/`) are migrated automatically when a project is opened.

**The command line.** The skill uses a command built into the program, when it can find it, so that Claude does not have to write these files by hand and learns of a mistake in a draft before you see it:

```
"PersonalVision - 0.6.0.exe" --cli lock    <project> --task "…" [--session ID] [--minutes 30]
"PersonalVision - 0.6.0.exe" --cli ack     <project> <session>
"PersonalVision - 0.6.0.exe" --cli propose <project> <draft.yaml> --session ID
"PersonalVision - 0.6.0.exe" --cli unlock  <project>
"PersonalVision - 0.6.0.exe" --cli check   <project>
"PersonalVision - 0.6.0.exe" --cli word    <word>… [--forms] [--synonyms]
```

- **lock** puts (or extends) the lock; **ack** reads whether you took back control; **propose** checks a draft of proposals and comments against the real text and deposits it only if all of it is correct **and the lock of that session is held** (it then pushes the lock back); **unlock** lifts the lock; **check** prints a summary of the project (scenes per chapter, open and closed comments, whether a lock is set, and how many groups of proposals are waiting); **word** looks words up in the French dictionary of the program ([8.4](#84-the-french-dictionary)), with no project and no lock.
- Exit codes: `0` done · `1` could not be done · `2` the draft has problems (listed, nothing deposited) · `3` you took back control (Claude must stop).
- No window opens and no extra software (Python, Node…) is needed. You will rarely run these yourself; `check` is handy to see what Claude sees.

---

## 12. Details: keyboard and mouse reference

PersonalVision uses the standard shortcuts of Windows for text (Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+A, Ctrl+Z, Ctrl+Y…) and adds a few. Shortcuts cannot be customised yet.

### Keyboard

| Shortcut                                        | Action                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------ |
| **Ctrl+S**                                      | Save now                                                           |
| **Ctrl+N**                                      | New project                                                        |
| **Ctrl+O**                                      | Open a project                                                     |
| **Ctrl+F**                                      | Open Find/replace (selected text becomes the search)               |
| **Enter** / **Shift+Enter** (in the Find field) | Next / previous match                                              |
| **Ctrl+B**, **Ctrl+I**                          | Bold, italic                                                       |
| **é\***, **oe\***, **-\***, **--\***, **"\***, **\*"**, **...** | Capital, ligature, dashes, guillemets, ellipsis (see [2.2](#22-writing-in-the-page)) |
| **Shift+Enter** (in the text)                   | Line break inside a paragraph                                      |
| **Ctrl+Z**, **Ctrl+Y**                          | Undo, redo (within the current scene)                              |
| **Ctrl+Alt+M**                                  | Comment on the selection (or on the word at the cursor)            |
| **Ctrl+Alt+N**                                  | Open the Footnotes tab on the current note (again: back to the text) |
| **Ctrl+Alt+R**                                  | Go to the marker "where I am"                                      |
| **Ctrl+Shift+Space**, **Ctrl+Alt+Shift+Space**  | A no-break space, a thin no-break space, at the cursor             |
| **Tab**                                         | Fold or unfold both side panels (everywhere, even in the text)     |
| **Ctrl+Enter** (in a comment box)               | Save the comment or the reply                                      |
| **Esc**                                         | Close a menu or window; cancel a rename; leave a note for the text |
| **Enter** (in a title)                          | Validate the title and go to the text                              |

On some keyboards Ctrl+Alt is the same as AltGr, which may interfere with these shortcuts (the ones with Alt).

### Mouse

| Gesture                                                     | Action                                                    |
| ----------------------------------------------------------- | --------------------------------------------------------- |
| Click in the navigation panel                               | Jump to a chapter, scene, or the book title               |
| Right-click in the navigation panel                         | Insert, rename, cut, copy, paste, delete, turn into…      |
| Drag in the navigation panel                                | Move a scene or a chapter                                 |
| Right-click in the text                                     | Cut, Copy, Paste, Comment, Open the comment, Look up in the dictionary, Delete the note, Find |
| Click in the margin beside a line                           | Cursor at the start (left) or the end (right) of the line |
| **Double-click in the left margin**                         | Put the "where I am" marker (in the text or on a title)   |
| Double-click the marker (or right-click › Delete)           | Remove it                                                 |
| Hover a footnote number                                     | Round bubble, then a preview of the note                  |
| Hover a proposed change                                     | ✓ and ✗ buttons appear above it                           |
| Click a footnote call, a commented passage, or a change bar | Open it in its tab                                        |
| Drag the edge of a side panel                               | Resize it (double-click: default width)                   |
| Double-click the title bar                                  | Maximise / restore the window                             |

---

## 13. Details: known limits

PersonalVision is young. What it does not do yet, or does only partly, is listed here so that nothing comes as a surprise.

**Writing**

- **Undo is per scene** and does not undo structural operations (moving, deleting, renaming, copying chapters and scenes, inserting an asterism). A deleted scene or chapter is kept in `resources/little-darlings/`; for anything big, copy your project first.
- A **selection cannot cross scenes**; Ctrl+A selects only the current scene.
- **Paste is always plain text**: bold and italic are lost and must be reapplied.
- You cannot **merge** two scenes or chapters, nor split one (apart from the asterism, which splits a scene). Emptying a title gives "…", not a merge.
- A **text without scenes** holds one block of text: no scene, asterism, raw text or epigraph in it, and it cannot be turned into a chapter, nor a chapter into it. A raw text cannot be proposed on by Claude. A **part** holds nothing but its number and its title: with "Propose changes" on, its title is edited directly (no proposal), and it cannot be commented.
- Only **bold, italic, superscript, scream and lowered voice** exist as character formatting (no subscript): no font, size, colour or paragraph style choices in the interface (the font is Times New Roman for the whole text). Quotations, images and numbered lists written by hand in a file are kept as text.
- **Little typography assistance**: capitals with accents, œ, dashes and guillemets can be typed with `*`, and three dots become … (see [2.2](#22-writing-in-the-page)), but there is no automatic capital at the start of a sentence and no automatic non-breaking space before "?", ":", ";" and "!". The list of words that take œ is short: write a missing one with `oe*`.
- **No regular expressions** in search.
- **Footnotes**: a replace-all that covers a note's call removes the call and leaves the note orphaned.

**Word**

- **The export** has no first-line indent when no template is used, and covers the whole novel (no choice of chapters). With a template, only **styles** are used, not page layout. Relying on Word's own review of the file is recommended before sending it.
- **Import creates a new project only**; it never adds to an existing one. Pictures, tables, headers and footers, tables of contents and numbered lists are not imported.
- **Word reviewers' decisions are one-way**: accepting or refusing a revision *in Word* is not read back; proposals stay pending in PersonalVision until you handle them there.
- A **comment** covers words of **one scene** (or of one footnote), over one paragraph or several; it is underlined in each of them, with one bubble at its end. A selection that goes from one scene to another is refused.

**Claude**

- **Re-import the skill** in Claude Desktop after an update that changes it.
- **Claude's comments** are only as good as its reading: it sees the text you asked it to read (an inconsistency with a chapter it did not read goes unnoticed), and the number and choice of repetitions vary from one time to another. A doubt you **delete** (rather than close) may come back at the next proofreading.
- Claude **does not know which project is open**: give it the folder ("Copy the folder").
- Claude has **no memory of your project** from one session to another.
- The **lock expires after 30 minutes** if Claude stops without lifting it (**Take back control** ends it at once).
- PersonalVision **cannot stop Claude from lifting its lock too early**: the skill tells it not to, and proposals are refused without the lock.
- Claude can correct the text of a footnote, but does not add, delete or move a footnote.
- How well Claude follows the skill is only judged in use.

**OneDrive and computers**

- **Online-only chapters** are listed but not editable until downloaded ([7.2](#72-using-personalvision-with-onedrive)).
- PersonalVision does **not warn** if the project is being edited on another computer, and does **not detect OneDrive conflict copies**.
- **No session resume** other than the "where I am" marker, and **no snapshots**.
- The settings of a computer live in the program's profile, **not next to the `.exe`**.

**The program**

- The **theme choice is not remembered** between sessions.
- Programs are **not signed**: Windows may show a warning the first time you run the file. This guide describes the Windows build. A **macOS build** (Apple-silicon Macs only, also unsigned) exists for 0.5.0 (made on 30 October 2026): see [INSTALL-MAC.md](INSTALL-MAC.md); on a Mac, read Ctrl as Cmd.
- The interface exists in **English and French**; the English has not been proofread by a native speaker. The language of the *text* can be English or French only.
- **Spell checking** depends on the languages installed in Windows. The **French dictionary** ([8.4](#84-the-french-dictionary)) is only for looking words up: it underlines nothing, has no definitions, and has no English counterpart yet.
- There is **no built-in help and no "About" window** — this guide is the documentation.
- Version 0.4.0 has been tried by hand on projects of a few chapters and on real manuscripts; a very long novel with several hundred pending proposals has not been tried.

---

## 14. Troubleshooting

| What you see                                                                    | What it means, and what to do                                                                                                                               |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The page is read-only; a blue banner says "Claude is working on your text".** | Claude has the lock. Wait for it to finish, or click **Take back control**. If Claude has stopped, the lock disappears by itself within 30 minutes.         |
| **A chapter is greyed in the navigation panel.**                                | The file is "online only" in OneDrive ([7.2](#72-using-personalvision-with-onedrive)). Make it available on this device and reopen the project.             |
| **"This project is already open in another window."**                           | The project is open in another PersonalVision window on this computer. Close that one, or use it.                                                           |
| **A window asks "Keep my changes" or "Reload the file".**                       | A chapter changed on disk (usually OneDrive) while you had unsaved typing. Choose which version wins.                                                       |
| **An extra chapter appears with a strange name.**                               | A stray `.md` file is in the project folder (often a OneDrive conflict copy). Move it out of the folder.                                                    |
| **A proposal is listed under "No longer apply".**                               | The text changed after it was made, so it cannot be applied safely. Ignore it, and ask Claude again if needed.                                              |
| **A comment is listed under "To be attached".**                                 | Its passage was changed outside the editor and could not be found. Read it, then delete it or re-write it on the right words.                               |
| **The text I type shows up in green and my files do not change.**               | **Propose changes** is on (a dot marks the Changes tab). Accept your proposals, or turn the switch off.                                                     |
| **Claude proposes nothing, or cannot find my project.**                         | Check that the skill is imported in Claude Desktop (re-import it after updates), and give Claude the project folder (**Claude** tab › **Copy the folder**). |
| **The save dot is red.**                                                        | A save failed; hover the dot for the reason (disk full, folder read-only, file locked by another program…). Fix it and press Ctrl+S.                        |
| **Spell checking underlines everything, or nothing.**                           | It depends on the languages installed in Windows and on the **Text language** of the project.                                                               |
| **Windows warns about the program.**                                            | The program is not signed yet. Choose to run it anyway if you trust the source.                                                                             |
