<script lang="ts">
  // The picto of a no-break space: the open box that stands for a space, with the dot that marks it in the text (filled for the thin one, a
  // ring for the ordinary one). It takes the colour of the text.
  let { thin = false, size = 20 }: { thin?: boolean; size?: number } = $props();
</script>

<svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M4 14v5h16v-5" />
  {#if thin}<circle cx="12" cy="8.5" r="2.2" fill="currentColor" stroke="none" />{:else}<circle cx="12" cy="8.5" r="2.4" />{/if}
</svg>
