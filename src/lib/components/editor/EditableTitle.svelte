<script lang="ts">
  import { t } from "$lib/i18n";
  import Icon from "$lib/components/Icon.svelte";
  import { comments } from "$lib/stores/comments.svelte";
  import { commentsPanel } from "$lib/stores/commentsPanel.svelte";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { setTitleRanges, rangeIn, offsetOf, type TitleRanges } from "$lib/editor/titleHighlights";
  import type { TitleKind } from "$lib/comments/anchor";
  import { typedEdit, ligatureEdit, ellipsisEdit, absorbsSpace, isDelimiter } from "$lib/editor/accents";
  import { APOSTROPHE, typedApostrophe } from "$lib/typography/apostrophe";
  // A chapter or scene title: one line of plain text, edited in place. Empty
  // means "…", the default title (GUIDE.md, decision 84). Enter ends the edit
  // and calls `onenter`, which takes the cursor on into the text below.
  let {
    value,
    onchange,
    onfocus,
    onenter,
    placeholder,
    allowEmpty = false,
    readonly = false,
    kind,
    sceneId
  }: {
    value: string;
    onchange: (value: string) => void;
    onfocus?: () => void;
    onenter?: () => void;
    /** Shown, faint, while the title is empty. */
    placeholder?: string;
    /** An empty title stays empty instead of becoming "…" (the title of the project is optional). */
    allowEmpty?: boolean;
    /** Claude is working on the text: the title can be read, not typed in. */
    readonly?: boolean;
    /** Which title it is, and the scene it belongs to: the comments on it are then shown on it. */
    kind?: TitleKind;
    sceneId?: string;
  } = $props();

  let el: HTMLSpanElement | undefined = $state();

  // The comments on this title: its words are underlined, a click on them goes to the comment, and what is selected here is what
  // "Comment the selection" is about. `sceneId` is the scene of the title (the first one of the chapter, or of the novel).
  const marks = $derived(
    kind && sceneId
      ? comments
          .titleMarks(kind, sceneId)
          .filter((m) => !m.done || commentsPanel.showClosed) // (a closed comment is hidden unless the switch of the tab is on)
          .map((m) => (m.end === m.start ? { ...m, end: value.length, whole: true } : { ...m, whole: false }))
      : []
  );

  // Only write into the element when the value changed from outside (reload,
  // rename elsewhere): while typing the text is already there, and rewriting
  // it would throw the caret back to the start.
  $effect(() => {
    if (el && el.textContent !== value) el.textContent = value;
  });

  // the words of the comments, underlined (after the text above: the ranges are made of its nodes)
  $effect(() => {
    const e = el;
    if (!e || !marks.length) return;
    void value;
    const ranges: TitleRanges = { on: [], done: [], current: [], hot: [] };
    for (const m of marks) {
      const range = rangeIn(e, m.start, m.end);
      if (!range) continue;
      (m.done ? ranges.done : ranges.on).push(range);
      if (m.id === commentsPanel.current) ranges.current.push(range);
      if (m.id === commentsPanel.hot) ranges.hot.push(range);
    }
    setTitleRanges(e, ranges);
    return () => setTitleRanges(e, null);
  });

  // The bubbles: one per comment, right after its words (or after the title, for a comment on all of it). A title is a plain field
  // that cannot hold them, so they float above it, placed from where the words end; the ones that end at the same place are side by side.
  let layout = $state(0);
  let spots = $state<{ id: string; left: number; top: number; done: boolean }[]>([]);
  $effect(() => {
    const e = el;
    const host = e?.offsetParent as HTMLElement | null | undefined;
    if (!e || !host) return;
    const watcher = new ResizeObserver(() => layout++);
    watcher.observe(host);
    return () => watcher.disconnect();
  });
  $effect(() => {
    const e = el;
    const host = e?.offsetParent as HTMLElement | null | undefined;
    void value;
    void layout;
    if (!e || !host || !marks.length) {
      spots = [];
      return;
    }
    const box = host.getBoundingClientRect();
    const taken: { left: number; top: number; n: number }[] = [];
    const out: typeof spots = [];
    for (const m of [...marks].sort((x, y) => x.end - y.end)) {
      const range = m.end > 0 ? rangeIn(e, Math.max(0, m.end - 1), m.end) : null;
      const rect = range?.getClientRects()[0] ?? range?.getBoundingClientRect();
      if (!rect || (!rect.width && !rect.height)) continue;
      const left = rect.right - box.left - host.clientLeft;
      const top = rect.top - box.top - host.clientTop;
      const same = taken.find((s) => Math.abs(s.left - left) < 2 && Math.abs(s.top - top) < 2);
      if (same) same.n++;
      else taken.push({ left, top, n: 1 });
      out.push({ id: m.id, left: left + ((same ? same.n : 1) - 1) * 13, top, done: m.done });
    }
    spots = out;
  });

  /** The offsets of the selection in the title (null when the selection is not in it). */
  function selected(): { start: number; end: number } | null {
    const sel = window.getSelection();
    if (!el || !sel || !sel.anchorNode || !sel.focusNode || !el.contains(sel.anchorNode) || !el.contains(sel.focusNode)) return null;
    const a = offsetOf(el, sel.anchorNode, sel.anchorOffset);
    const b = offsetOf(el, sel.focusNode, sel.focusOffset);
    return { start: Math.min(a, b), end: Math.max(a, b) };
  }
  function report() {
    const at = selected();
    if (kind && sceneId && at) activeEditor.focusTitle(kind, sceneId, at.start, at.end);
  }
  /** The comment on the words at this offset: the narrowest one. */
  function commentAt(offset: number) {
    const hits = marks.filter((m) => m.start <= offset && offset <= m.end).sort((x, y) => x.end - x.start - (y.end - y.start));
    return hits[0];
  }

  const oneLine = (s: string) => s.replace(/\s*\n\s*/g, " ");

  /** Writes `text` in place of the characters `start` to `end` of the title, as typing would (the browser's own undo gives them back). */
  function replaceRange(start: number, end: number, text: string): boolean {
    const range = el && rangeIn(el, start, end);
    const sel = window.getSelection();
    if (!range || !sel) return false;
    sel.removeAllRanges();
    sel.addRange(range);
    return document.execCommand("insertText", false, text);
  }
  /** The letters that a keyboard hardly gives (see `accents.ts`): "é*" gives "É", "oe*" gives "œ", "coeur " gives "cœur ". */
  function accents(e: InputEvent) {
    if (e.inputType !== "insertText" || !e.data || !el) return;
    const at = selected();
    if (!at || at.start !== at.end) return;
    const before = (el.textContent ?? "").slice(0, at.start);
    if (e.data === "*" || e.data === '"') {
      const edit = typedEdit(before, e.data);
      if (!edit) return;
      e.preventDefault();
      replaceRange(edit.from, at.start, edit.text);
    } else if (absorbsSpace(before, e.data)) {
      e.preventDefault(); // (no second space after the one of a guillemet or of a dash of dialogue)
    } else if (e.data === "." && ellipsisEdit(before + ".")) {
      // the third dot goes in, then the three dots become one character (two steps, so that undoing gives the dots back)
      e.preventDefault();
      replaceRange(at.start, at.start, ".");
      replaceRange(at.start - 2, at.start + 1, "…");
    } else if (e.data === "'" && typedApostrophe(before)) {
      // the typographic apostrophe (two steps, so that undoing gives back the one typed; the ligature of the word before it, if it takes one)
      e.preventDefault();
      const lig = ligatureEdit(before);
      if (lig) {
        replaceRange(lig.from, at.start, lig.text + before.slice(lig.to) + APOSTROPHE);
      } else {
        replaceRange(at.start, at.start, "'");
        replaceRange(at.start, at.start + 1, APOSTROPHE);
      }
    } else if (isDelimiter(e.data)) {
      const edit = ligatureEdit(before);
      if (!edit) return;
      e.preventDefault();
      replaceRange(edit.from, at.start, edit.text + before.slice(edit.to) + e.data);
    }
  }
  /** The word before the cursor when the title ends. */
  function finishWord() {
    const at = selected();
    const before = (el?.textContent ?? "").slice(0, at?.start ?? 0);
    const edit = at && at.start === at.end ? ligatureEdit(before) : null;
    if (at && edit) replaceRange(edit.from, at.start, edit.text + before.slice(edit.to));
  }
</script>

<svelte:document onselectionchange={() => document.activeElement === el && report()} />

<span
  bind:this={el}
  class="title-text"
  contenteditable={readonly ? "false" : "plaintext-only"}
  role="textbox"
  aria-readonly={readonly}
  tabindex="0"
  aria-label={t("Title")}
  data-placeholder={placeholder}
  spellcheck="false"
  onfocus={() => {
    if (kind && sceneId) activeEditor.focusTitle(kind, sceneId, 0, 0);
    report();
    onfocus?.();
  }}
  onclick={() => {
    const at = selected();
    const hit = at && at.start === at.end ? commentAt(at.start) : undefined;
    if (!hit) return;
    // (a click on words opens the comment; a click in a title that is commented as a whole only selects it: it is to put the cursor there)
    if (hit.whole) commentsPanel.select(hit.id);
    else commentsPanel.reveal(hit.id);
  }}
  onmousemove={(e) => {
    if (!marks.length || !el) return;
    const caret = document.caretRangeFromPoint?.(e.clientX, e.clientY);
    commentsPanel.hot = commentsPanel.over = caret && el.contains(caret.startContainer) ? (commentAt(offsetOf(el, caret.startContainer, caret.startOffset))?.id ?? null) : null;
  }}
  onmouseleave={() => {
    if (marks.length) commentsPanel.hot = commentsPanel.over = null;
  }}
  onbeforeinput={accents}
  oninput={() => onchange(oneLine(el?.textContent ?? ""))}
  onkeydown={(e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      finishWord();
      el?.blur();
      onenter?.();
    }
  }}
  onblur={() => {
    if (allowEmpty) {
      if (!(el?.textContent ?? "").trim() && el) el.textContent = ""; // no stray blank
    } else if (!(el?.textContent ?? "").trim()) {
      onchange("…");
      if (el) el.textContent = "…";
    }
  }}
></span>{#each spots as s (s.id)}<button
    type="button"
    class="cmt-bubble"
    data-comment={s.id}
    class:done={s.done}
    class:hot={commentsPanel.over === s.id}
    class:current={commentsPanel.current === s.id && commentsPanel.tabShown}
    style="left:{s.left}px; top:{s.top}px"
    aria-label={t("Go to this passage")}
    onmouseenter={() => (commentsPanel.hot = commentsPanel.over = s.id)}
    onmouseleave={() => (commentsPanel.hot = commentsPanel.over = null)}
    onclick={() => {
      commentsPanel.reveal(s.id);
    }}><Icon name="comment" size={14} /></button>{/each}

<style>
  /* the bubble of a comment on this title: right after its words, raised like an exponent, not filled (as in the text and in the
     navigation); placed from the title (the paper makes it the reference), the style of the title is not inherited. The round tint
     under the icon is the one of the call of a note: while the pointer is on the words, on the icon, or on the comment in the list. */
  .cmt-bubble {
    position: absolute;
    transform: translate(-2px, -50%);
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: transparent;
    line-height: 0;
    color: var(--warn);
    --attn: var(--warn);
    cursor: pointer;
    user-select: none;
  }
  /* the target of the tab of the comments: the ring of the signal of attention (app.css, lib/attention.ts) */
  .cmt-bubble:global(.attn) {
    animation: attn-ring 0.5s ease-out 1;
  }
  @media (prefers-reduced-motion: reduce) {
    .cmt-bubble:global(.attn) {
      animation: none;
      background: color-mix(in srgb, var(--attn) 28%, transparent);
    }
  }
  .cmt-bubble:hover,
  .cmt-bubble.hot,
  .cmt-bubble.current {
    background: color-mix(in srgb, var(--warn) var(--tint), transparent);
  }
  .cmt-bubble.done {
    color: var(--faint);
    --attn: var(--faint);
  }
  .cmt-bubble.done:hover,
  .cmt-bubble.done.hot,
  .cmt-bubble.done.current {
    background: color-mix(in srgb, var(--faint) var(--tint), transparent);
  }
  .title-text {
    outline: none;
    cursor: text;
    border-radius: 3px;
  }
  /* An empty inline element has no box, so no caret is drawn in it — nowhere to click, nothing to
     type into. While the title is empty it gets a small box of its own. The faint invitation (the
     project's title) floats over it, centred, instead of being content that would push the caret. */
  .title-text:empty {
    display: inline-block;
    position: relative;
    min-width: 2px;
    min-height: 1.2em;
    vertical-align: bottom;
  }
  .title-text:empty[data-placeholder]::before {
    content: attr(data-placeholder);
    position: absolute;
    left: 50%;
    top: 0;
    transform: translateX(-50%);
    white-space: nowrap;
    pointer-events: none;
    color: var(--faint);
    font-weight: 400;
  }
  .title-text:focus {
    box-shadow: 0 1px 0 0 var(--accent);
  }
</style>
