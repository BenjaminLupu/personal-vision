import { describe, expect, it } from "vitest";
import { readOpen, readTabs, writeOpen, writeTabs } from "./layoutMemory";

const DEFAULTS = { a: true, b: true, c: false };

describe("the open/closed flag of a panel", () => {
  it("is read back as it was written", () => {
    expect(readOpen(writeOpen(true), false)).toBe(true);
    expect(readOpen(writeOpen(false), true)).toBe(false);
  });
  it("falls back when nothing usable is stored", () => {
    expect(readOpen(null, true)).toBe(true);
    expect(readOpen(undefined, false)).toBe(false);
    expect(readOpen("yes", true)).toBe(true);
  });
});

describe("the remembered tabs", () => {
  it("come back as they were left", () => {
    const left = { active: "b" as const, visible: { a: false, b: true, c: true } };
    expect(readTabs(writeTabs(left), DEFAULTS, "a")).toEqual(left);
  });

  it("use the defaults when nothing is stored, or when it is damaged", () => {
    const fresh = { active: "a", visible: DEFAULTS };
    expect(readTabs(null, DEFAULTS, "a")).toEqual(fresh);
    expect(readTabs("{not json", DEFAULTS, "a")).toEqual(fresh);
    expect(readTabs("42", DEFAULTS, "a")).toEqual(fresh);
    expect(readTabs('{"visible":"oops"}', DEFAULTS, "a")).toEqual(fresh);
  });

  it("give a tab that is not stored (added by a later version) its default, and ignore one that no longer exists", () => {
    const got = readTabs('{"active":"a","visible":{"a":false,"gone":true}}', DEFAULTS, "a");
    expect(got.visible).toEqual({ a: false, b: true, c: false });
    expect(got.active).toBe("b"); // "a" is hidden, so the tab in front falls to the first one that is shown
  });

  it("never keeps a tab in front that is hidden or unknown", () => {
    expect(readTabs('{"active":"c","visible":{"a":true,"b":true,"c":false}}', DEFAULTS, "a").active).toBe("a");
    expect(readTabs('{"active":"zzz","visible":{"a":true,"b":true,"c":false}}', DEFAULTS, "a").active).toBe("a");
  });

  it("do not come back all hidden: the panel would be empty", () => {
    expect(readTabs('{"active":"a","visible":{"a":false,"b":false,"c":false}}', DEFAULTS, "a")).toEqual({ active: "a", visible: DEFAULTS });
  });
});
