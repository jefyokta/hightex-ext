import { generateKeyPairSync } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const root = import.meta.dir;
const dist = path.join(root, "dist");
if (!existsSync(path.join(dist, "manifest.json"))) throw Error("Build dist first with bun run build:unpacked.");

const chrome = [
  Bun.env.CHROME_PATH,
  Bun.which("google-chrome"), Bun.which("google-chrome-stable"), Bun.which("chromium"), Bun.which("chromium-browser"),
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ...[Bun.env.PROGRAMFILES, Bun.env["PROGRAMFILES(X86)"], Bun.env.LOCALAPPDATA]
    .filter((value): value is string => Boolean(value))
    .map(base => path.join(base, "Google", "Chrome", "Application", "chrome.exe")),
].find((candidate): candidate is string => Boolean(candidate && existsSync(candidate)));
if (!chrome) throw Error("Chrome/Chromium not found. Set CHROME_PATH to its executable, or use bun run build:unpacked.");

const temporary = await mkdtemp(path.join(tmpdir(), "hightex-crx-"));
try {
  const secret = Bun.env.CRX_PRIVATE_KEY?.trim();
  const key = secret ? path.join(temporary, "signing.pem") : path.join(root, ".keys", "hightex.pem");
  if (secret) {
    await writeFile(key, `${secret}\n`, { mode: 0o600, flag: "wx" });
  } else if (!existsSync(key)) {
    await mkdir(path.dirname(key), { recursive: true, mode: 0o700 });
    const { privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    await writeFile(key, privateKey, { mode: 0o600, flag: "wx" });
    console.log("Created signing key: .keys/hightex.pem");
  }

  const extension = path.join(temporary, "extension");
  await cp(dist, extension, { recursive: true });
  const result = Bun.spawnSync([
    chrome, `--user-data-dir=${path.join(temporary, "profile")}`, "--no-first-run", "--no-default-browser-check",
    "--disable-background-networking", "--headless=new", `--pack-extension=${extension}`, `--pack-extension-key=${key}`,
  ], { stdout: "pipe", stderr: "pipe", timeout: 30000 });
  const packed = path.join(temporary, "extension.crx");
  if (result.exitCode !== 0 || !existsSync(packed))
    throw Error(`Chrome packaging failed: ${result.stderr.toString().trim() || result.stdout.toString().trim() || result.exitCode}`);
  const header = await readFile(packed);
  if (header.length < 12 || header.toString("ascii", 0, 4) !== "Cr24" || header.readUInt32LE(4) !== 3)
    throw Error("Chrome did not produce a CRX3 package.");
  await copyFile(packed, path.join(root, "dist.crx"));
  console.log(`CRX: ${path.join(root, "dist.crx")}`);
  if (Bun.env.CI && !secret) console.log("CI signing key is temporary. Set CRX_PRIVATE_KEY for a stable extension ID.");
} finally {
  await rm(temporary, { recursive: true, force: true });
}
