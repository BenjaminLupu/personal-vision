<script lang="ts">
  import Icon from "$lib/components/Icon.svelte";
  import EyeLogo from "$lib/components/EyeLogo.svelte";
  import { theme } from "$lib/stores/theme.svelte";
  import { mainMenu } from "$lib/stores/mainMenu.svelte";
  import { contextMenu } from "$lib/stores/contextMenu.svelte";
  import { doc } from "$lib/stores/document.svelte";
  import { openProjectFromDialog } from "$lib/project/session";
  import { save } from "$lib/stores/save.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";

  // Save state (GUIDE.md, C1): saved / unsaved changes / error, with the time of
  // the last save, shown as jj/mm/aaaa hh:mm (a compact on-screen convention).
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  // the demo data has nothing to save: it keeps the mockup's sample date
  const saveText = $derived(save.lastSaved ? stamp(save.lastSaved) : doc.project ? "" : "27/09/2026 14:32");
  const saveTitle = $derived(
    save.state === "error" ? `Erreur d’enregistrement : ${save.error}` : save.state === "dirty" ? "Modifications non enregistrées" : "Enregistré"
  );

  function openMenu(e: MouseEvent) {
    e.stopPropagation();
    const wasOpen = mainMenu.open;
    mainMenu.close();
    if (wasOpen) return; // clicking the eye again while the menu is open just closes it
    contextMenu.close();
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
    mainMenu.openAt(b.left, b.bottom + 4);
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      void save.saveNow();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "o") {
      e.preventDefault();
      openProjectFromDialog();
    }
  }}
/>

<header class="titlebar">
  <button
    class="logo-btn"
    class:menu-open={mainMenu.open}
    title="Menu"
    aria-haspopup="true"
    onclick={openMenu}
    onmouseenter={() => mainMenu.cancelClose()}
    onmouseleave={() => mainMenu.scheduleClose()}
  >
    <EyeLogo class="mark" size={20} />
    <Icon name="down" class="chev" size={13} strokeWidth={2.2} />
  </button>
  <div class="title-group">
    <span class="filename">{doc.currentFilename}</span>
    {#if doc.project || doc.demo}
      <span class="save-info">
        {#key save.pulse}
          <span class="dot" class:dirty={save.state === "dirty"} class:error={save.state === "error"} class:claude={exchange.locked} class:blink={save.pulse > 0} title={saveTitle}></span>
        {/key}<span>{exchange.locked ? "Lecture seule" : saveText}</span>
      </span>
    {/if}
  </div>
  <div class="right">
    <button class="icon-btn" title="Basculer le thème clair/sombre" onclick={() => theme.toggle()}>
      <Icon name={theme.dark ? "sun" : "moon"} size={16} />
    </button>
    <button class="win-btn" title="Réduire"><Icon name="min" size={16} /></button>
    <button class="win-btn" title="Agrandir"><Icon name="max" size={16} /></button>
    <button class="win-btn close" title="Fermer"><Icon name="x" size={16} /></button>
  </div>
</header>

<style>
  .titlebar {
    display: flex;
    align-items: center;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
    padding-left: 4px;
  }
  .title-group {
    flex: 1;
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 10px;
    user-select: none;
    overflow: hidden;
  }
  .filename {
    color: var(--text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .save-info {
    color: var(--muted);
    font-size: 12px;
    white-space: nowrap;
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .right {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .logo-btn {
    display: inline-flex;
    align-items: center;
    gap: 1px;
    padding: 0 4px 0 8px;
    height: 32px;
    border-radius: var(--radius);
    color: var(--text);
  }
  .logo-btn:hover {
    background: var(--hover);
    color: var(--accent);
  }
  .logo-btn :global(.chev) {
    color: var(--muted);
    transition: transform 0.15s;
  }
  .logo-btn:hover :global(.chev) {
    color: var(--accent);
  }
  .logo-btn.menu-open :global(.chev) {
    transform: rotate(180deg);
  }
  .win-btn {
    width: 46px;
    height: 38px;
    display: grid;
    place-items: center;
    color: var(--muted);
  }
  .win-btn:hover {
    background: var(--hover);
    color: var(--text);
  }
  .win-btn.close:hover {
    background: #c42b1c;
    color: #fff;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ok);
    display: inline-block;
    margin-right: 6px;
    transition: transform 0.2s;
  }
  /* Unsaved changes: a neutral grey dot. The terracotta accent marks the
     current scene in the navigation and orange read as it, so no accent or
     warning colour is used here. */
  /* The end of every save: one blink (also a voluntary save with nothing to save, so
     the press is acknowledged). The element is rebuilt each time (keyed on the
     counter), which restarts the animation. */
  .dot.blink {
    animation: dot-blink 0.5s ease-in-out 1;
  }
  @keyframes dot-blink {
    0%,
    100% {
      opacity: 1;
      transform: scale(1);
    }
    40% {
      opacity: 0.1;
      transform: scale(1.4);
    }
  }
  .dot.claude {
    background: var(--chg);
  }
  .dot.dirty {
    background: var(--muted);
  }
  .dot.error {
    background: #c42b1c;
  }
</style>
