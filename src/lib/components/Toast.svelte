<script lang="ts">
  import { toast } from "$lib/stores/toast.svelte";

  // The message, cut around its link when it has one (the link is a part of the text, for example the name of a file).
  const parts = $derived.by(() => {
    const link = toast.link;
    const at = link ? toast.message.indexOf(link.text) : -1;
    return link && at >= 0 ? { before: toast.message.slice(0, at), text: link.text, after: toast.message.slice(at + link.text.length), run: link.run } : null;
  });
</script>

<div class="toast" class:show={toast.visible} role="status" aria-live="polite" onpointerenter={() => toast.hold()} onpointerleave={() => toast.release()}>
  {#if parts}{parts.before}<button class="toast-link" onclick={parts.run}>{parts.text}</button>{parts.after}{:else}{toast.message}{/if}
</div>
