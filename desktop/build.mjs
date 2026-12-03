// Builds "Stem Splitter.app": exports the web app as files, packs in the model, wraps it all.
// Needs the internet the first time only (packages, fonts, the 172MB model).
import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";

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
console.log(`\nBuilt: desktop/dist/Stem Splitter-darwin-${process.arch}/Stem Splitter.app`);
