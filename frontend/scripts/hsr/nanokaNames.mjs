// Nanoka exposes these four languages. Keep other existing translations intact.
export function mergeNanokaNames(previous = {}, ...sources) {
  const result = { ...(previous ?? {}) };
  const keys = { en: ["en"], zh: ["cn", "cht"], ja: ["jp"], ko: ["kr"] };
  for (const source of sources) {
    if (!source || typeof source !== "object") continue;
    for (const [language, targets] of Object.entries(keys)) {
      const value = source[language];
      if (typeof value !== "string" || !value.trim()) continue;
      for (const target of targets) result[target] = value;
    }
  }
  return result;
}

// The newest feed can omit names for older records. The live index supplies
// names for matching IDs without replacing the newest record's game data.
export async function enrichNanokaIndex(index, indexPath, manifest, fetchJson) {
  const live = manifest?.hsr?.live;
  if (!live || live === manifest?.hsr?.latest) return index;
  let liveIndex;
  try {
    liveIndex = await fetchJson(`https://static.nanoka.cc/hsr/${live}/${indexPath}`);
  } catch (error) {
    console.warn(`Could not load live names for ${indexPath}: ${error.message}`);
    return index;
  }
  const enriched = { ...index };
  for (const [id, item] of Object.entries(index ?? {})) {
    if (!item || typeof item !== "object" || !liveIndex?.[id]) continue;
    const fallback = liveIndex[id];
    const names = Object.fromEntries(["en", "zh", "ja", "ko"].flatMap((lang) => {
      const value = item[lang] || fallback[lang];
      return typeof value === "string" && value.trim() ? [[lang, value]] : [];
    }));
    enriched[id] = { ...item, ...names };
  }
  return enriched;
}
