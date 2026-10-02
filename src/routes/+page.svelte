<script lang="ts">
  // Phase 0 smoke test: proves the design tokens, the two fonts, and the Icon
  // entry point work end to end. Replaced by the real shell in Phase 1 —
  // see PLAN-DEV.md (003-markdown-editor/PLAN-DEV.md).
  import Icon from "$lib/components/Icon.svelte";

  let dark = $state(false);

  function toggleTheme() {
    dark = !dark;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }
</script>

<main class="smoke-test">
  <button class="btn" onclick={toggleTheme}>
    <Icon name={dark ? "sun" : "moon"} size={16} />
    Thème {dark ? "sombre" : "clair"}
  </button>

  <p class="ui-text">Texte d'interface (police système) — <Icon name="check" size={14} /> jetons OK</p>
  <p class="novel-text">Texte du roman (Times New Roman), pour comparaison des deux polices.</p>
</main>

<style>
  .smoke-test {
    padding: 24px;
    background: var(--canvas);
    color: var(--text);
    min-height: 100vh;
    font-family: var(--ui-font);
  }
  .btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border-radius: var(--radius);
    border: 1px solid var(--border);
    background: var(--surface);
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .btn:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
  .ui-text {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
  }
  .novel-text {
    font-family: var(--text-font);
    font-size: 16px;
  }
</style>
