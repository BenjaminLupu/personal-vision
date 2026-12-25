// Phase 1 mock document: chapters/scenes held as a single reactive source of
// truth, read directly by both the navigation tree and the paper. Numbers are
// never stored — they are always derived from array position (chapter index,
// and a running count of scenes across the whole document, per GUIDE.md's
// "compteur de scène indépendant" rule) — so there is nothing to "renumber"
// after a move, unlike the DOM-based mockup this ports from (main-screen-v46).
// Chapters come either from the demo data below (no project open) or from a
// real project folder (`loadProject`, phase 2). Inserting, deleting and moving
// are real file operations (project/structure.ts, phase 4a/4b); copying and
// cutting are still in-memory only, so they are locked while a real project is
// open (step 4c, see PLAN-DEV.md).
import { t } from "$lib/i18n";
import { DEFAULT_NUMBERING, bareLabel, chapterWord, partHeading, partWord, prefixFor, type Numbering } from "$lib/project/styles";
import type { TextLanguage } from "$lib/project/meta";
import { plainText } from "$lib/project/inline";
import { countScenes, excerpt, isAsterism, isEpigraph, isScene } from "$lib/project/scenes";
import { callLabels, countCalls, hasText, withNotesForCalls, type Note } from "$lib/project/notes";
import { isListItem, listItemText, tidyEmpties } from "$lib/project/paragraphs";

export type Scene = {
  id: string;
  kind?: "asterism" | "raw" | "epigraph" | "body"; // an asterism is not a scene: no title, no text, no number; a raw text and an epigraph have text but no title and no number (see project/scenes.ts)
  rev?: number; // bumped when its text is replaced from outside its editor (search and replace), so the editor is built again
  title: string;
  paragraphs: string[];
  notes?: Note[]; // the footnotes called in the text of the scene (B11)
};

export type Chapter = {
  id: string;
  name: string; // title without the "Chapitre N – " prefix, which is derived
  filename?: string; // the chapter's file, for a real project
  note?: string; // shown in the navigation in place of "vide" (e.g. unreadable file)
  savedText?: string; // what the file held when we last read or wrote it (to tell our own writes from external ones)
  dirty?: boolean; // edited and not written yet
  version?: number; // bumped on every edit, so a save can tell whether more typing happened while it wrote
  rev?: number; // bumped when the chapter is replaced from disk, so its editors are rebuilt
  raw?: boolean; // a raw text outside any chapter (B27): no title, no number, one raw scene
  unnumbered?: boolean; // an unnumbered chapter (B58): a chapter with a title that has no number (a prologue, an interlude, an epilogue)
  sceneless?: boolean; // a text without scenes (B61): an unnumbered chapter with one block of text (a scene of the kind "body")
  part?: boolean; // a part (B62): a separator between chapters: a number, a title that may be empty (`name`), no scene, no text
  unloaded: boolean; // OneDrive "fichier en ligne uniquement" (see GUIDE.md, D1)
  mounted: boolean; // currently loaded into the paper (see GUIDE.md, B2)
  scenes: Scene[];
};

let nextId = 100;
/** Ids are stable for the life of a chapter or scene: they do not follow file
 * names, which change whenever the structure does (GUIDE.md, section 4). */
export const newId = (prefix: string) => `${prefix}${++nextId}`;

function initialChapters(): Chapter[] {
  return [
    {
      id: "c1",
      name: "L’arrivée",
      unloaded: false,
      mounted: true,
      scenes: [
        {
          id: "s1",
          title: "Le port au matin",
          paragraphs: ["Le quai sentait le goudron et le poisson. Aldric posa son sac et chercha des yeux le bateau qui devait le mener de l’autre côté."]
        },
        {
          id: "s2",
          title: "La lettre scellée",
          paragraphs: [
            "Il retourna longtemps l’enveloppe entre ses doigts avant de se décider à l’ouvrir, comme si le sceau de cire pouvait encore changer d’avis."
          ]
        }
      ]
    },
    {
      id: "c2",
      name: "La traversée",
      unloaded: false,
      mounted: true,
      scenes: [
        { id: "s3", title: "Départ à l’aube", paragraphs: ["…"] },
        {
          id: "s4",
          title: "La tempête",
          paragraphs: [
            "Le vent tourna avant midi. Aldric sentit la mer changer sous la coque, comme une bête qui se réveille, et il serra la barre à s’en blanchir les doigts.",
            "« Reste près du mât », cria le pilote. Les vagues montaient déjà plus haut que le pont, et la mer avalait l’horizon par pans entiers. Personne à bord n’avait jamais vu un ciel pareil, noir comme de l’encre renversée.",
            "Elle ne se calma qu’à la nuit tombée. Aldric compta les survivants dans la pénombre, puis il regarda longtemps la mer redevenue muette."
          ]
        },
        {
          id: "s5",
          title: "Le naufragé",
          paragraphs: ["À l’aube, on repêcha un homme accroché à un morceau de mât. Il ne dit pas son nom."]
        }
      ]
    },
    { id: "c3", name: "Les hauts plateaux", unloaded: true, mounted: false, scenes: [] },
    { id: "c4", name: "Le col", unloaded: false, mounted: false, scenes: [] }
  ];
}

/** The signs (spaces included) of the text of a scene: its paragraphs, without the marks of Markdown. The titles and the numbers are not
 * counted, so that renumbering changes nothing. An asterism counts for one sign (the "*" is on the page). `callsBefore` is how many footnote
 * calls come before the scene in the novel. */
export const signsOfScene = (s: Scene, callsBefore = 0): number => {
  if (isAsterism(s)) return 1;
  // (the bullet of an item of a list counts for one sign: it is on the page)
  let signs = s.paragraphs.reduce((m, p) => m + (isListItem(p) ? 1 + plainText(listItemText(p)).length : plainText(p).length), 0);
  // footnotes (B11): the number of a call counts for its digits, and the text of the notes that have a call counts like the text of the scene
  let calls = callsBefore;
  const labels = new Set(callLabels(s.paragraphs));
  for (let k = countCalls(s.paragraphs); k > 0; k--) signs += String(++calls).length;
  for (const note of s.notes ?? []) {
    if (labels.has(note.label)) signs += note.paragraphs.reduce((m, p) => m + plainText(p, { notes: false }).length, 0);
  }
  return signs;
};

/** The signs of a chapter: those of its scenes — the total of the novel is the sum of these. */
export const signsOf = (chapter: Pick<Chapter, "scenes">, callsBefore = 0): number => {
  let calls = callsBefore;
  return chapter.scenes.reduce((n, s) => {
    const signs = signsOfScene(s, calls);
    if (!isAsterism(s)) calls += countCalls(s.paragraphs);
    return n + signs;
  }, 0);
};

/** The words of the text of a scene, counted on the same text as its signs (paragraphs and notes, no titles, no numbers): the pieces of text
 * that the spaces (the non-breaking ones too) and the line breaks separate, that hold at least a letter or a digit — "peut-être" and "l'arbre"
 * are one word each, a lone dash or a lone quotation mark is none (so an asterism is none). */
/** The words of a plain text: the same rule as for the text of a scene. */
export const wordsIn = (text: string): number => text.split(/\s+/).filter((piece) => /[\p{L}\p{N}]/u.test(piece)).length;

export const wordsOfScene = (s: Scene): number => {
  const words = wordsIn;
  let count = s.paragraphs.reduce((m, p) => m + words(isListItem(p) ? plainText(listItemText(p)) : plainText(p)), 0);
  if (!isAsterism(s)) {
    const labels = new Set(callLabels(s.paragraphs));
    for (const note of s.notes ?? []) {
      if (labels.has(note.label)) count += note.paragraphs.reduce((m, p) => m + words(plainText(p, { notes: false })), 0);
    }
  }
  return count;
};

/** The words of a chapter: those of its scenes. */
export const wordsOf = (chapter: Pick<Chapter, "scenes">): number => chapter.scenes.reduce((n, s) => n + wordsOfScene(s), 0);

export type ProjectMeta = { path: string; name: string; provider: string };

/** Chapters kept mounted on each side of the one being read (GUIDE.md, B2:
 * "chapitre courant + voisins"). */
const MOUNT_RADIUS = 1;
/** A mounted chapter is only unmounted once it is farther than this from the
 * one being read. The margin keeps a click on the next chapter from removing
 * the chapter above the page (which would shift everything and, being close to
 * the top, immediately bring it back). */
const KEEP_RADIUS = MOUNT_RADIUS + 2;

/** What `commitStructure` needs of a plan entry (see project/plan.ts). */
export type PlannedEntry = { chapter: Chapter; scenes: Scene[]; raw?: boolean; unnumbered?: boolean; sceneless?: boolean; part?: boolean; name?: string; filename?: string; written?: { text: string; version: number } };

export type ClipboardEntry = { cut: boolean; kind: "chapter" | "scene"; id: string };

class DocumentStore {
  // Nothing is open at the start: the editor opens empty (GUIDE.md, Projet vide).
  chapters = $state<Chapter[]>([]);
  currentChapterId = $state("");
  currentSceneId = $state("");

  /** The sample chapters of the mockups are showing (development preview in a plain browser only). */
  demo = $state(false);

  /** A click in the navigation is scrolling the page to its target: nothing else
   * may move the scroll position meanwhile (loading the previous chapter would). */
  navigating = $state(false);

  /** Where the page is being read (scroll position): a scene, or a chapter while
   * its title is at the top. Separate from the current scene/chapter, which is
   * where the text cursor is. */
  readingId = $state<string | null>(null);
  /** A click in the navigation has set the reading position to its destination: it
   * stays there until the reader scrolls. (A short scene lands at the top of the
   * page with later headings above the reading line; measuring would then mark a
   * later chapter, not the one that was clicked.) */
  readingPinned = $state(false);
  /** The row that is tinted as the reading position even while the position is pinned: the one that the marker "where I am" has taken the
   * page to (no click on it marks it, as a click in the navigation does). Forgotten when the reader scrolls. */
  readingTintedId = $state<string | null>(null);

  numbering = $state<Numbering>(DEFAULT_NUMBERING);
  project = $state<ProjectMeta | null>(null);

  /** The project's title (optional: empty means none), shown before the first chapter. */
  projectTitle = $state("");
  /** Chapters have titles (option of the project). Off: they are hidden, never removed. */
  chapterTitles = $state(true);
  /** Parts have titles (option of the project). Off: they are hidden, never removed. */
  partTitles = $state(true);
  /** The project has no chapters (option): one chapter file holds all the scenes, and the chapter level is not shown. */
  noChapters = $state(false);
  /** Each chapter shows its counts beside its title (option of the project, off by default). */
  chapterCounter = $state(false);
  /** Each part shows the counts of the part beside its title (option of the project, off by default). */
  partCounter = $state(false);
  /** Each scene shows its counts beside its title, a raw text on its frame (option of the project, off by default). */
  sceneCounter = $state(false);
  /** The counts that are shown, in the status bar and beside the chapters (options of the project, chosen apart): the signs, on by default, and the words. */
  countSigns = $state(true);
  countWords = $state(false);
  /** The language of the text of the novel (option of the project; French when it says nothing). */
  language = $state<TextLanguage>("fr");
  /** The editor underlines misspelled words (option of the project, on by default). */
  spellcheck = $state(true);
  /** The editors put the no-break spaces of French typography as the author types (option of the project, on by default; only for a text in French). */
  frenchTypography = $state(true);
  /** The chapter level is hidden: the option is on and the project really has one chapter (a project that
   * has several — edited from outside — keeps showing them). */
  hideChapters = $derived(this.noChapters && this.chapters.length <= 1);
  /** The option can be turned on: the project has exactly one chapter. */
  get canHaveNoChapters(): boolean {
    return this.chapters.length === 1 && !this.chapters[0].unloaded;
  }
  /** What `resources/project.yaml` held when we last read or wrote it (null: no such file). */
  metaSavedText = $state<string | null>(null);
  /** The title was edited and not written yet; `metaVersion` lets a save tell whether more typing happened meanwhile. */
  metaDirty = false;
  metaVersion = 0;

  /**
   * Told before a title is changed (its kind, the id of the scene or of the chapter, the title now and the title after); gives what to do
   * once it is changed. The comments on the words of a title follow the typing through it.
   */
  titleHook: ((kind: "scene" | "chapter" | "project", id: string, before: string, after: string) => () => void) | null = null;

  setProjectTitle(title: string) {
    if (!this.project || title === this.projectTitle) return;
    const settle = this.titleHook?.("project", "", this.projectTitle, title);
    this.projectTitle = title;
    settle?.();
    this.metaDirty = true;
    this.metaVersion++;
    this.onChange?.();
  }
  setChapterTitles(on: boolean) {
    if ((!this.project && !this.demo) || on === this.chapterTitles) return;
    this.chapterTitles = on;
    this.metaDirty = true;
    this.metaVersion++;
    this.onChange?.();
  }
  setPartTitles(on: boolean) {
    if ((!this.project && !this.demo) || on === this.partTitles) return;
    this.partTitles = on;
    this.metaDirty = true;
    this.metaVersion++;
    this.onChange?.();
  }
  setNoChapters(on: boolean) {
    if ((!this.project && !this.demo) || on === this.noChapters || (on && !this.canHaveNoChapters)) return;
    this.noChapters = on;
    this.metaDirty = true;
    this.metaVersion++;
    this.onChange?.();
  }
  setChapterCounter(on: boolean) {
    if ((!this.project && !this.demo) || on === this.chapterCounter) return;
    this.chapterCounter = on;
    this.metaDirty = true;
    this.metaVersion++;
    this.onChange?.();
  }
  setPartCounter(on: boolean) {
    if ((!this.project && !this.demo) || on === this.partCounter) return;
    this.partCounter = on;
    this.metaDirty = true;
    this.metaVersion++;
    this.onChange?.();
  }
  setSceneCounter(on: boolean) {
    if ((!this.project && !this.demo) || on === this.sceneCounter) return;
    this.sceneCounter = on;
    this.metaDirty = true;
    this.metaVersion++;
    this.onChange?.();
  }
  setCountSigns(on: boolean) {
    if ((!this.project && !this.demo) || on === this.countSigns) return;
    this.countSigns = on;
    this.metaDirty = true;
    this.metaVersion++;
    this.onChange?.();
  }
  setCountWords(on: boolean) {
    if ((!this.project && !this.demo) || on === this.countWords) return;
    this.countWords = on;
    this.metaDirty = true;
    this.metaVersion++;
    this.onChange?.();
  }
  setLanguage(language: TextLanguage) {
    if ((!this.project && !this.demo) || language === this.language) return;
    this.language = language;
    this.metaDirty = true;
    this.metaVersion++;
    this.onChange?.();
  }
  setFrenchTypography(on: boolean) {
    if ((!this.project && !this.demo) || on === this.frenchTypography) return;
    this.frenchTypography = on;
    this.metaDirty = true;
    this.metaVersion++;
    this.onChange?.();
  }
  setSpellcheck(on: boolean) {
    if ((!this.project && !this.demo) || on === this.spellcheck) return;
    this.spellcheck = on;
    this.metaDirty = true;
    this.metaVersion++;
    this.onChange?.();
  }
  /** The settings file was read (or changed outside the app): take what it says. */
  applyMeta(settings: { title: string; chapterTitles: boolean; partTitles?: boolean; noChapters?: boolean; chapterCounter?: boolean; partCounter?: boolean; sceneCounter?: boolean; countSigns?: boolean; countWords?: boolean; language?: TextLanguage; spellcheck?: boolean; frenchTypography?: boolean }, text: string | null) {
    this.projectTitle = settings.title;
    this.chapterTitles = settings.chapterTitles;
    this.partTitles = settings.partTitles !== false;
    this.noChapters = settings.noChapters === true;
    this.chapterCounter = settings.chapterCounter === true;
    this.partCounter = settings.partCounter === true;
    this.sceneCounter = settings.sceneCounter === true;
    this.countSigns = settings.countSigns !== false;
    this.countWords = settings.countWords === true;
    this.language = settings.language === "en" ? "en" : "fr";
    this.spellcheck = settings.spellcheck !== false;
    this.frenchTypography = settings.frenchTypography !== false;
    this.metaSavedText = text;
    this.metaDirty = false;
  }
  /** Something is waiting to be written: a chapter, or the title. */
  get hasUnsaved(): boolean {
    return this.metaDirty || this.chapters.some((c) => c.dirty);
  }

  /** The chapter the page is being read in, from the scroll position. */
  readingChapterId = $derived(
    this.readingId ? (this.chapters.find((c) => c.id === this.readingId)?.id ?? this.chapterOf(this.readingId)?.id ?? null) : null
  );

  /** The file shown in the title bar: the one being read — it follows the
   * scrolling — falling back to the cursor's chapter before anything is read. */
  currentFilename = $derived(
    (this.chapters.find((c) => c.id === this.readingChapterId) ?? this.chapters.find((c) => c.id === this.currentChapterId))?.filename ??
      (this.project ? this.project.name : this.demo ? "02-la-traversee.md" : "")
  );

  /** Signs (spaces included) of every chapter that is loaded. */
  signCount = $derived(this.chapters.reduce((total, c) => total + this.signsOfChapter(c), 0));
  /** The chapters that a part groups: the files after it, up to the next part (a raw text, an unnumbered chapter and a text without scenes are in it too). */
  private chaptersOfPart(part: Chapter): Chapter[] {
    const at = this.chapters.indexOf(part);
    if (at < 0) return [];
    const rest = this.chapters.slice(at + 1);
    const next = rest.findIndex((c) => c.part);
    return next < 0 ? rest : rest.slice(0, next);
  }
  /** The signs of a part: its title and everything it groups, up to the next part (B62). */
  signsOfPart(part: Chapter): number {
    return this.signsOfChapter(part) + this.chaptersOfPart(part).reduce((n, c) => n + this.signsOfChapter(c), 0);
  }
  /** The words of a part: the same text as its signs. */
  wordsOfPart(part: Chapter): number {
    return wordsIn(this.titleOf(part)) + this.chaptersOfPart(part).reduce((n, c) => n + wordsOf(c), 0);
  }
  /** The title of a part counts, like the text (B62), while the titles of the parts are shown: it is on the page. */
  titleOf(c: Pick<Chapter, "part" | "name">): string {
    return c.part && this.partTitles ? c.name.trim() : "";
  }

  /** Words of every chapter that is loaded (counted only when it is asked for: the status bar and the chapters read it when the option is on). */
  wordCount = $derived.by(() => this.chapters.reduce((total, c) => total + wordsOf(c) + wordsIn(this.titleOf(c)), 0));

  /** The signs of a scene, the digits of its footnote numbers included (they depend on the calls before it in the novel). */
  signsOfScene(s: Scene): number {
    return signsOfScene(s, this.noteBases.get(s.id) ?? 0);
  }

  /** The signs of a chapter, the digits of its footnote numbers included (they depend on the calls before it). */
  signsOfChapter(c: Pick<Chapter, "scenes" | "part" | "name">): number {
    return signsOf(c, this.noteBases.get(c.scenes[0]?.id) ?? 0) + this.titleOf(c).length;
  }

  /** For each scene, how many footnote calls come before it in the novel: the number of its first call is this plus one. */
  noteBases = $derived.by(() => {
    const bases = new Map<string, number>();
    let n = 0;
    for (const c of this.chapters) {
      for (const s of c.scenes) {
        bases.set(s.id, n);
        if (!isAsterism(s)) n += countCalls(s.paragraphs);
      }
    }
    return bases;
  });

  selectedId = $state<string | null>(null);
  clipboard = $state<ClipboardEntry | null>(null);

  dragKind = $state<"chapter" | "scene" | null>(null);
  dragId = $state<string | null>(null);

  // ---- derived lookups ----
  chapterOf(sceneId: string): Chapter | undefined {
    return this.chapters.find((c) => c.scenes.some((s) => s.id === sceneId));
  }
  chapterIndex(chapterId: string): number {
    return this.chapters.findIndex((c) => c.id === chapterId);
  }
  /** The number of a chapter: its place among the chapters (a raw text between chapters is not one, and neither is an unnumbered chapter). */
  chapterNumber(chapterId: string): number {
    const at = this.chapterIndex(chapterId);
    return this.chapters.slice(0, at + 1).filter((c) => !c.raw && !c.unnumbered && !c.part).length;
  }
  /** The number of a part: its place among the parts. */
  partNumber(chapterId: string): number {
    const at = this.chapterIndex(chapterId);
    return this.chapters.slice(0, at + 1).filter((c) => c.part).length;
  }
  /** "Partie" or "Part": the word of a part follows the language of the text. */
  get partWord(): string {
    return partWord(this.language);
  }
  /** What names a scene in a message: its title, or the first words of a raw text (it has no title). */
  sceneLabel(sceneId: string): string {
    const s = this.findScene(sceneId);
    if (!s) return "";
    if (s.kind === "body") return this.chapterOf(sceneId)?.name ?? ""; // a text without scenes: its title is the one of its chapter
    if (isEpigraph(s)) return excerpt(s.paragraphs) || t("Epigraph");
    return s.kind === "raw" ? excerpt(s.paragraphs) || t("Raw text") : s.title;
  }
  sceneNumber(sceneId: string): number {
    let n = 0;
    for (const c of this.chapters) {
      for (const s of c.scenes) {
        if (!isScene(s)) continue;
        n++;
        if (s.id === sceneId) return n;
      }
    }
    return 0;
  }
  /** What names a chapter: its number and its title — or the number alone when titles are hidden. */
  chapterTitle(c: Chapter): string {
    if (c.raw) return excerpt(c.scenes[0]?.paragraphs ?? []) || (c.scenes[0] && isEpigraph(c.scenes[0]) ? t("Epigraph") : t("Raw text")); // it has no title: its first words
    if (c.part) return partHeading(this.partWord, this.partNumber(c.id), this.partTitles ? c.name : ""); // "Partie 2 – Titre", or "Partie 2"
    if (c.unnumbered) return c.name; // an unnumbered chapter: its title, always, and no number
    return this.chapterTitles ? this.chapterPrefix(c.id) + c.name : this.chapterLabel(c.id);
  }
  chapterPrefix(chapterId: string): string {
    if (this.chapters.find((c) => c.id === chapterId)?.part) return `${this.partWord} ${this.partNumber(chapterId)} – `;
    if (this.chapters.find((c) => c.id === chapterId)?.unnumbered) return "";
    return prefixFor(this.numbering.chapter, this.chapterNumber(chapterId));
  }
  /** The number alone ("Chapitre 3"): the prefix without its separator, or a plain label if numbering is off. */
  chapterLabel(chapterId: string): string {
    const free = this.chapters.find((c) => c.id === chapterId);
    if (free?.part) return `${this.partWord} ${this.partNumber(chapterId)}`;
    if (free?.unnumbered) return free.name;
    return bareLabel(this.chapterPrefix(chapterId), this.chapterNumber(chapterId), chapterWord(this.language));
  }
  isUnloaded(chapterId: string): boolean {
    return this.chapters.find((c) => c.id === chapterId)?.unloaded ?? false;
  }

  /** Set by the save module: called after every edit of a real project. */
  onChange: (() => void) | null = null;

  // ---- editing (phase 3) ----
  /** Records an edit: the chapter must be written, and the save module is told. */
  touch(chapterId: string) {
    if (!this.project) return; // the demo data has nowhere to be saved
    const c = this.chapters.find((c) => c.id === chapterId);
    if (!c) return;
    c.dirty = true;
    c.version = (c.version ?? 0) + 1;
    this.onChange?.();
  }
  setSceneBlocks(sceneId: string, blocks: string[]) {
    const owner = this.chapterOf(sceneId);
    const scene = owner?.scenes.find((s) => s.id === sceneId);
    if (!owner || !scene) return;
    scene.paragraphs = tidyEmpties(blocks); // (a text from outside the editor may carry empty paragraphs at its ends)
    // a new call gets its (empty) note; a note whose call is gone goes with it. Its text is kept for this session, so that an undo that brings the
    // call back brings the note back too.
    const before = scene.notes ?? [];
    const notes = withNotesForCalls(scene.paragraphs, before, false);
    const kept = new Set(notes.map((n) => n.label));
    for (const n of before) if (!kept.has(n.label) && hasText(n)) this.strayNotes.set(sceneId + "\0" + n.label, n);
    scene.notes = notes.map((n) => {
      const key = sceneId + "\0" + n.label;
      const stray = this.strayNotes.get(key);
      if (!stray || hasText(n)) return n;
      this.strayNotes.delete(key);
      return { ...stray, rev: (stray.rev ?? 0) + 1 };
    });
    this.touch(owner.id);
  }
  /** The notes whose call was taken out of the text (by typing), by scene and label: they come back with the call (undo), and are forgotten with the session. */
  private strayNotes = new Map<string, Note>();
  /** The text of one note was edited (the pane of the notes). */
  setNoteText(sceneId: string, label: string, paragraphs: string[]) {
    const owner = this.chapterOf(sceneId);
    const scene = owner?.scenes.find((s) => s.id === sceneId);
    const note = scene?.notes?.find((n) => n.label === label);
    if (!owner || !note) return;
    note.paragraphs = paragraphs;
    this.touch(owner.id);
  }
  /** The text of a note is replaced from outside its editor (search and replace): the pane starts again from it. */
  replaceNoteText(sceneId: string, label: string, paragraphs: string[]) {
    const note = this.findScene(sceneId)?.notes?.find((n) => n.label === label);
    if (!note) return;
    this.setNoteText(sceneId, label, paragraphs);
    note.rev = (note.rev ?? 0) + 1;
  }
  /** A note is deleted (its call is taken out of the text by the caller). */
  deleteNote(sceneId: string, label: string) {
    const owner = this.chapterOf(sceneId);
    const scene = owner?.scenes.find((s) => s.id === sceneId);
    if (!owner || !scene?.notes) return;
    scene.notes = scene.notes.filter((n) => n.label !== label);
    this.touch(owner.id);
  }
  /** The text of a scene is replaced from outside its editor (search and replace, a proposal accepted): the editor starts again from it. */
  replaceSceneBlocks(sceneId: string, blocks: string[]) {
    const scene = this.findScene(sceneId);
    if (!scene) return;
    this.setSceneBlocks(sceneId, blocks);
    scene.rev = (scene.rev ?? 0) + 1;
  }
  setSceneTitle(sceneId: string, title: string) {
    const owner = this.chapterOf(sceneId);
    const scene = owner?.scenes.find((s) => s.id === sceneId);
    if (!owner || !scene || scene.title === title) return;
    const settle = this.titleHook?.("scene", sceneId, scene.title, title);
    scene.title = title;
    settle?.();
    this.touch(owner.id);
  }
  setChapterName(chapterId: string, name: string) {
    const c = this.chapters.find((c) => c.id === chapterId);
    if (!c || c.name === name) return;
    const settle = this.titleHook?.("chapter", chapterId, c.name, name);
    c.name = name;
    settle?.();
    this.touch(chapterId);
  }
  /** Number of the first scene of a chapter: scenes are counted over the whole novel. */
  firstSceneNumber(chapterId: string): number {
    let n = 1;
    for (const c of this.chapters) {
      if (c.id === chapterId) break;
      n += countScenes(c.scenes);
    }
    return n;
  }
  get dirtyChapters(): Chapter[] {
    return this.chapters.filter((c) => c.dirty);
  }
  /** Replaces a chapter's content with what the file now holds (external change). */
  replaceChapterContent(chapterId: string, name: string, scenes: Scene[], text: string, raw = false, unnumbered = false, sceneless = false, part = false) {
    const c = this.chapters.find((c) => c.id === chapterId);
    if (!c) return;
    c.name = name;
    c.raw = raw || undefined;
    c.unnumbered = unnumbered || undefined;
    c.sceneless = sceneless || undefined;
    c.part = part || undefined;
    c.scenes = scenes;
    c.savedText = text;
    c.dirty = false;
    c.rev = (c.rev ?? 0) + 1;
  }

  // ---- real project ----
  /** The sample chapters of the mockups, for developing the interface in a plain browser. */
  loadDemo() {
    this.reset();
    this.demo = true;
    this.chapters = initialChapters();
    this.currentChapterId = "c2";
    this.currentSceneId = "s4";
  }

  /** Back to the empty editor: no project, nothing in the navigation or the paper. */
  reset() {
    this.project = null;
    this.demo = false;
    this.projectTitle = "";
    this.chapterTitles = true;
    this.partTitles = true;
    this.noChapters = false;
    this.chapterCounter = false;
    this.partCounter = false;
    this.sceneCounter = false;
    this.countSigns = true;
    this.countWords = false;
    this.language = "fr";
    this.spellcheck = true;
    this.frenchTypography = true;
    this.metaSavedText = null;
    this.metaDirty = false;
    this.chapters = [];
    this.currentChapterId = "";
    this.currentSceneId = "";
    this.selectedId = null;
    this.clipboard = null;
    this.readingId = null;
    this.readingPinned = false;
    this.readingTintedId = null;
    this.navigating = false;
    this.endDrag();
  }

  /** Replaces what is open (nothing, or the demo data) with a project read from disk. Selection and the
   * current position survive a reload (external change) when they still exist. */
  loadProject(meta: ProjectMeta, chapters: Chapter[], numbering: Numbering, settings = { title: "", chapterTitles: true, noChapters: false }, metaText: string | null = null) {
    const sameProject = this.project?.path === meta.path;
    // ids belong to one load: a place is found again by its file and the scene's rank in it
    const place = (id: string) => {
      const chapter = this.chapters.find((c) => c.id === id);
      if (chapter) return { file: chapter.filename, index: -1 };
      const owner = this.chapterOf(id);
      return owner ? { file: owner.filename, index: owner.scenes.findIndex((s) => s.id === id) } : null;
    };
    const find = (at: { file?: string; index: number } | null): string | null => {
      const c = at && chapters.find((c) => c.filename === at.file);
      return c ? (at.index < 0 ? c.id : (c.scenes[at.index]?.id ?? null)) : null;
    };
    const was = sameProject
      ? { chapter: place(this.currentChapterId), scene: place(this.currentSceneId), selected: this.selectedId ? place(this.selectedId) : null }
      : null;
    const keepChapter = was && find(was.chapter);
    const keepScene = was && find(was.scene);
    const keepSelection = was && find(was.selected);
    this.project = meta;
    this.demo = false;
    this.numbering = numbering;
    this.applyMeta(settings, metaText);
    this.chapters = chapters;
    const first = chapters.find((c) => !c.unloaded) ?? chapters[0];
    const kept = chapters.find((c) => c.id === keepChapter && !c.unloaded);
    this.currentChapterId = kept?.id ?? first?.id ?? "";
    const current = chapters.find((c) => c.id === this.currentChapterId);
    this.currentSceneId = (kept && keepScene) || (current?.scenes[0]?.id ?? "");
    this.selectedId = keepSelection || null;
    this.clipboard = null;
    this.endDrag();
    this.mountAround(this.currentChapterId);
  }

  /** The text cursor is in this scene: it becomes the current one (and its chapter). */
  setCurrentScene(sceneId: string) {
    const owner = this.chapterOf(sceneId);
    if (!owner) return;
    this.currentChapterId = owner.id;
    this.currentSceneId = sceneId;
  }
  /** The text cursor is in a chapter title. */
  setCurrentChapter(chapterId: string) {
    const c = this.chapters.find((c) => c.id === chapterId);
    if (!c || c.unloaded) return;
    this.currentChapterId = c.id;
    this.currentSceneId = c.scenes[0]?.id ?? "";
  }

  /** Mounts the chapter and its neighbours in the paper, and unmounts the
   * chapters that are far from it (see KEEP_RADIUS). */
  mountAround(chapterId: string) {
    const idx = this.chapterIndex(chapterId);
    this.chapters.forEach((c, i) => {
      const distance = Math.abs(i - idx);
      c.mounted = !c.unloaded && (distance <= MOUNT_RADIUS || (c.mounted && distance <= KEEP_RADIUS));
    });
  }

  /** Mounts the next chapter after the last mounted one (scrolling forward). */
  mountNext(): boolean {
    let last = -1;
    this.chapters.forEach((c, i) => {
      if (c.mounted) last = i;
    });
    const next = this.chapters.findIndex((c, i) => i > last && !c.unloaded);
    if (next === -1) return false;
    this.chapters[next].mounted = true;
    return true;
  }

  /** Mounts the nearest chapter before the first mounted one (scrolling back). */
  mountPrevious(): boolean {
    const first = this.chapters.findIndex((c) => c.mounted);
    for (let i = first - 1; i >= 0; i--) {
      if (!this.chapters[i].unloaded) {
        this.chapters[i].mounted = true;
        return true;
      }
    }
    return false;
  }

  get hasUnmountedBefore(): boolean {
    const first = this.chapters.findIndex((c) => c.mounted);
    return first > 0 && this.chapters.some((c, i) => i < first && !c.unloaded);
  }

  get hasUnmountedAfter(): boolean {
    let last = -1;
    this.chapters.forEach((c, i) => {
      if (c.mounted) last = i;
    });
    return this.chapters.some((c, i) => i > last && !c.unloaded);
  }

  /** A click in the navigation takes the paper to that chapter or scene
   * (GUIDE.md, B1). Returns the element id to scroll to, or null if the
   * chapter is not available. */
  goTo(id: string): string | null {
    const chapter = this.chapters.find((c) => c.id === id);
    if (chapter) {
      if (chapter.unloaded) return null;
      this.currentChapterId = chapter.id;
      this.currentSceneId = chapter.scenes[0]?.id ?? "";
      this.mountAround(chapter.id);
      return chapter.raw && chapter.scenes[0] ? "sc-" + chapter.scenes[0].id : "ch-" + chapter.id; // a raw text has no title to go to
    
    }
    const owner = this.chapterOf(id);
    if (!owner) return null;
    this.currentChapterId = owner.id;
    this.currentSceneId = id;
    this.mountAround(owner.id);
    if (this.findScene(id)?.kind === "body") return "ch-" + owner.id; // (a text without scenes: its one block of text has no title of its own)
    return "sc-" + id;
  }

  // ---- selection ----
  select(id: string) {
    this.selectedId = id;
  }

  // ---- copy / cut (the paste is a structure operation: project/structure.ts) ----
  /** Puts a chapter or a scene on the clipboard. A cut one stays where it is,
   * dimmed, until it is pasted (GUIDE.md, B4). Returns "unloaded" for a chapter
   * that cannot be read. */
  setClipboard(cut: boolean, kind: "chapter" | "scene", id: string): "unloaded" | undefined {
    if (kind === "chapter" && this.chapters.find((c) => c.id === id)?.unloaded) return "unloaded";
    this.clipboard = { cut, kind, id };
  }

  findScene(id: string): Scene | undefined {
    for (const c of this.chapters) {
      const s = c.scenes.find((s) => s.id === id);
      if (s) return s;
    }
    return undefined;
  }

  // ---- drag and drop ----
  startDrag(kind: "chapter" | "scene", id: string) {
    this.dragKind = kind;
    this.dragId = id;
  }
  endDrag() {
    this.dragKind = null;
    this.dragId = null;
  }

  /** Puts the document into the shape a structure plan describes (after the
   * disk has taken it): chapter order, scenes, file names, what was written. */
  commitStructure(entries: PlannedEntry[], removedIds: string[]) {
    for (const { chapter, scenes, raw, unnumbered, sceneless, part, name, filename, written } of entries) {
      if (chapter.scenes !== scenes) chapter.scenes = scenes;
      if (raw !== undefined && !!chapter.raw !== raw) chapter.raw = raw || undefined;
      if (unnumbered !== undefined && !!chapter.unnumbered !== unnumbered) chapter.unnumbered = unnumbered || undefined;
      if (sceneless !== undefined && !!chapter.sceneless !== sceneless) chapter.sceneless = sceneless || undefined;
      if (part !== undefined && !!chapter.part !== part) chapter.part = part || undefined;
      if (name !== undefined && chapter.name !== name) chapter.name = name;
      if (filename && chapter.filename !== filename) chapter.filename = filename;
      if (written) {
        chapter.savedText = written.text;
        // typing that happened while the files were being written stays unsaved
        if ((chapter.version ?? 0) === written.version) chapter.dirty = false;
      }
    }
    // a chapter created here joins the paper when a neighbour is in it (the paper
    // shows a run of chapters; a hole would never fill)
    entries.forEach((e, i) => {
      if (!this.chapters.includes(e.chapter)) e.chapter.mounted = !!(entries[i - 1]?.chapter.mounted || entries[i + 1]?.chapter.mounted);
    });
    this.chapters = entries.map((e) => e.chapter);
    if (this.selectedId && removedIds.includes(this.selectedId)) this.selectedId = null;
    if (this.clipboard && removedIds.includes(this.clipboard.id)) this.clipboard = null;
  }
}

export const doc = new DocumentStore();
