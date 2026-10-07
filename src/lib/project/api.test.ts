import { afterEach, describe, expect, it } from "vitest";
import { describeError } from "./api";
import { settings } from "$lib/stores/settings.svelte";

afterEach(() => (settings.language = "fr"));

const err = (code: string, message: string) => ({ code, message });

describe("the errors of the backend", () => {
  it("are told in the language of the interface, with the name they are about taken out of the English message", () => {
    settings.language = "en";
    expect(describeError(err("not-a-folder", "“/home/me/roman” is not a folder."))).toBe("“/home/me/roman” is not a folder.");
    expect(describeError(err("online-only", "“03-cloud.md” is only available online."))).toBe("“03-cloud.md” is only available online.");
    expect(describeError(err("invalid-name", "Invalid exchange file name: proposals/a.txt"))).toBe("Invalid file name: proposals/a.txt");
    settings.language = "fr";
    expect(describeError(err("not-a-folder", "“/home/me/roman” is not a folder."))).toBe("« /home/me/roman » n'est pas un dossier.");
    expect(describeError(err("not-utf8", "“02-b.md” is not a UTF-8 file."))).toBe("« 02-b.md » n'est pas un fichier UTF-8.");
    expect(describeError(err("invalid-name", "Invalid exchange file name: proposals/a.txt"))).toBe("Nom de fichier invalide : proposals/a.txt");
    expect(describeError(err("locked", "This project is already open in another PersonalVision window."))).toContain("déjà ouvert");
  });

  it("show the message as it is when the author is not meant to meet them", () => {
    expect(describeError(err("io", "disk full"))).toBe("disk full");
    expect(describeError("plain text")).toBe("plain text");
  });
});
