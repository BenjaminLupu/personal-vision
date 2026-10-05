<script lang="ts">
  // PersonalVision's own mark (an eye) — not a Lucide icon, so it lives outside
  // the Icon.svelte entry point. Restored to the eye alone in GUIDE.md's
  // journal entry 77 (the earlier pencil-and-line version was reverted).
  let { size = 20, class: className = "" }: { size?: number; class?: string } = $props();
</script>

<svg
  class={className}
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.7"
  stroke-linecap="round"
  stroke-linejoin="round"
>
  <!-- the parts have classes so that a parent can animate them (the title bar does, on hover) -->
  <g class="eye-all">
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle class="eye-pupil" cx="12" cy="12" r="3" fill="var(--accent)" stroke="none" />
  </g>
</svg>
