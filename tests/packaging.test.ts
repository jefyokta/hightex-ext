import { expect, test } from "bun:test";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import manifest from "../manifest.json";
import { validateExtension } from "../pack-zip";

test("release validation rejects missing Scholar scripts and popup assets", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "hightex-package-"));
  try {
    await mkdir(path.join(directory, "icons"));
    await Bun.write(path.join(directory, "manifest.json"), JSON.stringify(manifest));
    await Bun.write(path.join(directory, "index.html"), '<script src="popup.js"></script><link rel="stylesheet" href="popup.css">');
    for (const file of ["translator.js", "background.js", "icons/icon32.png", "popup.js", "popup.css"]) {
      await Bun.write(path.join(directory, file), "fixture");
    }
    await expect(validateExtension(directory)).rejects.toThrow("missing scholar.js");
    await Bun.write(path.join(directory, "scholar.js"), "fixture");
    await expect(validateExtension(directory)).resolves.toMatchObject({ version: manifest.version });
    await rm(path.join(directory, "popup.css"));
    await expect(validateExtension(directory)).rejects.toThrow("missing popup.css");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
