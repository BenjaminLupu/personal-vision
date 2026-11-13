<script lang="ts">
  import { t } from "$lib/i18n";
  import Icon from "$lib/components/Icon.svelte";
  import { mainMenu } from "$lib/stores/mainMenu.svelte";
  import { panels } from "$lib/stores/panels.svelte";
  import { rightTabs, TAB_ICONS, TAB_NAMES, tabTitle, type TabName } from "$lib/stores/rightTabs.svelte";
  import { closeProject, importWord, newProject, openProject, openProjectFromDialog } from "$lib/project/session";
  import { recent } from "$lib/stores/recent.svelte";
  import { splitPath } from "$lib/project/recent";
  import { doc } from "$lib/stores/document.svelte";
  import { save } from "$lib/stores/save.svelte";
  import { exportDocx } from "$lib/export/run";
  import { importRevisions } from "$lib/import/revisionsRun";
  import { bookmark } from "$lib/stores/bookmark.svelte";
  import { revealBookmark } from "$lib/bookmark/reveal";

  /** The item that imports the tracked changes of a returned Word document is hidden for now (the import of a document does it too). */
  const SHOW_REVISIONS_IMPORT = false;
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
    mainMenu.recentOpen = false;
    mainMenu.submenuOpen = true;
  }
  // the recent projects: a flyout next to "Projets récents"
  let recentBtnEl: HTMLButtonElement | undefined = $state();
  let recentPos = $state({ x: 0, y: 0 });
  function openRecent() {
    if (!recentBtnEl) return;
    const b = recentBtnEl.getBoundingClientRect();
    recentPos = { x: b.right + 4, y: b.top };
    mainMenu.submenuOpen = false;
    mainMenu.recentOpen = true;
  }

  let submenuCloseTimer: ReturnType<typeof setTimeout> | undefined;
  function cancelSubmenuClose() {
    clearTimeout(submenuCloseTimer);
  }
  function scheduleSubmenuClose() {
    cancelSubmenuClose();
    submenuCloseTimer = setTimeout(() => {
      mainMenu.submenuOpen = false;
      mainMenu.recentOpen = false;
    }, 250);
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
    <div class="group-label">{t("Project")}</div>
    <button
      class="item"
      class:disabled={!doc.project}
      disabled={!doc.project}
      onclick={() => {
        mainMenu.close();
        void save.saveNow();
      }}>{t("Save")}<span class="kbd">Ctrl+S</span></button
    >
    <button
      class="item"
      onclick={() => {
        mainMenu.close();
        void newProject();
      }}>{t("New")}<span class="kbd">Ctrl+N</span></button
    >
    <button
      class="item"
      onclick={() => {
        mainMenu.close();
        openProjectFromDialog();
      }}>{t("Open")}<span class="kbd">Ctrl+O</span></button
    >
    <button
      class="item"
      aria-haspopup="true"
      bind:this={recentBtnEl}
      onmouseenter={() => {
        cancelSubmenuClose();
        openRecent();
      }}
      onmouseleave={scheduleSubmenuClose}
      onclick={(e) => {
        e.stopPropagation();
        cancelSubmenuClose();
        openRecent();
      }}
    >
      {t("Recent projects")}<span class="kbd"><Icon name="right" size={14} /></span>
    </button>
    <button
      class="item"
      onclick={() => {
        mainMenu.close();
        void importWord();
      }}>{t("Import (.docx)")}</button
    >
    {#if SHOW_REVISIONS_IMPORT}
      <button
        class="item"
        class:disabled={!doc.project}
        disabled={!doc.project}
        onclick={() => {
          mainMenu.close();
          void importRevisions();
        }}>{t("Import Word revisions")}</button
      >
    {/if}
    <button
      class="item"
      class:disabled={!doc.project}
      disabled={!doc.project}
      onclick={() => {
        mainMenu.close();
        void exportDocx();
      }}>{t("Export (.docx)")}</button
    >
    <button
      class="item"
      class:disabled={!doc.project}
      disabled={!doc.project}
      onclick={() => {
        mainMenu.close();
        void closeProject();
      }}>{t("Close")}</button
    >
    <hr />
    <div class="group-label">{t("View")}</div>
    <button class="item" role="menuitemcheckbox" aria-checked={panels.leftOpen} onclick={() => panels.set("left", !panels.leftOpen)}>
      {t("Navigation")}<span class="kbd" style="visibility:{panels.leftOpen ? 'visible' : 'hidden'}"><Icon name="check" size={14} /></span>
    </button>
    <button class="item" role="menuitemcheckbox" aria-checked={panels.rightOpen} onclick={() => panels.set("right", !panels.rightOpen)}>
      {t("Tools")}<span class="kbd" style="visibility:{panels.rightOpen ? 'visible' : 'hidden'}"><Icon name="check" size={14} /></span>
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
      {t("Tabs")}<span class="kbd"><Icon name="right" size={14} /></span>
    </button>
    <button
      class="item"
      class:disabled={!bookmark.active}
      disabled={!bookmark.active}
      onclick={() => {
        mainMenu.close();
        void revealBookmark();
      }}>{t("Go to the marker")}<span class="kbd">Ctrl+Alt+R</span></button
    >
    <hr />
    <button
      class="item"
      onclick={() => {
        mainMenu.close();
        settings.open = true;
      }}>{t("Settings")}</button
    >
    {#if version}<div class="menu-footer">{t("Version {version}", { version })}</div>{/if}
  </div>

  {#if mainMenu.recentOpen}
    <div
      class="menu show recent-flyout"
      role="menu"
      tabindex="-1"
      style="left:{recentPos.x}px; top:{recentPos.y}px"
      onmouseenter={() => {
        cancelSubmenuClose();
        mainMenu.cancelClose();
      }}
      onmouseleave={scheduleSubmenuClose}
    >
      {#each recent.paths as p (p)}
        {@const s = splitPath(p)}
        <div class="recent-row">
          <button
            class="item"
            title={p}
            onclick={() => {
              mainMenu.close();
              void openProject(p);
            }}
          >
            <span class="recent-text">
              <span class="recent-name">{s.name}</span>
              {#if s.where}<span class="recent-where">{s.where}</span>{/if}
            </span>
          </button>
          <button
            class="recent-x"
            title={t("Remove from the list (the project is not deleted)")}
            aria-label={t("Remove from the list (the project is not deleted)")}
            onclick={(e) => {
              e.stopPropagation(); // (the menu stays open: several projects can be taken out)
              recent.remove(p);
            }}
          >
            <Icon name="x" size={14} />
          </button>
        </div>
      {:else}
        <div class="recent-none">{t("No recent project")}</div>
      {/each}
    </div>
  {/if}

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
