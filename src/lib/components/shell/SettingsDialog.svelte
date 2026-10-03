<script lang="ts">
  import { t } from "$lib/i18n";
  // Réglages (menu ☰): the settings of this device, in a window over the page. Each change counts at once;
  // the window closes with Valider, its cross, Échap, or a click beside it (the changes are already in).
  import Icon from "$lib/components/Icon.svelte";
  import { LANGUAGES, settings, type Language } from "$lib/stores/settings.svelte";

  let authorEl: HTMLInputElement | undefined = $state();
  $effect(() => {
    if (settings.open) authorEl?.focus();
  });
</script>

<svelte:window
  onkeydown={(e) => {
    if (settings.open && e.key === "Escape") {
      e.preventDefault();
      settings.open = false;
    }
  }}
/>

{#if settings.open}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="back" onmousedown={(e) => e.target === e.currentTarget && (settings.open = false)}>
    <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <div class="head">
        <h2 id="settings-title">{t("Réglages")}</h2>
        <button class="icon-btn" title={t("Fermer")} aria-label={t("Fermer")} onclick={() => (settings.open = false)}><Icon name="x" size={16} /></button>
      </div>

      <div class="field">
        <label for="set-author">{t("Auteur")}</label>
        <input
          id="set-author"
          type="text"
          spellcheck="false"
          autocomplete="off"
          placeholder={t("Votre nom")}
          bind:this={authorEl}
          value={settings.author}
          oninput={(e) => settings.setAuthor(e.currentTarget.value)}
        />
        <span class="hint">{t("Inscrit dans les propriétés du fichier Word exporté, pour tous vos projets sur cet appareil.")}</span>
      </div>

      <div class="field">
        <label for="set-language">{t("Langue de l’interface")}</label>
        <select id="set-language" value={settings.language} onchange={(e) => settings.setLanguage(e.currentTarget.value as Language)}>
          {#each LANGUAGES as l (l.code)}
            <option value={l.code} disabled={!l.available}>{l.label}{l.available ? "" : " " + t("(traduction à venir)")}</option>
          {/each}
        </select>
      </div>

      <div class="foot"><button class="btn primary" onclick={() => (settings.open = false)}>{t("Valider", undefined, "réglages")}</button></div>
    </div>
  </div>
{/if}

<style>
  .back {
    position: fixed;
    inset: 0;
    z-index: 80;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0, 0, 0, 0.35);
  }
  .dialog {
    width: min(420px, calc(100vw - 32px));
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 16px 20px 20px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    box-shadow: var(--shadow);
    font-family: var(--ui-font);
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h2 {
    margin: 0;
    font-size: 15px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  label {
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
  }
  input,
  select {
    padding: 6px 8px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--canvas);
    color: var(--text);
    font: inherit;
  }
  input:focus,
  select:focus {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .foot {
    display: flex;
    justify-content: flex-end;
  }
  .hint {
    font-size: 12px;
    color: var(--muted);
  }
</style>
