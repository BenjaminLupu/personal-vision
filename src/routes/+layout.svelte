<script lang="ts">
  import "../app.css";
  import { theme } from "$lib/stores/theme.svelte";
  import MainMenu from "$lib/components/shell/MainMenu.svelte";
  import SettingsDialog from "$lib/components/shell/SettingsDialog.svelte";
  import ContextMenu from "$lib/components/ContextMenu.svelte";
  import Toast from "$lib/components/Toast.svelte";

  let { children } = $props();

  $effect(() => {
    document.documentElement.dataset.theme = theme.dark ? "dark" : "light";
  });
</script>

{@render children()}

<MainMenu />
<SettingsDialog />
<ContextMenu />
<Toast />
