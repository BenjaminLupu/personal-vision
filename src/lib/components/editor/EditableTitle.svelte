<script lang="ts">
  import { t } from "$lib/i18n";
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
    readonly = false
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
  } = $props();

  let el: HTMLSpanElement | undefined = $state();

  // Only write into the element when the value changed from outside (reload,
  // rename elsewhere): while typing the text is already there, and rewriting
  // it would throw the caret back to the start.
  $effect(() => {
    if (el && el.textContent !== value) el.textContent = value;
  });

  const oneLine = (s: string) => s.replace(/\s*\n\s*/g, " ");
</script>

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
  onfocus={() => onfocus?.()}
  oninput={() => onchange(oneLine(el?.textContent ?? ""))}
  onkeydown={(e) => {
    if (e.key === "Enter") {
      e.preventDefault();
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
></span>

<style>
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
