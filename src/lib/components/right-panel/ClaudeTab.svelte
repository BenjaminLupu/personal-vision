<script lang="ts">
  // Claude's work on the project: what it is doing now (the text is read-only meanwhile), how its last
  // stretch of work ended, and the skill to give to Claude Desktop so that it knows how to work here.
  import { exchange } from "$lib/stores/exchange.svelte";
  import { rightTabs } from "$lib/stores/rightTabs.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import * as api from "$lib/project/api";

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
    const t = lock ? Date.parse(lock.expires) : NaN;
    return Number.isNaN(t) ? 0 : Math.max(0, Math.ceil((t - exchange.now) / 60000));
  });

  const endTitle = $derived(
    exchange.ending?.how === "taken" ? "Vous avez repris la main" : exchange.ending?.how === "expired" ? "Claude s’est interrompu" : "Claude a terminé"
  );
  const endNote = $derived.by(() => {
    const how = exchange.ending?.how;
    const waiting = pending ? `${pending} modification${pending > 1 ? "s" : ""} à examiner.` : "Aucune modification en attente.";
    if (how === "taken") return `Claude a été prévenu et s’arrête. Les propositions déjà déposées sont conservées. ${waiting}`;
    if (how === "expired") return `Le verrou a expiré sans que Claude le lève : le texte est de nouveau modifiable. ${waiting}`;
    return `Le texte est de nouveau modifiable. ${waiting}`;
  });

  /** The zip of the skill, saved where the author chooses, to import in Claude Desktop. */
  async function saveSkill() {
    try {
      const path = await api.pickSkillFile();
      if (!path) return;
      await api.exportSkill(path);
      toast.show("Skill enregistré : importez-le maintenant dans Claude Desktop.");
    } catch (e) {
      toast.show(api.describeError(e));
    }
  }
</script>

<div class="panel-section">
  <div class="panel-section-label">Claude</div>

  {#if exchange.locked}
    <div class="state">
      <div class="line"><span class="dot pulse"></span><b>Claude travaille sur votre texte</b></div>
      {#if lock?.task}<div class="task">{lock.task}</div>{/if}
      <div class="meta">
        {#if clock(lock?.started)}Démarré à {clock(lock?.started)}&nbsp;· {/if}{elapsed} écoulées
      </div>
      <p class="note">
        Le texte est en lecture seule pendant ce temps : vous pouvez le lire et le parcourir. Si Claude s’interrompt, le verrou se lève seul dans {expiresIn} min.
      </p>
      {#if confirming}
        <p class="note"><b>Reprendre la main ?</b> Claude sera prévenu et s’arrêtera. Ce qu’il a déjà proposé est conservé.</p>
        <div class="center-actions both">
          <button class="btn primary" onclick={() => void exchange.takeBack()}>Reprendre</button>
          <button class="btn" onclick={() => (confirming = false)}>Continuer à attendre</button>
        </div>
      {:else}
        <div class="center-actions"><button class="btn" onclick={() => (confirming = true)}>Reprendre la main</button></div>
      {/if}
    </div>
  {:else if exchange.ending}
    <div class="state">
      <div class="line"><span class="dot ok"></span><b>{endTitle}</b></div>
      <p class="note">{endNote}</p>
      {#if pending}
        <div class="center-actions"><button class="btn primary" onclick={() => rightTabs.openTab("changes")}>Voir les modifications</button></div>
      {/if}
    </div>
  {:else}
    <div class="state">
      <div class="line"><span class="dot ok"></span><b>Prêt</b></div>
      <p class="note">
        Claude peut travailler sur ce projet. Dans Claude Desktop, demandez-lui par exemple : « Relis le chapitre 2 et allège le style ».
        {#if pending}<br /><b>{pending} modification{pending > 1 ? "s" : ""}</b> de Claude {pending > 1 ? "attendent" : "attend"} votre avis.{/if}
      </p>
      {#if pending}
        <div class="center-actions"><button class="btn" onclick={() => rightTabs.openTab("changes")}>Voir les modifications</button></div>
      {/if}
    </div>
  {/if}
</div>

<div class="panel-section">
  <div class="panel-section-label">Skill PersonalVision</div>
  <p class="note">Le skill apprend à Claude à lire votre projet et à vous proposer des modifications, sans jamais écrire lui-même dans vos chapitres.</p>
  <div class="actions"><button class="btn primary" onclick={() => void saveSkill()}>Enregistrer le skill pour Claude Desktop…</button></div>
  <ol class="steps">
    <li>Enregistrez le fichier <b>personalvision-skill.zip</b>.</li>
    <li>Dans Claude Desktop : <b>Paramètres › Fonctionnalités › Skills</b>, puis importez ce fichier.</li>
    <li>Ouvrez ce projet dans Claude Desktop et demandez ce que vous voulez.</li>
  </ol>
  <p class="note">Si vous avez déjà importé le skill et que PersonalVision a été mis à jour, enregistrez-le et importez-le de nouveau.</p>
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
