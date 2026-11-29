<script lang="ts">
  import { t, tn } from "$lib/i18n";
  // Claude's work on the project: what it is doing now (the text is read-only meanwhile), how its last
  // stretch of work ended, and the skill to give to Claude Desktop so that it knows how to work here.
  import { exchange } from "$lib/stores/exchange.svelte";
  import { rightTabs } from "$lib/stores/rightTabs.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import * as api from "$lib/project/api";
  import { doc } from "$lib/stores/document.svelte";
  import { settings } from "$lib/stores/settings.svelte";

  let confirming = $state(false);
  $effect(() => {
    if (!exchange.locked) confirming = false;
  });

  const lock = $derived(exchange.lock);
  const pending = $derived(exchange.placed.length);

  const clock = (iso: string | undefined) => {
    const t = iso ? new Date(iso) : null;
    return t && !Number.isNaN(t.getTime()) ? t.toLocaleTimeString(settings.language === "en" ? "en-US" : "fr-FR", { hour: "2-digit", minute: "2-digit" }) : "";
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
    exchange.ending?.how === "taken" ? t("You have taken over") : exchange.ending?.how === "expired" ? t("Claude stopped") : t("Claude has finished")
  );
  const endNote = $derived.by(() => {
    const how = exchange.ending?.how;
    const waiting = pending ? tn(pending, "{n} change to review.", "{n} changes to review.") : t("No changes waiting.");
    if (how === "taken") return t("Claude has been told and stops. The proposals already left are kept.") + " " + waiting;
    if (how === "expired") return t("The lock ran out without Claude lifting it: the text can be edited again.") + " " + waiting;
    return t("The text can be edited again.") + " " + waiting;
  });

  /** The folder of the open project, copied to put in the request to Claude: it is the surest way to tell it which project. */
  async function copyFolder() {
    if (!doc.project) return;
    try {
      await api.clipboardWrite(doc.project.path);
      toast.show(t("Project folder copied."));
    } catch (e) {
      toast.show(t("Clipboard not available — {error}", { error: api.describeError(e) }));
    }
  }

  /** The zip of the skill, saved where the author chooses, to import in Claude Desktop. */
  async function saveSkill() {
    try {
      const path = await api.pickSkillFile();
      if (!path) return;
      await api.exportSkill(path);
      toast.show(t("Skill saved: now import it into Claude Desktop."));
    } catch (e) {
      toast.show(api.describeError(e));
    }
  }
</script>

<div class="panel-section">
  <div class="panel-section-label">{t("Claude")}</div>

  {#if exchange.locked}
    <div class="state">
      <div class="line"><span class="dot pulse"></span><b>{t("Claude is working on your text")}</b></div>
      {#if lock?.task}<div class="task">{lock.task}</div>{/if}
      <div class="meta">
        {#if clock(lock?.started)}{t("Started at {time}", { time: clock(lock?.started) })}&nbsp;·&nbsp;{/if}{t("{elapsed} elapsed", { elapsed })}
      </div>
      <p class="note">
        {t("The text is read-only meanwhile: you can read it and move around in it. If Claude stops, the lock lifts by itself in {minutes} min.", { minutes: expiresIn })}
      </p>
      {#if confirming}
        <p class="note"><b>{t("Take back control?")}</b> {t("Claude will be told and will stop. What it has already proposed is kept.")}</p>
        <div class="center-actions both">
          <button class="btn primary" onclick={() => void exchange.takeBack()}>{t("Take over")}</button>
          <button class="btn" onclick={() => (confirming = false)}>{t("Keep waiting")}</button>
        </div>
      {:else}
        <div class="center-actions"><button class="btn" onclick={() => (confirming = true)}>{t("Take back control")}</button></div>
      {/if}
    </div>
  {:else if exchange.ending}
    <div class="state">
      <div class="line"><span class="dot ok"></span><b>{endTitle}</b></div>
      <p class="note">{endNote}</p>
      {#if pending}
        <div class="center-actions"><button class="btn primary" onclick={() => rightTabs.openTab("changes")}>{t("See the changes")}</button></div>
      {/if}
    </div>
  {:else}
    <div class="state">
      <div class="line"><span class="dot ok"></span><b>{t("Ready")}</b></div>
      <p class="note">
        {t("Claude can work on this project. In Claude Desktop, ask it for example: “Read chapter 2 again and lighten the style.”")}
        {#if pending}<br /><b>{tn(pending, "{n} change", "{n} changes")}</b> {tn(pending, "from Claude is waiting for your opinion.", "from Claude are waiting for your opinion.")}{/if}
      </p>
      {#if pending}
        <div class="center-actions"><button class="btn" onclick={() => rightTabs.openTab("changes")}>{t("See the changes")}</button></div>
      {/if}
    </div>
  {/if}
</div>

{#if doc.project}
  <div class="panel-section">
    <div class="panel-section-label">{t("Project folder")}</div>
    <div class="folder" title={doc.project.path}>{doc.project.path}</div>
    <p class="note">{t("Give this folder in your request to Claude Desktop: it will know which project to read.")}</p>
    <div class="actions"><button class="btn" onclick={() => void copyFolder()}>{t("Copy the folder")}</button></div>
  </div>
{/if}

<div class="panel-section">
  <div class="panel-section-label">{t("PersonalVision skill")}</div>
  <p class="note">{t("The skill teaches Claude to read your project and to propose changes to you, without ever writing in your chapters itself.")}</p>
  <div class="actions"><button class="btn primary" onclick={() => void saveSkill()}>{t("Save the skill for Claude Desktop…")}</button></div>
  <ol class="steps">
    <li>{t("Save the file")} <b>personalvision-skill.zip</b>.</li>
    <li>{t("In Claude Desktop:")} <b>{t("Customize › Skills › + › Create skill › Upload a skill")}</b>{t(", then choose this file.")}</li>
    <li>{t("Open this project in Claude Desktop and ask what you like.")}</li>
  </ol>
  <p class="note">{t("If you have already imported the skill and PersonalVision has been updated, save it and import it again. If replacing it fails, delete the old skill first.")}</p>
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
