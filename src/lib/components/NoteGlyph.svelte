<script lang="ts">
  // The picto of the tab of the notes: a letter with a superscript number, as a call of a note reads in the text. It goes through the
  // icon map (Icon.svelte) like the others, and takes the colour of the text.
  let { size = 18 }: { size?: number | string } = $props();
</script>

<span class="glyph" style="font-size:{typeof size === 'number' ? size : parseFloat(size)}px" aria-hidden="true">N<sup>1</sup></span>

<style>
  .glyph {
    display: inline-block;
    font-family: var(--text-font);
    font-weight: 600;
    line-height: 1;
    letter-spacing: 0;
  }
  .glyph sup {
    font-family: var(--ui-font);
    font-size: 0.55em;
    font-weight: 700;
    vertical-align: super;
    margin-left: 1px;
  }
</style>
