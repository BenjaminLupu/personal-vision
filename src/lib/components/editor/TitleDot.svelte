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
  .bm-anchor {
    display: inline-block;
    width: 0;
    height: 0;
    text-indent: 0;
  }
  .bm-dot {
    position: absolute;
    left: -53px;
    top: calc(0.6em - 9px); /* the middle of the first line of the title */
    width: 18px;
    height: 18px;
    color: var(--marker-hover); /* the strong blue, as in the text and in the navigation */
    cursor: pointer;
    font-size: 16px;
    font-weight: 400;
  }
  .bm-dot :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
