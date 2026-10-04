<script lang="ts">
  import { t, tn } from "$lib/i18n";
  // Claude's work on the project: what it is doing now (the text is read-only meanwhile), how its last
  // stretch of work ended, and the skill to give to Claude Desktop so that it knows how to work here.
  import { exchange } from "$lib/stores/exchange.svelte";
  import { rightTabs } from "$lib/stores/rightTabs.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import * as api from "$lib/project/api";
  import { doc } from "$lib/stores/document.svelte";

  let confirming = $state(false);
  $effect(() => {
    if (!exchange.locked) confirming = false;
  });

  const lock = $derived(exchange.lock);
  const pending = $derived(exchange.placed.length);

  const clock = (iso: string | undefined) => {
    const t = iso ? new Date(iso) : null;
    return t && !Number.isNaN(t.getTime()) ? t.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "";
  };
  const elapsed = $derived.by(() => {
    const started = lock ? Date.parse(lock.started) : NaN;
    if (Number.isNaN(started)) return "";
    const s = Math.max(0, Math.floor((exchange.now - started) / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  });
  const expiresIn = $derived.by(() => {
    const at = lock ? Date.parse(lock.expires) : NaN;
    return Number.isNaN(at) ? 0 : Math.max(0, Math.ceil((at - exchange.now) / 60000));
  });

  const endTitle = $derived(
    exchange.ending?.how === "taken" ? t("Vous avez repris la main") : exchange.ending?.how === "expired" ? t("Claude s’est interrompu") : t("Claude a terminé")
  );
  const endNote = $derived.by(() => {
    const how = exchange.ending?.how;
    const waiting = pending ? tn(pending, "{n} modification à examiner.", "{n} modifications à examiner.") : t("Aucune modification en attente.");
    if (how === "taken") return t("Claude a été prévenu et s’arrête. Les propositions déjà déposées sont conservées.") + " " + waiting;
    if (how === "expired") return t("Le verrou a expiré sans que Claude le lève : le texte est de nouveau modifiable.") + " " + waiting;
    return t("Le texte est de nouveau modifiable.") + " " + waiting;
  });

  /** The folder of the open project, copied to put in the request to Claude: it is the surest way to tell it which project. */
  async function copyFolder() {
    if (!doc.project) return;
    try {
      await api.clipboardWrite(doc.project.path);
      toast.show(t("Dossier du projet copié."));
    } catch (e) {
      toast.show(t("Presse-papiers inaccessible — {error}", { error: api.describeError(e) }));
    }
  }

  /** The zip of the skill, saved where the author chooses, to import in Claude Desktop. */
  async function saveSkill() {
    try {
      const path = await api.pickSkillFile();
      if (!path) return;
      await api.exportSkill(path);
      toast.show(t("Skill enregistré : importez-le maintenant dans Claude Desktop."));
    } catch (e) {
      toast.show(api.describeError(e));
    }
  }
</script>

<div class="panel-section">
  <div class="panel-section-label">{t("Claude")}</div>

  {#if exchange.locked}
    <div class="state">
      <div class="line"><span class="dot pulse"></span><b>{t("Claude travaille sur votre texte")}</b></div>
      {#if lock?.task}<div class="task">{lock.task}</div>{/if}
      <div class="meta">
        {#if clock(lock?.started)}{t("Démarré à {time}", { time: clock(lock?.started) })}&nbsp;·&nbsp;{/if}{t("{elapsed} écoulées", { elapsed })}
      </div>
      <p class="note">
        {t("Le texte est en lecture seule pendant ce temps : vous pouvez le lire et le parcourir. Si Claude s’interrompt, le verrou se lève seul dans {minutes} min.", { minutes: expiresIn })}
      </p>
      {#if confirming}
        <p class="note"><b>{t("Reprendre la main ?")}</b> {t("Claude sera prévenu et s’arrêtera. Ce qu’il a déjà proposé est conservé.")}</p>
        <div class="center-actions both">
          <button class="btn primary" onclick={() => void exchange.takeBack()}>{t("Reprendre")}</button>
          <button class="btn" onclick={() => (confirming = false)}>{t("Continuer à attendre")}</button>
        </div>
      {:else}
        <div class="center-actions"><button class="btn" onclick={() => (confirming = true)}>{t("Reprendre la main")}</button></div>
      {/if}
    </div>
  {:else if exchange.ending}
    <div class="state">
      <div class="line"><span class="dot ok"></span><b>{endTitle}</b></div>
      <p class="note">{endNote}</p>
      {#if pending}
        <div class="center-actions"><button class="btn primary" onclick={() => rightTabs.openTab("changes")}>{t("Voir les modifications")}</button></div>
      {/if}
    </div>
  {:else}
    <div class="state">
      <div class="line"><span class="dot ok"></span><b>{t("Prêt")}</b></div>
      <p class="note">
        {t("Claude peut travailler sur ce projet. Dans Claude Desktop, demandez-lui par exemple : « Relis le chapitre 2 et allège le style ».")}
        {#if pending}<br /><b>{tn(pending, "{n} modification", "{n} modifications")}</b> {tn(pending, "de Claude attend votre avis.", "de Claude attendent votre avis.")}{/if}
      </p>
      {#if pending}
        <div class="center-actions"><button class="btn" onclick={() => rightTabs.openTab("changes")}>{t("Voir les modifications")}</button></div>
      {/if}
    </div>
  {/if}
</div>

{#if doc.project}
  <div class="panel-section">
    <div class="panel-section-label">{t("Dossier du projet")}</div>
    <div class="folder" title={doc.project.path}>{doc.project.path}</div>
    <p class="note">{t("Indiquez ce dossier dans votre demande à Claude Desktop : il saura quel projet relire.")}</p>
    <div class="actions"><button class="btn" onclick={() => void copyFolder()}>{t("Copier le dossier")}</button></div>
  </div>
{/if}

<div class="panel-section">
  <div class="panel-section-label">{t("Skill PersonalVision")}</div>
  <p class="note">{t("Le skill apprend à Claude à lire votre projet et à vous proposer des modifications, sans jamais écrire lui-même dans vos chapitres.")}</p>
  <div class="actions"><button class="btn primary" onclick={() => void saveSkill()}>{t("Enregistrer le skill pour Claude Desktop…")}</button></div>
  <ol class="steps">
    <li>{t("Enregistrez le fichier")} <b>personalvision-skill.zip</b>.</li>
    <li>{t("Dans Claude Desktop :")} <b>{t("Paramètres › Fonctionnalités › Skills")}</b>{t(", puis importez ce fichier.")}</li>
    <li>{t("Ouvrez ce projet dans Claude Desktop et demandez ce que vous voulez.")}</li>
  </ol>
  <p class="note">{t("Si vous avez déjà importé le skill et que PersonalVision a été mis à jour, enregistrez-le et importez-le de nouveau.")}</p>
</div>

<style>
  .state {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .line {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .dot {
    flex: none;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--faint);
  }
  .dot.ok {
    background: var(--ok);
  }
  .dot.pulse {
    background: var(--chg);
    animation: pulse 1.4s ease-in-out infinite;
  }
  @keyframes pulse {
    0%,
    100% {
      box-shadow: 0 0 0 0 color-mix(in srgb, var(--chg) 55%, transparent);
    }
    50% {
      box-shadow: 0 0 0 6px color-mix(in srgb, var(--chg) 0%, transparent);
    }
  }
  .task {
    font-size: 14px;
    font-weight: 600;
  }
  .meta,
  .note {
    margin: 0;
    font-size: 12px;
    line-height: 1.5;
    color: var(--muted);
  }
  .both {
    gap: 8px;
  }
  .actions {
    display: flex;
    flex-direction: column;
    align-items: stretch;
  }
  .actions .btn {
    justify-content: center;
  }
  .folder {
    font-family: var(--text-font);
    font-size: 12px;
    word-break: break-all;
    padding: 6px 8px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    user-select: all;
  }
  .steps {
    margin: 0;
    padding-left: 18px;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.5;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .steps b {
    color: var(--text);
    font-weight: 600;
  }
</style>
