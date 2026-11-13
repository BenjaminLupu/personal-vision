<script lang="ts">
  import { t } from "$lib/i18n";
  import Icon from "$lib/components/Icon.svelte";
  import EyeLogo from "$lib/components/EyeLogo.svelte";
  import { theme } from "$lib/stores/theme.svelte";
  import { mainMenu } from "$lib/stores/mainMenu.svelte";
  import { contextMenu } from "$lib/stores/contextMenu.svelte";
  import { doc } from "$lib/stores/document.svelte";
  import { newProject, openProjectFromDialog } from "$lib/project/session";
  import { save } from "$lib/stores/save.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";
  import { onMount } from "svelte";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { inTauri } from "$lib/project/api";

  // The bar is the window's own title bar (the system one is turned off): it moves the window, and its
  // three buttons minimise, maximise or restore, and close it. Closing goes through the same path as the
  // system's cross (the pending typing is saved first, see session.ts).
  let maximized = $state(false);
  onMount(() => {
    if (!inTauri()) return;
    const win = getCurrentWindow();
    const refresh = () => void win.isMaximized().then((m) => (maximized = m));
    refresh();
    let stop: (() => void) | undefined;
    void win.onResized(refresh).then((un) => (stop = un));
    return () => stop?.();
  });
  const windowAction = (action: "minimize" | "toggleMaximize" | "close") => {
    if (inTauri()) void getCurrentWindow()[action]();
  };

  // Save state (GUIDE.md, C1): saved / unsaved changes / error, with the time of
  // the last save, shown as jj/mm/aaaa hh:mm (a compact on-screen convention).
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  // the demo data has nothing to save: it keeps the mockup's sample date
  const saveText = $derived(save.lastSaved ? stamp(save.lastSaved) : doc.project ? "" : "27/09/2026 14:32");
  const saveTitle = $derived(
    save.state === "error" ? t("Could not save: {error}", { error: save.error ?? "" }) : save.state === "dirty" ? t("Unsaved changes") : t("Saved")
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
    } else if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "n") {
      e.preventDefault(); // (Ctrl+Alt+N is the tab of the notes)
      void newProject();
    }
  }}
/>

<header class="titlebar" data-tauri-drag-region>
  <button
    class="logo-btn"
    class:menu-open={mainMenu.open}
    title={t("Menu")}
    aria-haspopup="true"
    onclick={openMenu}
    onmouseenter={() => mainMenu.cancelClose()}
    onmouseleave={() => mainMenu.scheduleClose()}
  >
    <EyeLogo class="mark" size={20} />
    <Icon name="down" class="chev" size={13} strokeWidth={2.2} />
  </button>
  <div class="title-group" data-tauri-drag-region>
    <span class="filename" data-tauri-drag-region>{doc.currentFilename}</span>
    {#if doc.project || doc.demo}
      <span class="save-info" data-tauri-drag-region>
        {#key save.pulse}
          <span class="dot" class:dirty={save.state === "dirty"} class:error={save.state === "error"} class:claude={exchange.locked} class:blink={save.pulse > 0} title={saveTitle} data-tauri-drag-region></span>
        {/key}<span data-tauri-drag-region>{exchange.locked ? t("Read-only") : saveText}</span>
      </span>
    {/if}
  </div>
  <div class="right">
    {#if import.meta.env.DEV}
      <span class="dev-badge" title={t("Development version")}>{t("dev")}</span>
    {/if}
    <button class="icon-btn" title={t("Switch between light and dark theme")} onclick={() => theme.toggle()}>
      <Icon name={theme.dark ? "sun" : "moon"} size={16} />
    </button>
    <button class="win-btn" title={t("Minimize")} aria-label={t("Minimize")} onclick={() => windowAction("minimize")}><Icon name="min" size={16} /></button>
    <button class="win-btn" title={maximized ? t("Restore") : t("Maximize")} aria-label={maximized ? t("Restore") : t("Maximize")} onclick={() => windowAction("toggleMaximize")}>
      {#if maximized}
        <!-- restore: two squares, one behind the other -->
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="13" height="13" rx="1.5" /><path d="M8 8V5.5A1.5 1.5 0 0 1 9.5 4h9A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H16" /></svg>
      {:else}
        <Icon name="max" size={16} />
      {/if}
    </button>
    <button class="win-btn close" title={t("Close")} aria-label={t("Close")} onclick={() => windowAction("close")}><Icon name="x" size={16} /></button>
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
  /* the development version (`tauri dev`) says so: it is not the delivered program */
  .dev-badge {
    align-self: center;
    margin-right: 6px;
    padding: 1px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    color: var(--accent);
    background: var(--accent-soft);
    user-select: none;
    pointer-events: none;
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
  /* the outline of the eye keeps its colour while hovered (only the background and the chevron react) */
  .logo-btn:hover {
    background: var(--hover);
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
  /* The eye blinks and glances down to the right, then comes back: once per hover, 0.5 s, so it never gets in the way. */
  .logo-btn :global(.eye-all),
  .logo-btn :global(.eye-pupil) {
    transform-box: fill-box;
    transform-origin: center;
  }
  .logo-btn:hover :global(.eye-all) {
    animation: eye-blink 0.5s ease-in-out 1;
  }
  .logo-btn:hover :global(.eye-pupil) {
    animation: eye-glance 0.5s ease-in-out 1;
  }
  @keyframes eye-blink {
    0%,
    30%,
    100% {
      transform: scaleY(1);
    }
    15% {
      transform: scaleY(0.08);
    }
  }
  @keyframes eye-glance {
    0%,
    100% {
      transform: translate(0, 0);
    }
    35%,
    65% {
      transform: translate(1.8px, 1.8px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .logo-btn:hover :global(.eye-all),
    .logo-btn:hover :global(.eye-pupil) {
      animation: none;
    }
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
