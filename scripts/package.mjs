// Builds the portable program and names the copy for the author after its version: dist/PersonalVision - 1.0.0.exe
// (`npm run package`). The version is the one of src-tauri/tauri.conf.json; the tests check that package.json and
// Cargo.toml say the same. Nothing is installed: the program is the single executable file. The file that is handed over is
// named "PersonalVision - <version>", and so is what Windows says of it when the pointer rests on it (the description of the file,
// which Tauri takes from the name of the product: it is given here with the version, for this build only).
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const conf = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const version = conf.version;
const name = conf.mainBinaryName ?? "personal-vision"; // (the program that Cargo builds)
const product = `PersonalVision - ${version}`;
const ext = process.platform === "win32" ? ".exe" : "";

// the Tauri command line is run by node itself (no shell: nothing to escape, the same on every system)
const build = spawnSync(process.execPath, [join("node_modules", "@tauri-apps", "cli", "tauri.js"), "build", "--no-bundle", "--config", JSON.stringify({ productName: product })], { stdio: "inherit" });
if (build.status !== 0) process.exit(build.status ?? 1);

const built = join("src-tauri", "target", "release", name + ext);
if (!existsSync(built)) {
  console.error(`Built program not found: ${built}`);
  process.exit(1);
}
mkdirSync("dist", { recursive: true });
const target = join("dist", `PersonalVision - ${version}${ext}`);
copyFileSync(built, target);
console.log(`\n${target}`);
