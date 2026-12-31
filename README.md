# PersonalVision

A light, portable writing program for long texts — novels in particular.

PersonalVision shows your whole book as one continuous sheet of paper, keeps it as a plain folder of Markdown files, and works hand in hand with Word, OneDrive and Claude. It is an experiment: writing software that fits the way its author actually works today.

**Status:** test builds, currently **0.6.0**, for **Windows**. No installer and no account: the program is a single `.exe` file, it never needs the internet and sends nothing anywhere. The interface comes in **English** and **French**, and the text tools (typography, dictionary) are written with French in mind.

![The main window of PersonalVision](docs/images/interface-overview.png)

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

You need [Node.js](https://nodejs.org/), the stable [Rust toolchain](https://www.rust-lang.org/tools/install), and on Windows the WebView2 component (built into Windows 11). See also the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

```sh
npm ci                # install the dependencies
npm run tauri dev     # run the program in development mode
npm test              # unit tests (interface)
npm run check         # type check
npm run package       # build the portable program into dist/
```

The Rust side has its own tests: `cargo test --lib` in `src-tauri/`.

## Built with

[Tauri 2](https://tauri.app/) (Rust) · [SvelteKit](https://svelte.dev/) with Svelte 5 · [ProseMirror](https://prosemirror.net/) · TypeScript.
