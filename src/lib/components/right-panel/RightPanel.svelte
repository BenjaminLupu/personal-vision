<script lang="ts">
  import { t } from "$lib/i18n";
  import Icon from "$lib/components/Icon.svelte";
  import { rightTabs, TAB_ICONS, TAB_NAMES, tabTitle } from "$lib/stores/rightTabs.svelte";
  import ProjectTab from "./ProjectTab.svelte";
  import FormatTab from "./FormatTab.svelte";
  import SearchTab from "./SearchTab.svelte";
  import ChangesTab from "./ChangesTab.svelte";
  import CommentsTab from "./CommentsTab.svelte";
  import { comments } from "$lib/stores/comments.svelte";
  import ClaudeTab from "./ClaudeTab.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";

</script>

<nav class="vtabs" aria-label={t("Panel tabs")}>
  {#each TAB_NAMES as n (n)}
    {#if rightTabs.visible[n]}
      <button class="vtab" class:active={rightTabs.active === n} title={tabTitle(n)} onclick={() => rightTabs.show(n)}>
        <Icon name={TAB_ICONS[n]} size={18} />
        {#if n === "changes" && exchange.placed.length}<span class="pip">{exchange.placed.length}</span>{/if}
        {#if n === "comments" && comments.list.some((c) => !c.done)}<span class="pip cmt">{comments.list.filter((c) => !c.done).length}</span>{/if}
        {#if n === "claude" && exchange.locked}<span class="working"></span>{/if}
      </button>
    {/if}
  {/each}
</nav>

<div class="vtab-content">
  <div class="vtab-content-head">
    <span class="title">{rightTabs.activeTitle}</span>
    <button class="icon-btn" title={t("Close this tab")} onclick={() => rightTabs.close(rightTabs.active)}>
      <Icon name="x" size={16} />
    </button>
  </div>
  <section class="tab-panel active">
    {#if rightTabs.active === "project"}
      <ProjectTab />
    {:else if rightTabs.active === "format"}
      <FormatTab />
    {:else if rightTabs.active === "search"}
      <SearchTab />
    {:else if rightTabs.active === "changes"}
      <ChangesTab />
    {:else if rightTabs.active === "comments"}
      <CommentsTab />
    {:else}
      <ClaudeTab />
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
  .pip {
    position: absolute;
    top: 1px;
    right: 0;
    min-width: 15px;
    height: 15px;
    padding: 0 4px;
    border-radius: 8px;
    background: var(--chg);
    color: var(--on-accent);
    font-size: 10px;
    font-weight: 700;
    display: grid;
    place-items: center;
  }
  .pip.cmt {
    background: var(--warn);
  }
  .working {
    position: absolute;
    top: 4px;
    right: 3px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--chg);
    animation: pulse 1.4s ease-in-out infinite;
  }
  @keyframes pulse {
    0%,
    100% {
      box-shadow: 0 0 0 0 color-mix(in srgb, var(--chg) 55%, transparent);
    }
    50% {
      box-shadow: 0 0 0 6px color-mix(in srgb, var(--chg) 0%, transparent);
    }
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
</style>
