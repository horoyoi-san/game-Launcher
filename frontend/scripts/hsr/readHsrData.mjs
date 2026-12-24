import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import path from "node:path";

const FRONTEND_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SOURCE_DATA_ROOT = path.join(FRONTEND_ROOT, "data");
const BUNDLED_DATA_ROOT = path.join(FRONTEND_ROOT, "public", "hsr", "data");

export async function readHsrBrotliJson(filePath) {
  try {
    return JSON.parse(brotliDecompressSync(await readFile(filePath)).toString("utf8"));
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }

  const relativePath = path.relative(SOURCE_DATA_ROOT, filePath);
  if (path.isAbsolute(relativePath) || relativePath.startsWith(`..${path.sep}`) || relativePath === "..") {
    throw new Error(`HSR source path is outside the data directory: ${filePath}`);
  }
  const bundledName = relativePath
    .split(path.sep)
    .join("_")
    .replace(/\.json\.br$/, ".json.bin");
  if (bundledName === relativePath) throw new Error(`Unsupported HSR data source file: ${filePath}`);

  const bundledPath = path.join(BUNDLED_DATA_ROOT, bundledName);
  try {
    return JSON.parse(gunzipSync(await readFile(bundledPath)).toString("utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") {
      throw new Error(`Missing HSR dataset: neither ${filePath} nor ${bundledPath} exists`);
    }
    throw error;
  }
}
