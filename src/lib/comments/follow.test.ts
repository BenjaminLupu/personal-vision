import { describe, expect, it } from "vitest";
import { followRange } from "./follow";

describe("the passage of a comment when a change replaces some text", () => {
  const change = { start: 10, end: 15, newLength: 8 }; // five characters become eight (+3)

  it("does not move when the change is after it, and moves by the difference when the change is before it", () => {
    expect(followRange({ start: 0, end: 10 }, change)).toEqual({ start: 0, end: 10 });
    expect(followRange({ start: 15, end: 20 }, change)).toEqual({ start: 18, end: 23 });
  });

  it("follows the new text when the change covers it", () => {
    expect(followRange({ start: 11, end: 14 }, change)).toEqual({ start: 10, end: 18 });
    expect(followRange({ start: 10, end: 15 }, change)).toEqual({ start: 10, end: 18 });
  });

  it("goes with the text when the change erases it and puts nothing there", () => {
    expect(followRange({ start: 11, end: 14 }, { start: 10, end: 15, newLength: 0 })).toBeNull();
    expect(followRange({ start: 10, end: 15 }, { start: 8, end: 20, newLength: 0 })).toBeNull();
  });

  it("is longer or shorter when the change is inside it, and covers a part of it", () => {
    expect(followRange({ start: 5, end: 25 }, change)).toEqual({ start: 5, end: 28 });
    expect(followRange({ start: 5, end: 12 }, change)).toEqual({ start: 5, end: 18 }); // (its end is in the change)
    expect(followRange({ start: 12, end: 25 }, change)).toEqual({ start: 10, end: 28 }); // (its start is in the change)
    // erased in part: what is left stays
    expect(followRange({ start: 5, end: 12 }, { start: 10, end: 15, newLength: 0 })).toEqual({ start: 5, end: 10 });
  });
});
