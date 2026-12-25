<script lang="ts">
  // The icon of the marker "where I am": an oval with a flag planted in it. It goes through the icon map (Icon.svelte) like the others and
  // takes the colour of the text (the shape is in markerShape.ts).
  import type { LucideProps } from "@lucide/svelte";
  import { MARKER_SHAPE } from "./markerShape";
  let { size = 24, color = "currentColor", strokeWidth = 2, class: className = "" }: LucideProps = $props();
</script>

<svg
  xmlns="http://www.w3.org/2000/svg"
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke={color}
  stroke-width={strokeWidth}
  stroke-linecap="round"
  stroke-linejoin="round"
  class={className}
  aria-hidden="true"
>
  {#each MARKER_SHAPE as part}
    {#if part.tag === "ellipse"}<ellipse {...part.attrs} />{:else}<path {...part.attrs} />{/if}
  {/each}
</svg>
