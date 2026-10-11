<script lang="ts">
  // The drawer handle of the notes: a white trapezoid tab, "Notes", on the bottom edge of the editor, which pulls the pane of the notes out
  // (chevron up) and, once it is out, sits on the top edge of the pane and pushes it back (chevron down). A click only.
  import { t } from "$lib/i18n";
  import Icon from "$lib/components/Icon.svelte";
  import { notesPane } from "$lib/stores/notesPane.svelte";
  import { toggleNotes } from "$lib/editor/noteToggle";

  const out = $derived(notesPane.visible);
</script>

<div class="rail">
  <div class="shadow">
    <button class="handle" class:out title={out ? t("Close the notes") : t("Open the notes")} aria-expanded={out} onclick={toggleNotes}>
      <span class="label">{t("Notes")}</span>
      <span class="chevron" aria-hidden="true"><Icon name="down" size={12} /></span>
    </button>
  </div>
</div>

<style>
  /* a row without height between the editor and the pane: the tab stands on its line, whether the pane is out or not */
  .rail {
    position: relative;
    flex: none;
    height: 0;
    z-index: 5;
    display: flex;
    justify-content: center;
    pointer-events: none;
  }
  .shadow {
    position: absolute;
    bottom: -1px; /* (over the thin line of the pane: the tab is joined to it) */
    display: flex; /* (no line box under the button: no gap) */
    pointer-events: auto;
    filter: drop-shadow(0 -1px 1.5px rgb(0 0 0 / 0.16));
  }
  .handle {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 20px;
    padding: 0 22px;
    border: 0;
    background: var(--paper);
    color: var(--muted);
    font-size: 12px;
    letter-spacing: 0.02em;
    cursor: pointer;
    /* the trapezoid: narrower at the top, as a tab of a drawer */
    clip-path: polygon(12px 0, calc(100% - 12px) 0, 100% 100%, 0 100%);
  }
  .handle:hover {
    color: var(--accent);
  }
  .chevron {
    display: inline-grid;
    transform: rotate(180deg);
    transition: transform 0.15s;
  }
  .handle.out .chevron {
    transform: rotate(0deg);
  }
  .label {
    font-weight: 600;
  }
</style>
