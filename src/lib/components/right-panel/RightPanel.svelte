<script lang="ts">
  import Icon from "$lib/components/Icon.svelte";
  import { rightTabs, TAB_ICONS, TAB_TITLES, type TabName } from "$lib/stores/rightTabs.svelte";
  import ProjectTab from "./ProjectTab.svelte";
  import FormatTab from "./FormatTab.svelte";
  import SearchTab from "./SearchTab.svelte";
  import AiTab from "./AiTab.svelte";

  const names = Object.keys(TAB_TITLES) as TabName[];
</script>

<nav class="vtabs" aria-label="Onglets du panneau">
  {#each names as n (n)}
    {#if rightTabs.visible[n]}
      <button class="vtab" class:active={rightTabs.active === n} title={TAB_TITLES[n]} onclick={() => rightTabs.show(n)}>
        <Icon name={TAB_ICONS[n]} size={18} />
      </button>
    {/if}
  {/each}
</nav>

<div class="vtab-content">
  <div class="vtab-content-head">
    <span class="title">{rightTabs.activeTitle}</span>
    <button class="icon-btn" title="Fermer cet onglet" onclick={() => rightTabs.close(rightTabs.active)}>
      <Icon name="x" size={16} />
    </button>
  </div>
  <section class="tab-panel active" class:ai-active={rightTabs.active === "ai"}>
    {#if rightTabs.active === "project"}
      <ProjectTab />
    {:else if rightTabs.active === "format"}
      <FormatTab />
    {:else if rightTabs.active === "search"}
      <SearchTab />
    {:else}
      <AiTab />
    {/if}
  </section>
</div>

<style>
  .vtabs {
    flex: none;
    width: 44px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 8px 0;
    border-right: 1px solid var(--border);
  }
  .vtab {
    position: relative;
    width: 34px;
    height: 34px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--radius);
    color: var(--muted);
    border-right: 2px solid transparent;
    margin-right: -1px;
  }
  .vtab:hover {
    background: var(--hover);
    color: var(--text);
  }
  .vtab.active {
    color: var(--accent);
    background: var(--accent-soft);
    border-right-color: var(--accent);
  }
  .vtab-content {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .vtab-content-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 38px;
    padding: 0 6px 0 12px;
    border-bottom: 1px solid var(--border);
  }
  .vtab-content-head .title {
    font-weight: 600;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    font-size: 11px;
  }
  .tab-panel {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  /* Assistant IA: its own thread scrolls, not this wrapper */
  .tab-panel.ai-active {
    padding: 0;
    gap: 0;
    overflow: hidden;
  }
</style>
