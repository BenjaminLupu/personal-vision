<script lang="ts">
  // The pictos of the actions (validate, delete, refuse, open again): a fine line, straight strokes and sharp angles, in the spirit of the
  // frames of the switches and the arrows. They take the colour of the text (`currentColor`).
  let { name, size = 16 }: { name: "check" | "trash" | "x" | "undo" | "edit"; size?: number } = $props();

  const PATHS = {
    check: "M2.5 8.5 6 12 13.5 4",
    trash: "M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.5 6.5v5M9.5 6.5v5",
    x: "M3 3l10 10M13 3 3 13",
    undo: "M6 3 2.5 6.5 6 10M2.5 6.5H10a3.5 3.5 0 0 1 0 7H7",
    edit: "M3 13v-2.5L10.5 3 13 5.5 5.5 13H3zM9 4.5 11.5 7"
  } as const;
</script>

<svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="butt" stroke-linejoin="miter" aria-hidden="true">
  <path d={PATHS[name]} />
</svg>
