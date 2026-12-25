// The drawing of the marker "where I am" (B45): an oval laid flat with a small flag planted in it ("I stopped here"), on the 24-point grid
// and with the round 2-point stroke of the other icons (Lucide). One place for the shape: the icon of Icon.svelte (titles, navigation) and the
// marker of the margin of the page (bookmarkPlugin.ts, drawn by hand because the widget is not a component) both read it.
export const MARKER_SHAPE: readonly { tag: "ellipse" | "path"; attrs: Record<string, string> }[] = [
  { tag: "ellipse", attrs: { cx: "12", cy: "19", rx: "9", ry: "3" } },
  { tag: "path", attrs: { d: "M12 19V3" } },
  { tag: "path", attrs: { d: "M12 3h8l-2.5 3.5L20 10h-8" } }
];
