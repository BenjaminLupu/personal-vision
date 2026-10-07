// The language of the interface (GUIDE.md, Langue). The text of the interface is written in English in the code;
// `t("…")` is that English text, which is shown as it is in English and looked up in the catalog of the chosen
// language otherwise (`lang/fr.po`). A text with a number in it has two forms (`tn`). `{name}` in a text is
// replaced by the value given with it. Choosing another language changes the screen at once, because `t`
// reads the setting. A language is added with a catalog of its own and an entry in `catalogs` below.
import { settings, type Language } from "$lib/stores/settings.svelte";
import { keyOf, parsePo, type Catalog } from "./po";
import frPo from "./lang/fr.po?raw";

// English is the text of the code: it has no catalog.
const catalogs: Record<Language, Catalog> = { en: new Map(), fr: parsePo(frPo) };

/** Which form of a text with a number is used: French counts 0 and 1 as one, English only 1. */
export const pluralIndex = (language: Language, n: number): 0 | 1 => (language === "fr" ? (n < 2 ? 0 : 1) : n === 1 ? 0 : 1);

function fill(text: string, params?: Record<string, string | number>): string {
  return params ? text.replace(/\{(\w+)\}/g, (whole, key: string) => (key in params ? String(params[key]) : whole)) : text;
}

/** A text of the interface, in the language chosen. `context` tells apart two meanings of the same English text. */
export function t(english: string, params?: Record<string, string | number>, context?: string): string {
  return fill(catalogs[settings.language].get(keyOf(english, context))?.forms[0] || english, params);
}

/** A text with a number: `tn(n, "{n} change", "{n} changes")`; `{n}` is filled in. */
export function tn(n: number, singular: string, plural: string, params?: Record<string, string | number>): string {
  const language = settings.language;
  const entry = catalogs[language].get(singular);
  // with no translation, the English of the code is shown, and it counts the English way
  const text = entry ? entry.forms[pluralIndex(language, n)] || entry.forms[0] : n === 1 ? singular : plural;
  return fill(text, { n, ...params });
}

/** For the tests: the catalog of a language. */
export const catalogOf = (language: Language): Catalog => catalogs[language];
