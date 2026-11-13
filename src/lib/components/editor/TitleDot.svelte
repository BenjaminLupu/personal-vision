<script lang="ts">
  // The marker "where I am" on a title (a scene, a chapter or a part): the same arrow down onto a line as in the text, in the left margin of
  // the page, at the height of the title. A double click on it, or the menu of a right click, takes it off.
  import Icon from "$lib/components/Icon.svelte";
  import { bookmark } from "$lib/stores/bookmark.svelte";
  import { bookmarkMenu } from "$lib/bookmark/menu";
  import { t } from "$lib/i18n";
</script>

<span class="bm-anchor" contenteditable="false">
  <span
    class="bm-dot"
    role="button"
    tabindex="-1"
    title={t("Where I am: the project opens here. Double-click to take it off.")}
    ondblclick={(e) => {
      e.preventDefault();
      e.stopPropagation();
      bookmark.clear();
    }}
    oncontextmenu={bookmarkMenu}
    onmousedown={(e) => e.preventDefault()}
    onkeydown={() => {}}
  ><Icon name="marker" size={18} /></span>
</span>

<style>
  /* out of the flow of the line: the title does not move (an inline anchor leaves a space before the number or the title) */
  .bm-anchor {
    position: absolute;
    left: 0;
    top: 0;
    width: 0;
    height: 0;
    text-indent: 0;
  }
  .bm-dot {
    position: absolute;
    left: -53px;
    /* the middle of the first line of the title: a scene is in the font of the text, whose line is much taller than its letters (1 em or so), a chapter
       or a part has 1.2 (the first value, 0.6 em, is for an engine that does not know the unit "lh") */
    top: calc(0.6em - 9px);
    top: calc(0.5lh - 9px);
    width: 18px;
    height: 18px;
    color: var(--marker-hover); /* the strong blue, as in the text and in the navigation */
    --attn: var(--marker-hover);
    cursor: pointer;
  }
  .bm-dot :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
