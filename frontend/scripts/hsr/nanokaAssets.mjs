import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const ASSET_ROOT = path.resolve("public/hsr/assets");
const NANOKA_ASSET_ROOT = "https://static.nanoka.cc/assets/hsr";
const CDN_ASSET_ROOT = "https://cdn.punklorde.org/asbres";

function isWebp(data) {
  return data.length >= 12
    && data.subarray(0, 4).toString("ascii") === "RIFF"
    && data.subarray(8, 12).toString("ascii") === "WEBP";
}

function validateAssetPath(assetPath, source) {
  if (!assetPath || path.posix.isAbsolute(assetPath) || assetPath.split("/").includes("..")) {
    throw new Error(`Invalid ${source} asset path: ${assetPath}`);
  }
}

async function cdnAssetExists(assetPath) {
  validateAssetPath(assetPath, "CDN");
  const url = `${CDN_ASSET_ROOT}/${assetPath}`;
  const response = await fetch(url, {
    method: "HEAD",
    headers: { "user-agent": "Stellaron-SRTools character data updater" },
  });
  if (response.status === 404) return false;
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}: ${url}`);
  return true;
}

export async function downloadNanokaAsset(sourcePath, outputPath, cdnPath, fallbackSourcePath) {
  validateAssetPath(sourcePath, "Nanoka");
  validateAssetPath(cdnPath, "CDN");
  if (fallbackSourcePath) validateAssetPath(fallbackSourcePath, "Nanoka fallback");

  const resolvedOutputPath = path.resolve(ASSET_ROOT, outputPath);
  if (!resolvedOutputPath.startsWith(`${ASSET_ROOT}${path.sep}`)) {
    throw new Error(`Invalid local asset path: ${outputPath}`);
  }

  if (await cdnAssetExists(cdnPath)) return false;

  try {
    const cached = await readFile(resolvedOutputPath);
    if (isWebp(cached)) return false;
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }

  let downloadPath = sourcePath;
  let url = `${NANOKA_ASSET_ROOT}/${downloadPath}`;
  let response = await fetch(url, {
    headers: { "user-agent": "Stellaron-SRTools character data updater" },
  });
  if (response.status === 404 && fallbackSourcePath) {
    downloadPath = fallbackSourcePath;
    url = `${NANOKA_ASSET_ROOT}/${downloadPath}`;
    console.warn(`Nanoka asset ${sourcePath} is unavailable; using ${fallbackSourcePath} as its local fallback.`);
    response = await fetch(url, {
      headers: { "user-agent": "Stellaron-SRTools character data updater" },
    });
  }
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}: ${url}`);

  const image = Buffer.from(await response.arrayBuffer());
  if (!isWebp(image)) throw new Error(`Nanoka returned an invalid WebP image: ${url}`);

  await mkdir(path.dirname(resolvedOutputPath), { recursive: true });
  await writeFile(resolvedOutputPath, image);
  return true;
}
