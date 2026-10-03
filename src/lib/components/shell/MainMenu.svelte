<script lang="ts">
  import { t } from "$lib/i18n";
  import Icon from "$lib/components/Icon.svelte";
  import { mainMenu } from "$lib/stores/mainMenu.svelte";
  import { panels } from "$lib/stores/panels.svelte";
  import { rightTabs, TAB_ICONS, TAB_NAMES, tabTitle, type TabName } from "$lib/stores/rightTabs.svelte";
  import { closeProject, newProject, openProjectFromDialog } from "$lib/project/session";
  import { doc } from "$lib/stores/document.svelte";
  import { save } from "$lib/stores/save.svelte";
  import { exportDocx } from "$lib/export/run";
  import { settings } from "$lib/stores/settings.svelte";
  import { getVersion } from "@tauri-apps/api/app";
  import { inTauri } from "$lib/project/api";

  let menuEl: HTMLDivElement | undefined = $state();
  let submenuEl: HTMLDivElement | undefined = $state();
  let submenuBtnEl: HTMLButtonElement | undefined = $state();
  let submenuPos = $state({ x: 0, y: 0 });

  // the version of the application, as the build says it (nothing in a plain browser)
  let version = $state("");
  if (inTauri()) void getVersion().then((v) => (version = v));

  $effect(() => {
    if (!mainMenu.open || !menuEl) return;
    const r = menuEl.getBoundingClientRect();
    menuEl.style.left = Math.min(mainMenu.x, innerWidth - r.width - 8) + "px";
    menuEl.style.top = Math.min(mainMenu.y, innerHeight - r.height - 8) + "px";
  });

  function openSubmenu() {
    if (!submenuBtnEl) return;
    const b = submenuBtnEl.getBoundingClientRect();
    submenuPos = { x: b.right + 4, y: b.top };
    mainMenu.submenuOpen = true;
  }

  let submenuCloseTimer: ReturnType<typeof setTimeout> | undefined;
  function cancelSubmenuClose() {
    clearTimeout(submenuCloseTimer);
  }
  function scheduleSubmenuClose() {
    cancelSubmenuClose();
    submenuCloseTimer = setTimeout(() => (mainMenu.submenuOpen = false), 250);
  }

  function toggleTab(name: TabName) {
    rightTabs.toggle(name);
  }
</script>

<svelte:window
  onclick={(e) => {
    if (!(e.target instanceof Element) || !e.target.closest(".menu")) mainMenu.close();
  }}
  onkeydown={() => mainMenu.close()}
  onwheel={(e) => {
    if (!(e.target instanceof Element) || !e.target.closest(".menu")) mainMenu.close();
  }}
  onblur={() => mainMenu.close()}
  onresize={() => mainMenu.close()}
/>

{#if mainMenu.open}
  <div
    class="menu show"
    role="menu"
    bind:this={menuEl}
    onmouseenter={() => mainMenu.cancelClose()}
    onmouseleave={() => mainMenu.scheduleClose()}
  >
    <div class="group-label">{t("Projet")}</div>
    <button
      class="item"
      class:disabled={!doc.project}
      disabled={!doc.project}
      onclick={() => {
        mainMenu.close();
        void save.saveNow();
      }}>{t("Enregistrer")}<span class="kbd">Ctrl+S</span></button
    >
    <button
      class="item"
      onclick={() => {
        mainMenu.close();
        void newProject();
      }}>{t("Nouveau")}</button
    >
    <button
      class="item"
      onclick={() => {
        mainMenu.close();
        openProjectFromDialog();
      }}>{t("Ouvrir")}<span class="kbd">Ctrl+O</span></button
    >
    <button class="item">{t("Ouvrir dans une nouvelle fenêtre")}</button>
    <button
      class="item"
      class:disabled={!doc.project}
      disabled={!doc.project}
      onclick={() => {
        mainMenu.close();
        void exportDocx();
      }}>{t("Exporter")}</button
    >
    <button
      class="item"
      class:disabled={!doc.project}
      disabled={!doc.project}
      onclick={() => {
        mainMenu.close();
        void closeProject();
      }}>{t("Fermer")}</button
    >
    <hr />
    <div class="group-label">{t("Affichage")}</div>
    <button class="item" role="menuitemcheckbox" aria-checked={panels.leftOpen} onclick={() => panels.set("left", !panels.leftOpen)}>
      {t("Navigation")}<span class="kbd" style="visibility:{panels.leftOpen ? 'visible' : 'hidden'}"><Icon name="check" size={14} /></span>
    </button>
    <button class="item" role="menuitemcheckbox" aria-checked={panels.rightOpen} onclick={() => panels.set("right", !panels.rightOpen)}>
      {t("Outils")}<span class="kbd" style="visibility:{panels.rightOpen ? 'visible' : 'hidden'}"><Icon name="check" size={14} /></span>
    </button>
    <button
      class="item"
      aria-haspopup="true"
      bind:this={submenuBtnEl}
      onmouseenter={() => {
        cancelSubmenuClose();
        openSubmenu();
      }}
      onmouseleave={scheduleSubmenuClose}
      onclick={(e) => {
        e.stopPropagation();
        cancelSubmenuClose();
        openSubmenu();
      }}
    >
      {t("Onglets")}<span class="kbd"><Icon name="right" size={14} /></span>
    </button>
    <hr />
    <button
      class="item"
      onclick={() => {
        mainMenu.close();
        settings.open = true;
      }}>{t("Réglages")}</button
    >
    {#if version}<div class="menu-footer">{t("Version {version}", { version })}</div>{/if}
  </div>

  {#if mainMenu.submenuOpen}
    <div
      class="menu show"
      role="menu"
      style="min-width:190px; left:{submenuPos.x}px; top:{submenuPos.y}px"
      bind:this={submenuEl}
      onmouseenter={() => {
        cancelSubmenuClose();
        mainMenu.cancelClose();
      }}
      onmouseleave={scheduleSubmenuClose}
    >
      {#each TAB_NAMES as n (n)}
        <button class="item" onclick={() => toggleTab(n)}>
          <span style="display:flex;align-items:center;gap:8px">
            <Icon name={TAB_ICONS[n]} size={15} />
            {tabTitle(n)}
          </span>
          <span class="kbd" style="visibility:{rightTabs.visible[n] ? 'visible' : 'hidden'}"><Icon name="check" size={14} /></span>
        </button>
      {/each}
    </div>
  {/if}
{/if}
