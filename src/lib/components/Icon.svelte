<script lang="ts" module>
  import type { Component } from "svelte";
  import type { LucideProps } from "@lucide/svelte";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import X from "@lucide/svelte/icons/x";
  import Check from "@lucide/svelte/icons/check";
  import CloudOff from "@lucide/svelte/icons/cloud-off";
  import Type from "@lucide/svelte/icons/type";
  import Square from "@lucide/svelte/icons/square";
  import Minus from "@lucide/svelte/icons/minus";
  import Moon from "@lucide/svelte/icons/moon";
  import Sun from "@lucide/svelte/icons/sun";
  import Plus from "@lucide/svelte/icons/plus";
  import Search from "@lucide/svelte/icons/search";
  import Sparkles from "@lucide/svelte/icons/sparkles";
  import Wifi from "@lucide/svelte/icons/wifi";
  import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
  import Target from "@lucide/svelte/icons/target";
  import BookOpen from "@lucide/svelte/icons/book-open";
  import Dot from "@lucide/svelte/icons/dot";
  import ArrowUp from "@lucide/svelte/icons/arrow-up";

  // Single entry point for icons (see GUIDE.md, Stack technique): every other
  // component asks <Icon name="..."/> for a picto, never a library import
  // directly. Swapping icon libraries later only means rewriting this map.
  const icons = {
    down: ChevronDown,
    left: ChevronLeft,
    right: ChevronRight,
    x: X,
    check: Check,
    "cloud-off": CloudOff,
    format: Type,
    max: Square,
    min: Minus,
    moon: Moon,
    sun: Sun,
    plus: Plus,
    search: Search,
    spark: Sparkles,
    wifi: Wifi,
    warn: TriangleAlert,
    target: Target,
    book: BookOpen,
    dot: Dot,
    "arrow-up": ArrowUp
  } satisfies Record<string, Component<LucideProps>>;

  export type IconName = keyof typeof icons;
</script>

<script lang="ts">
  let { name, ...rest }: { name: IconName } & LucideProps = $props();
  const Comp = $derived(icons[name]);
</script>

<Comp {...rest} />
