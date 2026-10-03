// The language of the interface (GUIDE.md, Langue). The text of the interface is written in French in the code;
// `t("…")` is that French text, which is shown as it is in French and looked up in the catalog of the chosen
// language otherwise (`lang/en.po`). A text with a number in it has two forms (`tn`). `{name}` in a text is
// replaced by the value given with it. Choosing another language changes the screen at once, because `t`
// reads the setting.
import { settings, type Language } from "$lib/stores/settings.svelte";
import { keyOf, parsePo, type Catalog } from "./po";
import enPo from "./lang/en.po?raw";

const catalogs: Record<Language, Catalog> = { fr: new Map(), en: parsePo(enPo) };

/** Which form of a text with a number is used: French counts 0 and 1 as one, English only 1. */
export const pluralIndex = (language: Language, n: number): 0 | 1 => (language === "en" ? (n === 1 ? 0 : 1) : n < 2 ? 0 : 1);

function fill(text: string, params?: Record<string, string | number>): string {
  return params ? text.replace(/\{(\w+)\}/g, (whole, key: string) => (key in params ? String(params[key]) : whole)) : text;
}

/** A text of the interface, in the language chosen. `context` tells apart two meanings of the same French text. */
export function t(french: string, params?: Record<string, string | number>, context?: string): string {
  return fill(catalogs[settings.language].get(keyOf(french, context))?.forms[0] || french, params);
}

/** A text with a number: `tn(n, "{n} modification", "{n} modifications")`; `{n}` is filled in. */
export function tn(n: number, singular: string, plural: string, params?: Record<string, string | number>): string {
  const language = settings.language;
  const entry = catalogs[language].get(singular);
  const index = pluralIndex(language, n);
  const text = entry ? (entry.forms[index] || entry.forms[0]) : index === 0 ? singular : plural;
  return fill(text, { n, ...params });
}

/** For the tests: the catalog of a language. */
export const catalogOf = (language: Language): Catalog => catalogs[language];
