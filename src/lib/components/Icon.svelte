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
  import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
  import Lock from "@lucide/svelte/icons/lock";
  import FileCheck from "@lucide/svelte/icons/file-check";
  import BookOpen from "@lucide/svelte/icons/book-open";
  import BookA from "@lucide/svelte/icons/book-a";
  import Dot from "@lucide/svelte/icons/dot";
  import Trash from "@lucide/svelte/icons/trash-2";
  import SquareDashed from "@lucide/svelte/icons/square-dashed";
  import Quote from "@lucide/svelte/icons/quote";
  import ArrowDownToLine from "@lucide/svelte/icons/arrow-down-to-line";
  import List from "@lucide/svelte/icons/list";
  import FolderOpen from "@lucide/svelte/icons/folder-open";
  import Copy from "@lucide/svelte/icons/copy";
  import MessageSquare from "@lucide/svelte/icons/message-square";
  import Undo from "@lucide/svelte/icons/undo-2";
  import Target from "@lucide/svelte/icons/target";
  import Superscript from "@lucide/svelte/icons/superscript";
  import Megaphone from "@lucide/svelte/icons/megaphone";
  import VoiceLow from "@lucide/svelte/icons/volume-1";
  import NoteGlyph from "$lib/components/NoteGlyph.svelte";
  import ClaudeGlyph from "$lib/components/ClaudeGlyph.svelte";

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
    claude: ClaudeGlyph,
    warn: TriangleAlert,
    lock: Lock,
    diff: FileCheck,
    book: BookOpen,
    dictionary: BookA,
    dot: Dot,
    trash: Trash,
    raw: SquareDashed,
    quote: Quote,
    marker: ArrowDownToLine,
    list: List,
    folder: FolderOpen,
    copy: Copy,
    comment: MessageSquare,
    undo: Undo,
    target: Target,
    superscript: Superscript,
    megaphone: Megaphone,
    "voice-low": VoiceLow,
    note: NoteGlyph
  } satisfies Record<string, Component<LucideProps>>;

  export type IconName = keyof typeof icons;
</script>

<script lang="ts">
  let { name, ...rest }: { name: IconName } & LucideProps = $props();
  const Comp = $derived(icons[name]);
</script>

<Comp {...rest} />
