// The models the assistant can use (GUIDE.md, E): only those whose request the application knows how
// to build, with the effort levels each one has. The list the API returns is intersected with this one,
// so a model that appears there but is not known here is never offered.

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export type ModelSpec = {
  id: string;
  label: string;
  /** The effort levels of the model, from the lowest; none for a model that has no such setting. */
  efforts: Effort[] | null;
  defaultEffort: Effort | null;
};

const LEVELS: Effort[] = ["low", "medium", "high", "xhigh", "max"];

export const KNOWN_MODELS: ModelSpec[] = [
  { id: "claude-sonnet-5-5", label: "Sonnet 5.5", efforts: LEVELS, defaultEffort: "medium" },
  { id: "claude-opus-5-5", label: "Opus 5.5", efforts: LEVELS, defaultEffort: "medium" },
  { id: "claude-fable-5-1", label: "Fable 5.1", efforts: LEVELS, defaultEffort: "medium" },
  { id: "claude-haiku-4-5", label: "Haiku 4.5", efforts: null, defaultEffort: null }
];

export const DEFAULT_MODEL = "claude-sonnet-5-5";

export const EFFORT_LABELS: Record<Effort, string> = {
  low: "Faible",
  medium: "Moyen",
  high: "Élevé",
  xhigh: "Très élevé",
  max: "Maximal"
};

export const specOf = (id: string): ModelSpec | undefined => KNOWN_MODELS.find((m) => m.id === id);

/** The models to offer: those the API lists that are known here (all the known ones when the list is unavailable). */
export function offeredModels(listed: string[] | null): ModelSpec[] {
  if (!listed) return KNOWN_MODELS;
  const found = KNOWN_MODELS.filter((m) => listed.includes(m.id));
  return found.length ? found : KNOWN_MODELS;
}

/** The effort to use with a model: the one asked for if the model has it, else the model's default, else none. */
export function effortFor(modelId: string, wanted: Effort | null): Effort | null {
  const spec = specOf(modelId);
  if (!spec?.efforts) return null;
  return wanted && spec.efforts.includes(wanted) ? wanted : spec.defaultEffort;
}
