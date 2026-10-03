// What the assistant is shown of the novel for one request (GUIDE.md, E): the text of the scope chosen —
// the selection, the scene, the chapter or the whole novel — and what to tell it about that.
import { isAsterism } from "$lib/project/scenes";

export type Scope = "selection" | "scene" | "chapter" | "novel";

type SceneLike = { id: string; title: string; kind?: string; paragraphs: string[] };
type ChapterLike = { id: string; name: string; unloaded: boolean; scenes: SceneLike[] };

export type NovelView = {
  projectTitle: string;
  chapters: ChapterLike[];
  currentChapterId: string;
  currentSceneId: string;
  /** Titles of chapters are hidden or the novel has no chapters: they are not shown to the assistant either. */
  showChapterTitles: boolean;
  noChapters: boolean;
};

function sceneText(s: SceneLike): string {
  return isAsterism(s) ? "*" : `## ${s.title}\n\n${s.paragraphs.join("\n\n")}`.trimEnd();
}

function chapterText(c: ChapterLike, view: NovelView): string {
  const head = view.noChapters || !view.showChapterTitles ? "" : `# ${c.name}\n\n`;
  return head + c.scenes.map(sceneText).join("\n\n");
}

/** The text of a scope, and a short label for the answer ("la scène « Le port »"); null when there is nothing to send. */
export function contextFor(scope: Scope, view: NovelView, selection: string): { text: string; label: string } | null {
  if (scope === "selection") {
    const text = selection.trim();
    return text ? { text, label: "la sélection" } : null;
  }
  if (scope === "novel") {
    const parts = view.chapters.filter((c) => !c.unloaded).map((c) => chapterText(c, view));
    const text = (view.projectTitle ? `# ${view.projectTitle}\n\n` : "") + parts.join("\n\n---\n\n");
    return parts.length ? { text, label: "le roman" } : null;
  }
  const chapter = view.chapters.find((c) => c.id === view.currentChapterId);
  if (!chapter || chapter.unloaded) return null;
  if (scope === "chapter") return { text: chapterText(chapter, view), label: view.noChapters ? "le texte" : `le chapitre « ${chapter.name} »` };
  const scene = chapter.scenes.find((s) => s.id === view.currentSceneId);
  return scene && !isAsterism(scene) ? { text: sceneText(scene), label: `la scène « ${scene.title} »` } : null;
}

/** What the assistant is told about its job. In this version it only suggests: it cannot change the text. */
export function systemPrompt(projectTitle: string): string {
  return [
    "Tu es l'assistant d'écriture intégré à PersonalVision, un éditeur de romans. Tu aides un auteur ou une autrice qui écrit en français : relecture, reformulation, cohérence, style, questions sur son texte.",
    projectTitle ? `Le projet s'intitule « ${projectTitle} ».` : "",
    "Chaque demande de l'auteur est accompagnée du texte de la portée qu'il a choisie (sélection, scène, chapitre ou roman), entre balises <texte>. Ce texte est du Markdown : *italique*, **gras**, ## pour un titre de scène.",
    "Réponds en français, de façon claire et concise, sans flatterie. Quand tu proposes une réécriture, cite d'abord le passage concerné puis donne ta proposition.",
    "Tu ne peux pas modifier le texte toi-même : ne dis jamais que tu l'as modifié. Tes réponses sont des suggestions que l'auteur applique à sa guise."
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** The user turn that carries a request: the text of the scope, then what the author asked. */
export function userTurn(request: string, context: { text: string; label: string } | null): string {
  if (!context) return request;
  return `<texte portée="${context.label}">\n${context.text}\n</texte>\n\n${request}`;
}

/** An earlier request of the conversation, without the text that went with it (it would be sent again and again). */
export function historyTurn(request: string, context: { label: string } | null): string {
  return context ? `[Texte joint : ${context.label}]\n\n${request}` : request;
}
