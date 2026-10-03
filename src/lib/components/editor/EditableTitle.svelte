<script lang="ts">
  // A chapter or scene title: one line of plain text, edited in place. Empty
  // means "…", the default title (GUIDE.md, decision 84). Enter ends the edit
  // and calls `onenter`, which takes the cursor on into the text below.
  let {
    value,
    onchange,
    onfocus,
    onenter,
    placeholder,
    allowEmpty = false
  }: {
    value: string;
    onchange: (value: string) => void;
    onfocus?: () => void;
    onenter?: () => void;
    /** Shown, faint, while the title is empty. */
    placeholder?: string;
    /** An empty title stays empty instead of becoming "…" (the title of the project is optional). */
    allowEmpty?: boolean;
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
  contenteditable="plaintext-only"
  role="textbox"
  tabindex="0"
  aria-label="Titre"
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
  .title-text:empty::before {
    content: attr(data-placeholder);
    color: var(--faint);
    font-weight: 400;
  }
  .title-text:focus {
    box-shadow: 0 1px 0 0 var(--accent);
  }
</style>
