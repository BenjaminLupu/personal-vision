<script lang="ts">
  import { t } from "$lib/i18n";
  // The banner above the page while Claude works on the text (GUIDE.md, Claude): the text is read-only,
  // and the author can take it back at any time ("Reprendre la main"), after a question.
  import Icon from "$lib/components/Icon.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";

  let confirming = $state(false);

  // the question goes away with the lock
  $effect(() => {
    if (!exchange.locked) confirming = false;
  });
</script>

{#if exchange.locked}
  <div class="claude-banner" role="status" aria-live="polite">
    <Icon name="lock" size={15} class="lock" />
    {#if confirming}
      <div class="msg">
        <b>{t("Reprendre la main ?")}</b>
        <div class="sub">{t("Claude sera prévenu et s’arrêtera. Ce qu’il a déjà proposé est conservé.")}</div>
      </div>
      <button class="btn primary" onclick={() => void exchange.takeBack()}>{t("Reprendre")}</button>
      <button class="btn" onclick={() => (confirming = false)}>{t("Continuer à attendre")}</button>
    {:else}
      <div class="msg">
        <b>{t("Claude travaille sur votre texte")}</b>{#if exchange.lock?.task}&nbsp;— {exchange.lock.task}{/if}
        <div class="sub">{t("Le texte est en lecture seule. Vous pouvez le lire, mais pas le modifier.")}</div>
      </div>
      <button class="btn" onclick={() => (confirming = true)}>{t("Reprendre la main")}</button>
    {/if}
  </div>
{/if}

<style>
  /* sticky inside the editor, flush with its edges (the editor has 32px / 20px of padding) */
  .claude-banner {
    position: sticky;
    top: -32px;
    z-index: 40;
    margin: -32px -20px 28px;
    padding: 10px 20px;
    display: flex;
    align-items: center;
    gap: 12px;
    background: var(--chg-soft);
    color: var(--text);
    border-bottom: 1px solid color-mix(in srgb, var(--chg) 45%, transparent);
    font: 13px/1.4 var(--ui-font);
  }
  .claude-banner :global(.lock) {
    flex: none;
    color: var(--chg);
  }
  .msg {
    flex: 1;
    min-width: 0;
  }
  .msg b {
    font-weight: 600;
  }
  .sub {
    color: var(--muted);
    font-size: 12px;
  }
</style>
