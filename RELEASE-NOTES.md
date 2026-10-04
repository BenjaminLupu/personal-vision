# PersonalVision — release notes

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
