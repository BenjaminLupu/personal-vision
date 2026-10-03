// The project's own settings, `resources/project.yaml` (GUIDE.md, section 4): for now its
// title, which is optional. An empty title is the same as no file.
import { parse, stringify } from "yaml";

/** The title in a `project.yaml`; empty when the file is missing, unreadable or has none. */
export function parseProjectMeta(text: string | null | undefined): { title: string } {
  if (!text) return { title: "" };
  try {
    const title = (parse(text) as { title?: unknown } | null)?.title;
    return { title: typeof title === "string" ? title : "" };
  } catch {
    return { title: "" };
  }
}

export function serializeProjectMeta(title: string): string {
  return stringify({ title });
}
