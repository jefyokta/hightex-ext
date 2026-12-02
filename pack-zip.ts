import { stat, rm } from "node:fs/promises";
import path from "node:path";
import { parseHTML } from "linkedom";

export async function validateExtension(directory: string) {
  const manifest = await Bun.file(path.join(directory, "manifest.json")).json();
  const files = new Set<string>([
    "translator.js",
    manifest.action.default_popup,
    manifest.background.service_worker,
    ...Object.values(manifest.icons) as string[],
    ...Object.values(manifest.action.default_icon) as string[],
    ...manifest.content_scripts.flatMap((script: { js?: string[]; css?: string[] }) => [
      ...(script.js ?? []), ...(script.css ?? []),
    ]),
  ]);
  const { document } = parseHTML(await Bun.file(path.join(directory, manifest.action.default_popup)).text());
  for (const element of document.querySelectorAll("script[src], link[href]")) {
    const asset = element.getAttribute("src") ?? element.getAttribute("href");
    if (asset) files.add(path.posix.join(path.posix.dirname(manifest.action.default_popup), asset));
  }
  for (const file of files) {
    const asset = await stat(path.join(directory, file)).catch(() => null);
    if (!asset?.isFile() || asset.size === 0) throw Error(`Extension package is missing ${file}. Run bun run build:unpacked first.`);
  }
  return manifest;
}

if (import.meta.main) {
  const root = import.meta.dir;
  const directory = path.join(root, "dist");
  const manifest = await validateExtension(directory);
  const archive = path.join(root, `hightex-chrome-extension-v${manifest.version}.zip`);
  await rm(archive, { force: true });
  const result = Bun.spawnSync(["zip", "-q", "-r", archive, "."], { cwd: directory, stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) throw Error(`ZIP packaging failed: ${result.stderr.toString().trim()}`);
  console.log(`Release ZIP: ${archive}`);
}
