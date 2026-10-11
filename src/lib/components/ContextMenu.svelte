<script lang="ts">
  import Icon from "$lib/components/Icon.svelte";
  import { contextMenu } from "$lib/stores/contextMenu.svelte";

  let menuEl: HTMLDivElement | undefined = $state();

  // Keep the menu fully on screen, like place() in the mockup.
  $effect(() => {
    if (!contextMenu.open || !menuEl) return;
    const r = menuEl.getBoundingClientRect();
    menuEl.style.left = Math.min(contextMenu.x, innerWidth - r.width - 8) + "px";
    menuEl.style.top = Math.min(contextMenu.y, innerHeight - r.height - 8) + "px";
  });
</script>

<!-- The menu closes at any other action: a click or a right-click elsewhere (captured, so
     it closes before the new click's own handler opens another menu), any key — shortcuts
     included —, scrolling, the window losing focus or being resized. -->
<svelte:window
  onclick={(e) => {
    if (!(e.target instanceof Element) || !e.target.closest(".menu")) contextMenu.close();
  }}
  onpointerdowncapture={(e) => {
    if (!(e.target instanceof Element) || !e.target.closest(".menu")) contextMenu.close();
  }}
  oncontextmenucapture={(e) => {
    if (!(e.target instanceof Element) || !e.target.closest(".menu")) contextMenu.close();
  }}
  onkeydown={() => contextMenu.close()}
  onwheel={(e) => {
    if (!(e.target instanceof Element) || !e.target.closest(".menu")) contextMenu.close();
  }}
  onblur={() => contextMenu.close()}
  onresize={() => contextMenu.close()}
/>

{#if contextMenu.open}
  <div class="menu show" role="menu" bind:this={menuEl}>
    {#each contextMenu.items as it}
      {#if "sep" in it}
        <hr />
      {:else}
        <button
          class="item"
          class:danger={it.danger}
          class:disabled={it.disabled}
          onclick={() => {
            if (it.disabled) return;
            it.action();
            if (!it.keepOpen) contextMenu.close();
          }}
        >
          {it.label}<span class="kbd">{#if it.checked}<Icon name="check" size={14} />{:else}{it.shortcut ?? ""}{/if}</span>
        </button>
      {/if}
    {/each}
  </div>
{/if}
