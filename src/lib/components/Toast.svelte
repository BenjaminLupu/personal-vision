<script lang="ts">
  import { toast } from "$lib/stores/toast.svelte";
</script>

<div class="toast" class:show={toast.visible} role="status" aria-live="polite">
  {toast.message}
</div>
