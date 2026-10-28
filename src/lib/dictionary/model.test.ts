import { describe, expect, it } from "vitest";
import { commonness, conjugation, declension, describe as describeTags, kindOf, kindsOf, variantNote, type Form } from "./model";

const f = (form: string, tags: string, freq = 5, variant = ""): Form => ({ form, tags, freq, variant });

const AIMER: Form[] = [
  f("aimer", "v1 infi"),
  f("aimant", "v1 ppre"),
  f("aimé", "v1 ppas adj mas sg"),
  f("aimés", "v1 ppas adj mas pl"),
  f("aimée", "v1 ppas adj fem sg"),
  f("aimées", "v1 ppas adj fem pl"),
  f("aime", "v1 ipre spre 1sg 3sg"),
  f("aimes", "v1 ipre spre 2sg"),
  f("aimons", "v1 ipre 1pl"),
  f("aimez", "v1 ipre 2pl"),
  f("aiment", "v1 ipre spre 3pl"),
  f("aime", "v1 impe 2sg"),
  f("aimons", "v1 impe 1pl"),
  f("aimais", "v1 iimp 1sg 2sg"),
  f("aimer", "nom mas sg")
];

describe("the kinds of word", () => {
  it("are told by the tags", () => {
    expect(kindOf("v1 infi")).toBe("verbe");
    expect(kindOf("nom mas sg")).toBe("nom");
    expect(kindOf("adj epi pl")).toBe("adjectif");
    expect(kindOf("mg prep prepv")).toBe("préposition");
    expect(kindOf("mg cjco")).toBe("conjonction");
    expect(kindOf("mg det fem sg")).toBe("déterminant");
    expect(kindOf("mg properobj preverb mas sg")).toBe("pronom");
    expect(kindsOf(AIMER)).toEqual(["verbe", "nom"]);
  });

  it("say what a form is, in words", () => {
    expect(describeTags("v1 iimp 3pl")).toBe("verbe · indicatif imparfait · 3e personne du pluriel");
    expect(describeTags("nom mas sg")).toBe("nom · masculin singulier");
    expect(describeTags("nom adj epi inv")).toContain("masculin ou féminin");
    expect(describeTags("v1 ipre spre 1sg 3sg")).toBe("verbe · indicatif présent / subjonctif présent · 1re personne du singulier / 3e personne du singulier");
  });

  it("say how common a word is and note a variant of the spelling", () => {
    expect(commonness([f("a", "nom", 8)])).toBe("très courant");
    expect(commonness([f("a", "nom", 1), f("b", "nom", 5)])).toBe("courant");
    expect(commonness([f("a", "nom", 0)])).toBe("rare");
    expect(variantNote("R")).toBe("orthographe rectifiée (1990)");
    expect(variantNote("")).toBe("");
  });
});

describe("the conjugation", () => {
  it("is made of the forms of the verb, with the subjects", () => {
    const c = conjugation(AIMER, "aimer")!;
    expect(c.infinitive).toEqual(["aimer"]); // (the noun "aimer" is not a form of the verb)
    expect(c.presentParticiple).toEqual(["aimant"]);
    expect(c.pastParticiple.map((p) => `${p.label}: ${p.forms}`)).toEqual(["masculin singulier: aimé", "masculin pluriel: aimés", "féminin singulier: aimée", "féminin pluriel: aimées"]);
    const present = c.moods[0].tenses[0];
    expect(c.moods[0].mood).toBe("Indicatif");
    expect(present.rows.map((r) => r.text)).toEqual(["j’aime", "tu aimes", "il / elle aime", "nous aimons", "vous aimez", "ils / elles aiment"]);
    // (a form that serves two tenses and two persons is in each of them)
    const subjunctive = c.moods.find((m) => m.mood === "Subjonctif")!.tenses[0];
    expect(subjunctive.rows.map((r) => r.text)).toEqual(["que j’aime", "que tu aimes", "qu’il / qu’elle aime", "qu’ils / qu’elles aiment"]);
    const imperative = c.moods.find((m) => m.mood === "Impératif")!.tenses[0];
    expect(imperative.rows.map((r) => r.text)).toEqual(["aime", "aimons"]);
    // (a tense with no form is not shown)
    expect(c.moods.map((m) => m.mood)).toEqual(["Indicatif", "Subjonctif", "Impératif"]);
  });

  it("does not elide before an aspirated h", () => {
    const c = conjugation([f("hais", "v2 ipre 1sg 2sg")], "haïr")!;
    expect(c.moods[0].tenses[0].rows[0].text).toBe("je hais");
    const mute = conjugation([f("habite", "v1 ipre 1sg 3sg")], "habiter")!;
    expect(mute.moods[0].tenses[0].rows[0].text).toBe("j’habite");
  });

  it("is null for a word that is not a verb", () => {
    expect(conjugation([f("maison", "nom fem sg")], "maison")).toBeNull();
  });
});

describe("the forms by gender and number", () => {
  it("are grouped, without the forms of a verb", () => {
    const beau = [f("beau", "nom adj mas sg"), f("bel", "nom adj mas sg"), f("belle", "nom adj fem sg"), f("beaux", "nom adj mas pl"), f("belles", "nom adj fem pl"), f("beauter", "v1 infi")];
    expect(declension(beau)).toEqual([
      { label: "masculin singulier", forms: ["beau", "bel"] },
      { label: "masculin pluriel", forms: ["beaux"] },
      { label: "féminin singulier", forms: ["belle"] },
      { label: "féminin pluriel", forms: ["belles"] }
    ]);
    expect(declension([f("très", "mg adv inv")])).toEqual([{ label: "invariable", forms: ["très"] }]);
  });
});
