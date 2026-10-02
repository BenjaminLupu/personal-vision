<script lang="ts">
  import { onMount } from "svelte";
  import AppShell from "$lib/components/shell/AppShell.svelte";
  import { startProjectSession } from "$lib/project/session";

  onMount(() => {
    const stopped = startProjectSession();
    return () => void stopped.then((stop) => stop());
  });
</script>

<AppShell />
