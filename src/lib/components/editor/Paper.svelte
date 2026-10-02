<script lang="ts">
  import Icon from "$lib/components/Icon.svelte";
  import { doc } from "$lib/stores/document.svelte";
  import { editorCursor } from "$lib/stores/editorCursor.svelte";
  import { contextMenu, type MenuEntry } from "$lib/stores/contextMenu.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import { parseInline } from "$lib/project/inline";

  // No real text selection to act on yet (static text, no ProseMirror — see
  // PLAN-DEV.md, phase 3), so these are placeholders, honestly labelled as such.
  const notYet = () => toast.show("Pas encore disponible dans cette phase.");
  function textMenu(e: MouseEvent) {
    e.preventDefault();
    const items: MenuEntry[] = [
      { label: "Couper", shortcut: "Ctrl+X", action: notYet },
      { label: "Copier", shortcut: "Ctrl+C", action: notYet },
      { label: "Coller", shortcut: "Ctrl+V", action: notYet },
      { sep: true },
      { label: "Rechercher", shortcut: "Ctrl+F", action: notYet }
    ];
    contextMenu.showAt(e.clientX, e.clientY, items);
  }

  // Only mounted chapters are shown — the rest aren't "loaded" yet (GUIDE.md,
  // B2: chapter-level lazy loading). Content itself is still static text in
  // Phase 1; no ProseMirror yet (see PLAN-DEV.md, phase 3).
  const mountedChapters = $derived(doc.chapters.filter((c) => c.mounted));

  // Scrolling to the end mounts the next chapter (GUIDE.md, B2). Only forward
  // for now: loading backwards needs scroll anchoring, which comes with the
  // real editor (phase 3).
  let sentinel: HTMLDivElement | undefined = $state();
  $effect(() => {
    if (!sentinel) return;
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) doc.mountNext();
    });
    watcher.observe(sentinel);
    return () => watcher.disconnect();
  });
</script>

<main class="editor" oncontextmenu={textMenu}>
  <article class="paper">
    {#each mountedChapters as c, ci (c.id)}
      {#if ci > 0}<hr class="chapter-break" />{/if}
      <h1 id="ch-{c.id}">{doc.chapterTitle(c)}</h1>
      {#each c.scenes as s (s.id)}
        <h2 id="sc-{s.id}" class:collapsed={s.collapsed}>
          <button
            class="fold"
            title={s.collapsed ? "Déplier la scène" : "Plier la scène"}
            onclick={() => (s.collapsed = !s.collapsed)}
          >
            <Icon name="down" class="chev" size={14} />
          </button>
          <span class="scene-num">{doc.sceneNumber(s.id)}</span>{s.title}
        </h2>
        <div class="body" class:collapsed={s.collapsed}>
          {#each s.paragraphs as p, pi}
            <p
              onclick={() => editorCursor.set(s.id, pi)}
              class:cursor-here={editorCursor.sceneId === s.id && editorCursor.paragraphIndex === pi}
            >
              {#each parseInline(p) as span}{#if span.br}<br />{:else if span.strong && span.em}<strong><em>{span.text}</em></strong>{:else if span.strong}<strong>{span.text}</strong>{:else if span.em}<em>{span.text}</em>{:else}{span.text}{/if}{/each}
            </p>
          {/each}
        </div>
      {/each}
    {/each}
    <div class="fade-more" bind:this={sentinel}>
      {#if doc.hasUnmountedAfter}↓ les chapitres suivants se chargent en défilant{/if}
    </div>
  </article>
</main>

<style>
  .editor {
    flex: 1;
    min-width: 0;
    overflow: auto;
    padding: 32px 20px 40px;
    background: var(--canvas);
    scroll-behavior: smooth;
  }
  .paper {
    width: min(740px, 100%);
    margin: 0 auto;
    background: var(--paper);
    padding: 52px 68px 160px;
    font-family: var(--text-font);
    font-size: 19px;
    line-height: 1.6;
  }
  .chapter-break {
    border: 0;
    border-top: 1px solid var(--border);
    margin: 56px 0 48px;
  }
  .paper h1 {
    font-size: 26px;
    font-weight: 700;
    margin: 0 0 28px;
    line-height: 1.2;
  }
  .paper h2 {
    position: relative;
    font-size: 19px;
    font-weight: 400;
    color: var(--faint);
    margin: 30px 0 10px;
  }
  .paper h2 .fold {
    position: absolute;
    left: -28px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--faint);
    font-family: var(--ui-font);
    opacity: 0;
    transition: opacity 0.12s;
  }
  .paper h2:hover .fold,
  .paper h2 .fold:focus-visible {
    opacity: 1;
  }
  .paper h2 .fold:hover {
    color: var(--accent);
  }
  .paper h2.collapsed :global(.chev) {
    transform: rotate(-90deg);
  }
  .scene-num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 1.5em;
    height: 1.5em;
    padding: 0 0.25em;
    margin-right: 10px;
    border: 1px solid var(--border);
    border-radius: 5px;
    color: var(--faint);
    font-size: 0.75em;
    font-family: var(--ui-font);
    vertical-align: middle;
  }
  .paper .body.collapsed {
    display: none;
  }
  .paper p {
    margin: 0 0 12px;
    text-indent: 1.4em;
    cursor: text;
  }
  .paper p:first-child {
    text-indent: 0;
  }
  .fade-more {
    text-align: center;
    color: var(--faint);
    font: 12px var(--ui-font);
    padding: 8px 0 0;
  }
</style>
