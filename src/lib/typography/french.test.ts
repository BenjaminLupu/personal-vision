import { describe, expect, it } from "vitest";
import { NBSP, THIN, spacingEdits, typedSpacing, withSpacing } from "./french";

const N = NBSP;
const T = THIN;

describe("the space that a sign takes as it is typed", () => {
  it("replaces the space typed before ; ! ? by a thin no-break space, and before a colon by a no-break one", () => {
    expect(typedSpacing("Quoi ", "?")).toEqual({ from: 4, to: 5, text: T + "?" });
    expect(typedSpacing("Non ", ";")).toEqual({ from: 3, to: 4, text: T + ";" });
    expect(typedSpacing("Il dit ", ":")).toEqual({ from: 6, to: 7, text: N + ":" });
  });

  it("puts a thin one in when none was typed, for ; ! ? only", () => {
    expect(typedSpacing("Quoi", "?")).toEqual({ from: 4, to: 4, text: T + "?" });
    expect(typedSpacing("Fini)", "!")).toEqual({ from: 5, to: 5, text: T + "!" });
    expect(typedSpacing("« Oui »", "?")).toEqual({ from: 7, to: 7, text: T + "?" });
    expect(typedSpacing("Il dit", ":")).toBeNull(); // (12:30, http://: a colon takes the space that was typed)
    expect(typedSpacing("À 12", ":")).toBeNull();
  });

  it("leaves alone what already has its space, the start of a line, a second sign, and an address", () => {
    expect(typedSpacing("Quoi" + T, "?")).toBeNull();
    expect(typedSpacing("« Oui" + N, "!")).toBeNull(); // (a no-break space put by the author stays)
    expect(typedSpacing("", "?")).toBeNull();
    expect(typedSpacing(" ", "?")).toBeNull();
    expect(typedSpacing("Quoi ?", "!")).toBeNull();
    expect(typedSpacing("Quoi…", "?")).toBeNull();
    expect(typedSpacing("voir http://pv.fr/page.php", "?")).toBeNull();
    expect(typedSpacing("&nbsp", ";")).toBeNull();
    expect(typedSpacing("Quoi ", ",")).toBeNull();
  });

  it("sees the call of a note as the end of a word", () => {
    expect(typedSpacing("Fin￼", "?")).toEqual({ from: 4, to: 4, text: T + "?" });
  });
});

describe("the spaces that a paragraph needs", () => {
  it("puts a thin no-break space before ; ! ? and a no-break one before a colon, replacing the spaces that are there", () => {
    expect(withSpacing("Quoi ? Oui ! Non ; peut-être : si.")).toBe(`Quoi${T}? Oui${T}! Non${T}; peut-être${N}: si.`);
    expect(withSpacing("Quoi? Oui! Non; peut-être: si.")).toBe(`Quoi${T}? Oui${T}! Non${T}; peut-être${N}: si.`);
    expect(withSpacing(`Quoi${N}? Oui${T}: si`)).toBe(`Quoi${T}? Oui${N}: si`); // (each sign has the one that is its own)
    expect(withSpacing("Quoi   ?")).toBe(`Quoi${T}?`);
  });

  it("leaves 12:30, an address, the signs that follow each other, and the start of a line", () => {
    const text = "À 12:30, http://pv.fr/a?id=3 et a@b.fr ! Vraiment ?! Quoi…? ? Fin";
    expect(withSpacing(text)).toBe(`À 12:30, http://pv.fr/a?id=3 et a@b.fr${T}! Vraiment${T}?! Quoi…?${T}? Fin`);
    expect(withSpacing("? Oui")).toBe("? Oui");
  });

  it("puts a no-break space inside the guillemets, and after the dash of a line of dialogue", () => {
    expect(withSpacing("Il dit « oui » puis «non» ?")).toBe(`Il dit «${N}oui${N}» puis «${N}non${N}»${T}?`);
    expect(withSpacing("— Bonjour, dit-il.")).toBe(`—${N}Bonjour, dit-il.`);
    expect(withSpacing("—Bonjour")).toBe(`—${N}Bonjour`);
    expect(withSpacing("« Suite")).toBe("« Suite".replace(" ", N));
    expect(withSpacing("Fin »")).toBe(`Fin${N}»`);
  });

  it("keeps an ellipsis that follows a space with the word before it", () => {
    expect(withSpacing("Il hésite … puis part…")).toBe(`Il hésite${N}… puis part…`);
    expect(withSpacing("… et puis")).toBe(`…${N}et puis`);
    expect(withSpacing("Il part… Elle reste.")).toBe("Il part… Elle reste.");
  });

  it("puts a thin one between the groups of digits, and before % and the currencies", () => {
    expect(withSpacing("Il y a 1 234 567 étoiles, 12 345 en tout.")).toBe(`Il y a 1${T}234${T}567 étoiles, 12${T}345 en tout.`);
    expect(withSpacing("Le prix : 3,141 592 et 1999 2000 et 06 12 34 56 78")).toBe(`Le prix${N}: 3,141 592 et 1999 2000 et 06 12 34 56 78`);
    expect(withSpacing("20 % et 5% de 300 €, 4$ ou 7 £")).toBe(`20${T}% et 5${T}% de 300${N}€, 4${N}$ ou 7${N}£`);
    expect(withSpacing("100%s")).toBe("100%s");
  });

  it("keeps the title with the name, and the abbreviation of a reference with its number", () => {
    expect(withSpacing("M. Dupont et Mme de Sévigné, le Dr House, Mlle Julie")).toBe(`M.${N}Dupont et Mme${N}de Sévigné, le Dr${N}House, Mlle${N}Julie`);
    expect(withSpacing("Voir p. 12, pp. 3, n° 4, art. 5 et chap. XII.")).toBe(`Voir p.${N}12, pp.${N}3, n°${N}4, art.${N}5 et chap.${N}XII.`);
    expect(withSpacing("Il est dr de rien. Le pr. est là. Mme.")).toBe("Il est dr de rien. Le pr. est là. Mme.");
  });

  it("gives no edit on a text that is right, and the same text when run again", () => {
    const text = `—${N}Quoi${T}? dit M.${N}Dupont${N}:${N}«${N}Oui${T}!${N}» 1${T}000${N}€ ou 20${T}%`;
    expect(spacingEdits(text)).toEqual([]);
    const messy = "— Quoi ? dit M. Dupont : «Oui!» — 1 000 € ou 20 %";
    const once = withSpacing(messy);
    expect(spacingEdits(once)).toEqual([]);
    expect(withSpacing(once)).toBe(once);
  });

  it("gives edits in order, none of them overlapping", () => {
    const edits = spacingEdits("« Quoi ? » dit-il : « Non ! »");
    expect(edits.length).toBeGreaterThan(4);
    edits.forEach((e, i) => {
      expect(e.from).toBeLessThan(e.to);
      if (i) expect(e.from).toBeGreaterThanOrEqual(edits[i - 1].to);
    });
  });
});
