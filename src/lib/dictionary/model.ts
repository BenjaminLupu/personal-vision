// The French dictionary of the Dictionary tab: what the backend gives for a word (`dictionary.rs`) and how it is shown. The tags are those of Grammalecte
// (`nom mas sg`, `v1 ipre 3sg`…): this turns them into words, and builds the tables of the forms (conjugation, gender and number).
import { t } from "$lib/i18n";

/** A form of a word: its tags, its index of frequency (0 to 9) and the variant of the spelling it belongs to ("" for all, "R" rectified 1990, "X" rare). */
export type Form = { form: string; tags: string; freq: number; variant: string };
export type SynonymGroup = { category: string; words: string[] };
/** A lemma that the word looked up is a form of. */
export type Card = { lemma: string; hits: Form[]; forms: Form[]; synonyms: SynonymGroup[] };
export type Lookup = { query: string; cards: Card[]; suggestions: string[] };

const words = (tags: string) => tags.split(/\s+/).filter(Boolean);
const isVerbTag = (tags: string) => /^v[123]$/.test(words(tags)[0] ?? "");

/** The kind of word that a form is: the first of its tags, or what a grammatical word ("mg") is. */
export function kindOf(tags: string): string {
  const w = words(tags);
  const first = w[0] ?? "";
  if (/^v[123]$/.test(first)) return t("verb");
  if (first === "nom") return t("noun");
  if (first === "adj") return t("adjective");
  if (first === "adv") return t("adverb");
  if (first === "npr") return t("proper noun");
  if (first === "prn") return t("pronoun");
  if (first !== "mg" && first !== "loc") return "";
  const rest = w.slice(1);
  if (rest.some((x) => /^(prep|prepv|loc\.prep|loc\.prepv)$/.test(x))) return t("preposition");
  if (rest.some((x) => /^(cj|cjco|cjsub|loc\.cj|loc\.cjsub)$/.test(x))) return t("conjunction");
  if (rest.some((x) => x.startsWith("det"))) return t("determiner");
  if (rest.some((x) => x.startsWith("pro"))) return t("pronoun");
  if (rest.some((x) => /^(adv|advint|negadv|loc\.adv)$/.test(x))) return t("adverb");
  return t("grammatical word");
}

const GENDER = () => ({ mas: t("masculine"), fem: t("feminine"), epi: t("masculine or feminine") });
const NUMBER = () => ({ sg: t("singular"), pl: t("plural") });
const PERSON = () => ({ "1sg": t("1st person singular"), "2sg": t("2nd person singular"), "3sg": t("3rd person singular"), "1pl": t("1st person plural"), "2pl": t("2nd person plural"), "3pl": t("3rd person plural") });
const TENSE = () => ({
  infi: t("infinitive"),
  ppre: t("present participle"),
  ppas: t("past participle"),
  ipre: t("indicative present"),
  iimp: t("indicative imperfect"),
  ipsi: t("indicative simple past"),
  ifut: t("indicative future"),
  cond: t("conditional present"),
  spre: t("subjunctive present"),
  simp: t("subjunctive imperfect"),
  impe: t("imperative present")
});

/** What the tags of a form say, in words: "verb · indicative imperfect · 3rd person plural". */
export function describe(tags: string): string {
  const w = words(tags);
  const gender = GENDER() as Record<string, string>;
  const number = NUMBER() as Record<string, string>;
  const person = PERSON() as Record<string, string>;
  const tense = TENSE() as Record<string, string>;
  const parts: string[] = [];
  const kind = kindOf(tags);
  if (kind) parts.push(kind);
  const moods = w.filter((x) => tense[x]).map((x) => tense[x]);
  if (moods.length) parts.push(moods.join(" / "));
  const persons = w.filter((x) => person[x]).map((x) => person[x]);
  if (persons.length) parts.push(persons.join(" / "));
  const genders = w.filter((x) => gender[x]).map((x) => gender[x]);
  const numbers = w.filter((x) => number[x]).map((x) => number[x]);
  if (genders.length || numbers.length) parts.push([...genders, ...numbers].join(" "));
  if (w.includes("inv")) parts.push(t("invariable"));
  return parts.join(" · ");
}

/** The kinds of word that a lemma has (a lemma can be a noun and an adjective, a verb and a noun…), each once. */
export function kindsOf(forms: Form[]): string[] {
  return [...new Set(forms.map((f) => kindOf(f.tags)).filter(Boolean))];
}

/** How common a word is: its index of frequency in words (the highest of its forms). */
export function commonness(forms: Form[]): string {
  const index = Math.max(0, ...forms.map((f) => f.freq));
  return index >= 7 ? t("very common") : index >= 5 ? t("common") : index >= 3 ? t("not very common") : t("rare");
}

/** The note on the spelling of a form, when it is not the one of every dictionary. */
export function variantNote(variant: string): string {
  return variant === "R" ? t("rectified spelling (1990)") : variant === "X" ? t("rare or tolerated spelling") : "";
}

// ---------- gender and number ----------

const ORDER = ["mas sg", "mas pl", "fem sg", "fem pl", "epi sg", "epi pl", "sg", "pl", "inv"];

/** The forms of a noun, an adjective or another word by gender and number: "masculine singular: beau, bel". Without the forms of a verb. */
export function declension(forms: Form[]): { label: string; forms: string[] }[] {
  const gender = GENDER() as Record<string, string>;
  const number = NUMBER() as Record<string, string>;
  const groups = new Map<string, Set<string>>();
  for (const f of forms) {
    if (isVerbTag(f.tags)) continue;
    const w = words(f.tags);
    const g = w.find((x) => x === "mas" || x === "fem" || x === "epi");
    const n = w.find((x) => x === "sg" || x === "pl");
    const key = g || n ? [g, n].filter(Boolean).join(" ") : w.includes("inv") ? "inv" : "";
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, new Set());
    groups.get(key)!.add(f.form);
  }
  return [...groups.entries()]
    .sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]))
    .map(([key, set]) => ({ label: key === "inv" ? t("invariable") : key.split(" ").map((k) => gender[k] ?? number[k]).join(" "), forms: [...set] }));
}

// ---------- conjugation ----------

const PRONOUNS: Record<string, string> = { "1sg": "je", "2sg": "tu", "3sg": "il / elle", "1pl": "nous", "2pl": "vous", "3pl": "ils / elles" };
const PERSONS = ["1sg", "2sg", "3sg", "1pl", "2pl", "3pl"];
/** The verbs that begin with an aspirated h (no elision before them: "je hais", not "j’hais"). */
const ASPIRATED = new Set(["haïr", "hacher", "hâler", "hâter", "hanter", "harceler", "harasser", "harponner", "hasarder", "hausser", "hennir", "hérisser", "heurter", "hisser", "hocher", "honnir", "houspiller", "huer", "hululer", "hurler", "hâbler", "harnacher"]);

/** The subject with the form: "j’aime", "tu aimes", "qu’il aime". */
function withSubject(person: string, form: string, subjunctive: boolean, lemma: string): string {
  const vowel = /^[aeiouyàâäéèêëîïôöùûüÿœæh]/i.test(form) && !(form[0].toLowerCase() === "h" && ASPIRATED.has(lemma));
  if (subjunctive) {
    if (person === "3sg") return `qu’il / qu’elle ${form}`;
    if (person === "3pl") return `qu’ils / qu’elles ${form}`;
    if (person === "1sg") return vowel ? `que j’${form}` : `que je ${form}`;
    return `que ${PRONOUNS[person]} ${form}`;
  }
  if (person === "1sg") return vowel ? `j’${form}` : `je ${form}`;
  return `${PRONOUNS[person]} ${form}`;
}

export type Tense = { label: string; rows: { person: string; text: string }[] };
export type Conjugation = {
  infinitive: string[];
  presentParticiple: string[];
  pastParticiple: { label: string; forms: string[] }[];
  moods: { mood: string; tenses: Tense[] }[];
};

/** The tables of a verb, from all its forms; null when the lemma is not a verb. */
export function conjugation(forms: Form[], lemma: string): Conjugation | null {
  const verbs = forms.filter((f) => isVerbTag(f.tags));
  if (!verbs.length) return null;
  const cell = (tense: string, person: string) => [...new Set(verbs.filter((f) => words(f.tags).includes(tense) && words(f.tags).includes(person)).map((f) => f.form))];
  const tense = (code: string, label: string, subjunctive = false, only: string[] = PERSONS): Tense => ({
    label,
    rows: only.flatMap((person) => {
      const found = cell(code, person);
      return found.length ? [{ person, text: found.map((f) => (code === "impe" ? f : withSubject(person, f, subjunctive, lemma))).join(" / ") }] : [];
    })
  });
  const moods = [
    { mood: t("Indicative"), tenses: [tense("ipre", t("Present")), tense("iimp", t("Imperfect")), tense("ipsi", t("Simple past")), tense("ifut", t("Future"))] },
    { mood: t("Conditional"), tenses: [tense("cond", t("Present"))] },
    { mood: t("Subjunctive"), tenses: [tense("spre", t("Present"), true), tense("simp", t("Imperfect"), true)] },
    { mood: t("Imperative"), tenses: [tense("impe", t("Present"), false, ["2sg", "1pl", "2pl"])] }
  ]
    .map((m) => ({ ...m, tenses: m.tenses.filter((x) => x.rows.length) }))
    .filter((m) => m.tenses.length);
  const only = (code: string) => [...new Set(verbs.filter((f) => words(f.tags).includes(code)).map((f) => f.form))];
  const pastParticiple = ["mas sg", "mas pl", "fem sg", "fem pl"].map((key) => {
    const [g, n] = key.split(" ");
    const found = verbs.filter((f) => words(f.tags).includes("ppas") && words(f.tags).includes(g) && words(f.tags).includes(n)).map((f) => f.form);
    return { label: `${(GENDER() as Record<string, string>)[g]} ${(NUMBER() as Record<string, string>)[n]}`, forms: [...new Set(found)] };
  });
  return { infinitive: only("infi"), presentParticiple: only("ppre"), pastParticiple: pastParticiple.filter((p) => p.forms.length), moods };
}
