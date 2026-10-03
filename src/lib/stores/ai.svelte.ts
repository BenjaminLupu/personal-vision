// The AI assistant (GUIDE.md, E): whether it is switched on (a key is in the OS keychain), the model and
// effort chosen, the scope of the request, and the conversation. The conversation lives for the session
// only. In this version the assistant suggests, it does not change the text.
import { doc } from "./document.svelte";
import { activeEditor } from "./activeEditor.svelte";
import * as api from "$lib/ai/api";
import { inTauri } from "$lib/project/api";
import { contextFor, historyTurn, systemPrompt, userTurn, type NovelView, type Scope } from "$lib/ai/context";
import { DEFAULT_MODEL, effortFor, offeredModels, specOf, type Effort } from "$lib/ai/models";

export type Turn =
  | { role: "user"; text: string; label: string | null }
  | { role: "assistant"; text: string; usage: { input: number; output: number } | null; stop: string | null; error: string | null };

const MAX_TOKENS = 16000;

function remembered(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function remember(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* kept for this session only */
  }
}

function describe(e: unknown): string {
  return e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e);
}

class AiStore {
  /** A key is in the keychain: the assistant is switched on. */
  enabled = $state(false);
  checked = $state(false); // the keychain has been asked once
  activating = $state(false);
  activationError = $state("");

  /** The ids the API listed for this key (null: not asked yet, or it could not be). */
  listed = $state<string[] | null>(null);
  models = $derived(offeredModels(this.listed));
  model = $state(remembered("pv-ai-model") ?? DEFAULT_MODEL);
  private wantedEffort = $state<Effort | null>((remembered("pv-ai-effort") as Effort | null) ?? null);
  effort = $derived(effortFor(this.model, this.wantedEffort));

  scope = $state<Scope>("scene");
  thread = $state<Turn[]>([]);
  sending = $state(false);

  /** Choosing "roman" is confirmed once, then remembered on this device. */
  novelConfirmed = $state(remembered("pv-ai-novel-ok") === "1");
  /** What the whole novel would cost to send, as the API counts it (null: not counted). */
  novelTokens = $state<number | null>(null);
  novelCounting = $state(false);

  async refresh() {
    try {
      this.enabled = inTauri() ? await api.hasKey() : false;
    } catch {
      this.enabled = false;
    }
    this.checked = true;
    if (this.enabled) void this.loadModels();
  }

  /** Stores the key, then checks it by asking for the models: a wrong key is removed again. */
  async activate(key: string) {
    this.activating = true;
    this.activationError = "";
    try {
      await api.setKey(key);
      const models = await api.listModels();
      this.listed = models.map((m) => m.id);
      this.enabled = true;
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code !== "network" && code !== "api-5xx") await api.deleteKey().catch(() => {});
      this.activationError = describe(e);
      this.enabled = false;
    } finally {
      this.activating = false;
    }
  }

  async deactivate() {
    await api.deleteKey();
    this.enabled = false;
    this.thread = [];
    this.listed = null;
  }

  async loadModels() {
    try {
      this.listed = (await api.listModels()).map((m) => m.id);
    } catch {
      /* offline: the known models stay offered */
    }
    if (!this.models.some((m) => m.id === this.model)) this.model = this.models[0]?.id ?? DEFAULT_MODEL;
  }

  chooseModel(id: string) {
    this.model = id;
    remember("pv-ai-model", id);
  }
  chooseEffort(level: Effort) {
    this.wantedEffort = level;
    remember("pv-ai-effort", level);
  }
  confirmNovel() {
    this.novelConfirmed = true;
    remember("pv-ai-novel-ok", "1");
  }

  private view(): NovelView {
    return {
      projectTitle: doc.projectTitle,
      chapters: doc.chapters,
      currentChapterId: doc.currentChapterId,
      currentSceneId: doc.currentSceneId,
      showChapterTitles: doc.chapterTitles,
      noChapters: doc.hideChapters
    };
  }

  /** The text that would go with a request for the scope now chosen (null: nothing to send). */
  context(scope: Scope = this.scope) {
    return contextFor(scope, this.view(), activeEditor.selectedText);
  }

  /** The tokens the whole novel would take, counted by the API without running anything. */
  async estimateNovel() {
    const context = this.context("novel");
    this.novelTokens = null;
    if (!context || !this.enabled) return;
    this.novelCounting = true;
    try {
      this.novelTokens = await api.countTokens(this.model, systemPrompt(doc.projectTitle), [{ role: "user", content: userTurn("…", context) }]);
    } catch {
      this.novelTokens = null;
    } finally {
      this.novelCounting = false;
    }
  }

  /** The conversation as the API takes it: earlier requests without their text, the latest one with it. */
  private wire(request: string, context: { text: string; label: string } | null): api.WireMessage[] {
    const messages: api.WireMessage[] = [];
    for (let i = 0; i < this.thread.length; i += 2) {
      const ask = this.thread[i];
      const answer = this.thread[i + 1];
      if (ask?.role !== "user" || answer?.role !== "assistant" || answer.error || !answer.text) continue; // a failed exchange is left out
      messages.push({ role: "user", content: historyTurn(ask.text, ask.label ? { label: ask.label } : null) });
      messages.push({ role: "assistant", content: answer.text });
    }
    messages.push({ role: "user", content: userTurn(request, context) });
    return messages;
  }

  async send(request: string) {
    const text = request.trim();
    if (!text || this.sending || !this.enabled) return;
    const context = this.context();
    const messages = this.wire(text, context);
    this.thread.push({ role: "user", text, label: context?.label ?? null });
    this.thread.push({ role: "assistant", text: "", usage: null, stop: null, error: null });
    const answer = this.thread[this.thread.length - 1] as Extract<Turn, { role: "assistant" }>;
    this.sending = true;
    try {
      await api.chat(
        { model: this.model, maxTokens: MAX_TOKENS, system: systemPrompt(doc.projectTitle), messages, effort: this.effort },
        (e) => {
          if (e.event === "text") answer.text += e.data.text;
          else if (e.event === "usage") answer.usage = { input: e.data.input, output: e.data.output };
          else if (e.event === "done") answer.stop = e.data.stop;
          else if (e.event === "error") answer.error = e.data.message;
        }
      );
    } catch (e) {
      answer.error = describe(e);
      if ((e as { code?: string })?.code === "api-401") this.enabled = false; // the key is refused: ask for it again
    } finally {
      this.sending = false;
    }
  }

  async cancel() {
    await api.cancelChat().catch(() => {});
  }

  get modelLabel(): string {
    return specOf(this.model)?.label ?? this.model;
  }
}

export const ai = new AiStore();
