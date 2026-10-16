// The version of PersonalVision is written in three places (the package, the Tauri configuration, the Rust crate);
// the program's file name takes it from the configuration (scripts/package.mjs), so they must say the same.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("the version of the program", () => {
  const fromPackage = (JSON.parse(read("package.json")) as { version: string }).version;
  const fromTauri = (JSON.parse(read("src-tauri/tauri.conf.json")) as { version: string }).version;
  const fromCargo = /^version\s*=\s*"([^"]+)"/m.exec(read("src-tauri/Cargo.toml"))?.[1];

  it("is the same in the package, the configuration and the crate", () => {
    expect(fromTauri).toMatch(/^\d+\.\d+\.\d+$/);
    expect(fromPackage).toBe(fromTauri);
    expect(fromCargo).toBe(fromTauri);
  });

  // What Windows says of the file when the pointer rests on it (its description) comes from the name of the product:
  // "PersonalVision - dév" for the development build, "PersonalVision - <version>" for the packaged one (scripts/package.mjs).
  it("says its version in its Windows description when it is packaged, and 'dév' in development", () => {
    const conf = JSON.parse(read("src-tauri/tauri.conf.json")) as { productName: string; mainBinaryName: string };
    expect(conf.productName).toBe("PersonalVision - dév");
    expect(conf.mainBinaryName).toBe("personal-vision"); // (the built file keeps its name, and so does the data folder)
    expect(read("scripts/package.mjs")).toContain("`PersonalVision - ${version}`");
  });
});
