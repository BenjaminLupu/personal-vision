<script lang="ts">
  import { t, tn } from "$lib/i18n";
  import Icon from "$lib/components/Icon.svelte";
  import { panels } from "$lib/stores/panels.svelte";
  import { search } from "$lib/stores/search.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";
  import { revealChangeIfHidden } from "$lib/exchange/reveal";
  import { rightTabs } from "$lib/stores/rightTabs.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import TitleBar from "./TitleBar.svelte";
  import StatusBar from "./StatusBar.svelte";
  import NavigationPanel from "$lib/components/nav/NavigationPanel.svelte";
  import Paper from "$lib/components/editor/Paper.svelte";
  import { commentSelection } from "$lib/comments/compose";
  import NotesHandle from "$lib/components/editor/NotesHandle.svelte";
  import { closeNotes, toggleNotes } from "$lib/editor/noteToggle";
  import { notesPane } from "$lib/stores/notesPane.svelte";
  import NotePane from "$lib/components/editor/NotePane.svelte";
  import ImportDialog from "./ImportDialog.svelte";
  import ExportDialog from "./ExportDialog.svelte";
  import RightPanel from "$lib/components/right-panel/RightPanel.svelte";

  let mainEl: HTMLDivElement | undefined = $state();

  // Claude has finished: the modifications panel opens by itself, and a notice says how many there are.
  // (The author taking the text back, or a lock that ran out, is not a finish: nothing opens by itself.)
  let seenEnding: unknown = null;
  $effect(() => {
    const ending = exchange.ending;
    if (!ending || ending === seenEnding) return;
    seenEnding = ending;
    if (ending.how !== "done") return;
    const n = exchange.placed.length;
    if (n) rightTabs.openTab("changes");
    toast.show(n ? tn(n, "Claude has finished: {n} change to review.", "Claude has finished: {n} changes to review.") : t("Claude has finished: no changes proposed."));
  });

  // New proposals have appeared: the page goes to the first one, if it is not already in sight.
  let seenArrival: unknown = null;
  $effect(() => {
    const arrival = exchange.arrival;
    if (!arrival || arrival === seenArrival) return;
    seenArrival = arrival;
    void revealChangeIfHidden(arrival.key);
  });

  let dualSize: "" | "wide" | "narrow" = $state("");
  let dualRest: "" | "wide" | "narrow" = "";

  function toggleBothPanels() {
    panels.toggleBoth();
  }

  /** The Tab key: when any of the three panels (navigation, tabs, notes) is out, all three go back; when all are in, the two side panels
   * come out (the notes never come out by themselves: a note has to be chosen, with the drawer or Ctrl+Alt+N). */
  function toggleAllPanels() {
    if (panels.anyOpen || notesPane.visible) {
      if (notesPane.visible) closeNotes();
      panels.set("left", false);
      panels.set("right", false);
    } else panels.toggleBoth();
  }

  // The button keeps the size that matches the last time the panels went from
  // "some open" to "all closed" (wide: the next press reopens) or back (narrow),
  // whatever caused it — the button, the Tab key, the main menu, a panel's own
  // chevron, closing the last tab. Toggling one panel while the other stays
  // open changes nothing, like the chevrons.
  let wasOpen = panels.anyOpen;
  $effect(() => {
    const open = panels.anyOpen;
    if (open === wasOpen) return;
    wasOpen = open;
    dualSize = dualRest = open ? "narrow" : "wide";
  });

  // Dual toggle width: wide while hovering if a panel is open (the click will
  // close), narrow while hovering if both are closed (the click will open). A
  // click keeps the width it was showing; mouse-out without a click goes back
  // to the last clicked width (normal before any click).
  function dualEnter() {
    dualSize = panels.anyOpen ? "wide" : "narrow";
  }
  function dualLeave() {
    dualSize = dualRest;
  }

  type Side = "left" | "right";
  let dragSide: Side | null = $state(null);
  function startResize(side: Side, e: PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragSide = side;
  }
  function moveResize(e: PointerEvent) {
    if (!dragSide || !mainEl) return;
    const box = mainEl.getBoundingClientRect();
    const px = dragSide === "left" ? e.clientX - box.left : box.right - e.clientX;
    panels.setWidth(dragSide, px);
  }
  function stopResize() {
    dragSide = null;
  }

</script>

<svelte:window
  onkeydown={(e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "f") {
      // Ctrl+F: the search tab opens, with the selected text as the query
      e.preventDefault();
      search.open();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === "m") {
      // Ctrl+Alt+M: a comment on the selection (or on the title where the cursor is)
      e.preventDefault();
      commentSelection();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === "n") {
      // Ctrl+Alt+N: the pane of the notes comes out, or goes back
      e.preventDefault();
      toggleNotes();
      return;
    }
    // Tab is dedicated to the panels, everywhere — in the text and in the
    // fields too: it never moves the focus from one element to the next.
    if (e.key !== "Tab" || e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    toggleAllPanels();
  }}
  onpointermove={moveResize}
  onpointerup={stopResize}
  onpointercancel={stopResize}
/>

<div class="app">
  <TitleBar />

  <div class="main" bind:this={mainEl}>
    {#if !panels.leftOpen}
      <button class="edge left" title={t("Show the navigation panel")} onclick={() => panels.set("left", true)}>
        <Icon name="right" size={11} />
      </button>
    {/if}
    {#if !panels.rightOpen}
      <button class="edge right" title={t("Show the tabs panel")} onclick={() => panels.set("right", true)}>
        <Icon name="left" size={11} />
      </button>
    {/if}
    <button
      class="dual-toggle"
      class:wide={dualSize === "wide"}
      class:narrow={dualSize === "narrow"}
      title={panels.anyOpen ? t("Hide the side panels") : t("Show the side panels")}
      onmouseenter={dualEnter}
      onmouseleave={dualLeave}
      onclick={toggleBothPanels}
    >
      <Icon name={panels.anyOpen ? "left" : "right"} size={12} />
      <span class="bars" aria-hidden="true"><i></i><i></i></span>
      <Icon name={panels.anyOpen ? "right" : "left"} size={12} />
    </button>

    {#if panels.leftOpen}
      <aside class="side left" style="width:{panels.leftWidth}px">
        <button class="panel-toggle left" title={t("Hide the navigation panel")} onclick={() => panels.set("left", false)}>
          <Icon name="left" size={11} />
        </button>
        <NavigationPanel />
      </aside>
      <div
        class="resizer"
        class:drag={dragSide === "left"}
        title={t("Resize (double-click: default size)")}
        onpointerdown={(e) => startResize("left", e)}
        ondblclick={() => panels.resetWidth("left")}
      ></div>
    {/if}

    <div class="center">
      <Paper />
      <NotesHandle />
      <NotePane />
    </div>

    {#if panels.rightOpen}
      <div
        class="resizer"
        class:drag={dragSide === "right"}
        title={t("Resize (double-click: default size)")}
        onpointerdown={(e) => startResize("right", e)}
        ondblclick={() => panels.resetWidth("right")}
      ></div>
      <aside class="side right" style="width:{panels.rightWidth}px">
        <button class="panel-toggle right" title={t("Hide the tabs panel")} onclick={() => panels.set("right", false)}>
          <Icon name="right" size={11} />
        </button>
        <RightPanel />
      </aside>
    {/if}
  </div>

  <StatusBar />
</div>

<ImportDialog />
<ExportDialog />

<style>
  .app {
    display: grid;
    grid-template-rows: 38px 1fr 26px;
    height: 100vh;
  }
  .main {
    display: flex;
    min-height: 0;
    position: relative;
  }
  .center {
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .side {
    display: flex;
    flex-direction: column;
    background: var(--panel);
    min-height: 0;
    min-width: 0;
    position: relative;
    flex: none;
  }
  .side.right {
    flex-direction: row;
  }

  .panel-toggle {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    z-index: 6;
    width: 14px;
    height: 36px;
    margin: 0;
    padding: 0;
    border: 1px solid var(--handle-border);
    border-radius: 7px;
    color: var(--handle-fg);
    opacity: var(--handle-opacity);
    background: var(--handle-bg);
    display: flex;
    align-items: center;
    justify-content: center;
    line-height: 0;
  }
  .panel-toggle:hover {
    color: var(--accent);
    border-color: var(--accent);
    opacity: 1;
  }
  .panel-toggle.left {
    right: -7px;
  }
  .panel-toggle.right {
    left: -7px;
  }

  .resizer {
    flex: none;
    width: 7px;
    margin: 0 -3px;
    z-index: 4;
    cursor: col-resize;
    position: relative;
    touch-action: none;
  }
  .resizer::after {
    content: "";
    position: absolute;
    top: 0;
    bottom: 0;
    left: 3px;
    width: 1px;
    background: var(--border);
    transition: all 0.1s;
  }
  .resizer:hover::after,
  .resizer.drag::after {
    left: 2px;
    width: 3px;
    background: var(--accent);
    border-radius: 2px;
  }

  .edge {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    z-index: 5;
    width: 12px;
    height: 56px;
    margin: 0;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    line-height: 0;
    background: color-mix(in srgb, var(--panel) 55%, var(--text) 30%);
    border: 1px solid var(--border);
    color: var(--text);
    opacity: 0.8;
  }
  .edge:hover {
    color: var(--accent);
    border-color: var(--accent);
    opacity: 1;
  }
  .edge.left {
    left: 0;
    border-left: 0;
    border-radius: 0 6px 6px 0;
  }
  .edge.right {
    right: 0;
    border-right: 0;
    border-radius: 6px 0 0 6px;
  }

  /* same pill as ever, moved to the top: centred, astride the title bar and the editor as it was astride the editor and the status bar; the bottom of the editor belongs to the tab of the notes */
  .dual-toggle {
    position: absolute;
    left: 50%;
    top: 0;
    transform: translate(-50%, -50%);
    z-index: 6;
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: 1px;
    box-sizing: border-box;
    width: 52px;
    padding: 3px 8px;
    overflow: hidden;
    transition:
      width 0.18s ease,
      padding 0.18s ease,
      opacity 0.12s,
      color 0.12s,
      border-color 0.12s;
    background: var(--handle-bg);
    border: 1px solid var(--handle-border);
    border-radius: 20px;
    color: var(--handle-fg);
    opacity: var(--handle-opacity);
  }
  .dual-toggle:hover {
    color: var(--accent);
    border-color: var(--accent);
    opacity: 1;
  }
  .dual-toggle.wide {
    width: 92px;
  }
  .dual-toggle.narrow {
    width: 42px;
    padding-left: 3px;
    padding-right: 3px;
  }
  .dual-toggle :global(svg) {
    width: 12px;
    height: 12px;
  }
  .dual-toggle .bars {
    display: inline-flex;
    gap: 2px;
    margin: 0 2px;
  }
  .dual-toggle .bars i {
    display: block;
    width: 1.5px;
    height: 9px;
    border-radius: 1px;
    background: currentColor;
  }
</style>
