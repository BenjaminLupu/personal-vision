<script lang="ts">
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

<svelte:window
  onclick={(e) => {
    if (!(e.target instanceof Element) || !e.target.closest(".menu")) contextMenu.close();
  }}
  onkeydown={(e) => {
    if (e.key === "Escape") contextMenu.close();
  }}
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
            contextMenu.close();
          }}
        >
          {it.label}<span class="kbd">{it.shortcut ?? ""}</span>
        </button>
      {/if}
    {/each}
  </div>
{/if}
