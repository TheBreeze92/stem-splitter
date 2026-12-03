// Builds "Stem Splitter.dmg": exports the web app as files, packs in the model, wraps it in an app.
// Needs the internet the first time only (packages, fonts, the 172MB model).
import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, symlinkSync } from "node:fs";

const run = (cmd, opts = {}) => execSync(cmd, { stdio: "inherit", ...opts });
const MODEL = "models/htdemucs_embedded.onnx";

run("npm run build", {
  cwd: "../web",
  env: { ...process.env, DESKTOP: "1", NEXT_PUBLIC_MODEL_URL: `/${MODEL}` },
});
rmSync("site", { recursive: true, force: true });
cpSync("../web/out", "site", { recursive: true });

if (!existsSync(MODEL)) {
  mkdirSync("models", { recursive: true });
  run(`curl -fL --progress-bar -o ${MODEL}.part https://huggingface.co/timcsy/demucs-web-onnx/resolve/main/htdemucs_embedded.onnx`);
  run(`mv ${MODEL}.part ${MODEL}`);
}

run(`npx electron-packager . "Stem Splitter" --platform=darwin --arch=${process.arch} --out=dist --overwrite --ignore="^/(dist|build\\.mjs)"`);
const APP = `dist/Stem Splitter-darwin-${process.arch}/Stem Splitter.app`;

// Packaging breaks Electron's built-in signature; a downloaded app with a broken one shows
// "damaged" and can't be opened at all. A free ad-hoc signature fixes that. Unsigned by
// Apple still means buyers allow it once in System Settings > Privacy & Security.
run(`codesign --force --deep --sign - "${APP}"`);
run(`codesign --verify --deep --strict "${APP}"`);

// The DMG: the app plus an Applications shortcut to drag it onto.
const STAGE = "dist/dmg";
rmSync(STAGE, { recursive: true, force: true });
mkdirSync(STAGE);
run(`ditto "${APP}" "${STAGE}/Stem Splitter.app"`);
symlinkSync("/Applications", `${STAGE}/Applications`);
run(`hdiutil create -volname "Stem Splitter" -srcfolder ${STAGE} -ov -format ULMO "dist/Stem Splitter.dmg"`);
rmSync(STAGE, { recursive: true, force: true });
console.log("\nBuilt: desktop/dist/Stem Splitter.dmg");
