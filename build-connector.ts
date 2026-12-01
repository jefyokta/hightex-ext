import plugin from "bun-plugin-tailwind";
import path from "node:path";
import { copyFile, mkdir, rm } from "node:fs/promises";

const root = import.meta.dir;
const output = path.join(root, "dist");
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
const popup = await Bun.build({ entrypoints: [path.join(root, "src/connector/index.html")], outdir: output,
  target: "browser", plugins: [plugin], minify: false, define: { "process.env.NODE_ENV": '"production"' } });
if (!popup.success) throw new AggregateError(popup.logs, "Popup compilation failed");
const translator = await Bun.build({ entrypoints: [path.join(root, "src/translator/content.ts")], outdir: output,
  naming: "translator.js", target: "browser", format: "iife", minify: false });
if (!translator.success) throw new AggregateError(translator.logs, "Translator compilation failed");
for (const name of ["background", "scholar"]) {
  const result = await Bun.build({ entrypoints: [path.join(root, `src/connector/${name}.ts`)], outdir: output,
    naming: `${name}.js`, target: "browser", format: "iife", minify: false });
  if (!result.success) throw new AggregateError(result.logs, `${name} compilation failed`);
}
await mkdir(path.join(output, "icons"), { recursive: true });
await copyFile(path.join(root, "src/connector/assets/icon32.png"), path.join(output, "icons/icon32.png"));
await copyFile(path.join(root, "manifest.json"), path.join(output, "manifest.json"));
console.log(`Load unpacked: ${output}`);
