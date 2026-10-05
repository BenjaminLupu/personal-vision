import { describe, expect, it } from "vitest";
import { MAX_RECENT, hasRecent, pushRecent, removeRecent, splitPath } from "./recent";

describe("the recent projects", () => {
  it("keep the latest first, each project once", () => {
    let list: string[] = [];
    list = pushRecent(list, "C:\\romans\\a");
    list = pushRecent(list, "C:\\romans\\b");
    list = pushRecent(list, "C:\\romans\\a");
    expect(list).toEqual(["C:\\romans\\a", "C:\\romans\\b"]);
  });

  it("take two spellings of a Windows folder for one project", () => {
    expect(pushRecent(["C:\\Romans\\A"], "c:/romans/a/")).toEqual(["c:/romans/a/"]);
    expect(hasRecent(["C:\\Romans\\A\\"], "c:\\romans\\a")).toBe(true);
  });

  it("do not mix up two folders that only differ by case on a system where case counts", () => {
    expect(pushRecent(["/home/me/Roman"], "/home/me/roman")).toEqual(["/home/me/roman", "/home/me/Roman"]);
  });

  it("are no longer than the limit: the oldest goes", () => {
    let list: string[] = [];
    for (let i = 1; i <= MAX_RECENT + 3; i++) list = pushRecent(list, `C:\\p${i}`);
    expect(list).toHaveLength(MAX_RECENT);
    expect(list[0]).toBe(`C:\\p${MAX_RECENT + 3}`);
    expect(list).not.toContain("C:\\p1");
  });

  it("let one go", () => {
    expect(removeRecent(["C:\\a", "C:\\b"], "c:\\A")).toEqual(["C:\\b"]);
    expect(removeRecent(["C:\\a"], "C:\\zzz")).toEqual(["C:\\a"]);
  });
});

describe("the name and the place of a project folder", () => {
  it("are the last part of the path, and what comes before it", () => {
    expect(splitPath("C:\\Users\\me\\Documents\\mon roman")).toEqual({ name: "mon roman", where: "C:\\Users\\me\\Documents" });
    expect(splitPath("/home/me/roman/")).toEqual({ name: "roman", where: "/home/me" });
  });

  it("cope with a folder at the root, and with a bare name", () => {
    expect(splitPath("C:\\roman")).toEqual({ name: "roman", where: "C:" });
    expect(splitPath("roman")).toEqual({ name: "roman", where: "" });
  });
});
