# PersonalVision

A light, portable writing program for long texts — novels in particular.

PersonalVision shows your whole book as one continuous sheet of paper, keeps it as a plain folder of Markdown files, and works hand in hand with Word, OneDrive and Claude. It is an experiment: writing software that fits the way its author actually works today.

> **A personal piece of software.** AI opens the era of personal software: it is now possible to create software around the needs of one person. PersonalVision is exactly that, and **the whole program was designed and written with [Claude Code](https://claude.com/claude-code)**. It matches *my* way of working, and it does not aim to be generic. But if it can be useful to you too, that is great.

**Status:** test builds, currently **0.6.0**, for **Windows**. No installer and no account: the program is a single `.exe` file ([download it](#download) or [build it from source](#building-from-source)), it never needs the internet and sends nothing anywhere. The interface comes in **English** and **French**, and the text tools (typography, dictionary) are written with French in mind.

![The main window of PersonalVision](docs/images/interface-overview.png)

## Download

The latest test build is on the [Releases page](https://github.com/BenjaminLupu/personal-vision/releases): download `PersonalVision-<version>.exe`, put it anywhere and double-click it. The program is not signed, so Windows may show a "Windows protected your PC" message: click **More info**, then **Run anyway**. Each release lists the SHA-256 of the file.

## What it does

- **The whole book on one page.** Chapters, scenes and parts follow one another on a continuous sheet; a navigation panel on the left shows the structure and a marker remembers "where I am". Character and word counts for the book, a chapter or a scene.
- **Text on disk, nothing hidden.** One Markdown file per chapter, settings in small YAML files. You can read, edit and back up a project with any tool, and the files are kept compatible from one version to the next. See [what a project looks like on disk](docs/USER-GUIDE.md#10-details-what-a-project-looks-like-on-disk).
- **Writing aids.** Footnotes with a numbering that follows the order of the book, bulleted lists, epigraphs, asterisms, typographic apostrophes, French no-break spaces, an accent palette, and a French dictionary (forms, synonyms, nearby words).
- **Search and replace** across the whole book, with a confirmation step and a global undo.
- **Comments** like Word's: attached to words (or to several paragraphs), with replies, signed, closable, and exported to real Word comments.
- **Revision.** Proposals from Claude, from Word reviewers' tracked changes or from yourself are shown as changes in the page, one by one, to accept or refuse. Accepted and refused proposals are remembered.
- **Word import and export.** Import a `.docx` into a project (you choose the role of each Word style: chapter, scene, part…) and get a new project; export the book to `.docx` with real footnotes, tracked changes and comments, optionally using your own Word template.
- **OneDrive friendly.** Files that are only online are not downloaded behind your back, and a project can be used from several computers.

## Working with Claude

PersonalVision does not call any AI service itself. It exchanges files with **Claude Desktop** through a skill: Claude reads the chapters, your notes and your comments, and deposits *proposals* and *comments* as files in the project. PersonalVision shows them in the page. While Claude works, a lock makes the text read-only so that nothing is lost, and you can take back control at any time. The details are in [section 5](docs/USER-GUIDE.md#5-main-feature-revising--claude-word-reviewers-and-yourself) and [section 11](docs/USER-GUIDE.md#11-details-how-claude-and-personalvision-exchange-files) of the guide.

## Documentation

- [User guide](docs/USER-GUIDE.md) — every feature, with screenshots of a demonstration project.
- [Release notes](RELEASE-NOTES.md) — what changed in each test build.

## Building from source

The built files are not in the repository (they are attached to the [releases](https://github.com/BenjaminLupu/personal-vision/releases) instead). To get an `.exe` of the current code, or of your own changes, build it yourself: it takes a few minutes and nothing is installed on your computer besides the build tools.

**Prerequisites (Windows 11)**

1. [Git](https://git-scm.com/).
2. [Node.js](https://nodejs.org/) (a recent version; the project is developed with Node 24).
3. The stable [Rust toolchain](https://www.rust-lang.org/tools/install), which asks for the **Microsoft C++ Build Tools** ("Desktop development with C++") if you do not have them.
4. The WebView2 component, which is already part of Windows 11.

See also the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

**Build the portable program**

```sh
git clone https://github.com/BenjaminLupu/personal-vision.git
cd personal-vision
npm ci
npm run package
```

The first build compiles all the Rust dependencies and takes about 5 to 10 minutes; the next ones are much faster. The program is written to `dist/PersonalVision - <version>.exe` (for example `dist/PersonalVision - 0.6.0.exe`): a single file that you can put anywhere and double-click.

**Other commands**

```sh
npm run tauri dev     # run the program in development mode (opens its own window)
npm test              # unit tests of the interface
npm run check         # type check
cd src-tauri && cargo test --lib    # tests of the Rust side
```

## Built with

[Tauri 2](https://tauri.app/) (Rust) · [SvelteKit](https://svelte.dev/) with Svelte 5 · [ProseMirror](https://prosemirror.net/) · TypeScript.

## License and credits

PersonalVision is released under the [MIT License](LICENSE).

The French dictionary of the Dictionary tab is made of data from the [Grammalecte](https://grammalecte.net/) project: the *Lexique des formes fléchies du français* (Dicollecte, by Olivier R., MPL 2.0) and the *myThes* thesaurus of synonyms (Frédéric Labbé, completed by Laurent Godard and Dicollecte, LGPL 2.1 or later). The data keeps its own licences; the details are in `LICENSES.txt`, inside `src-tauri/resources/dictionary-fr.zip`.
