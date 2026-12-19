const starRailSystemsPathKey = "systemsPath:StarRail";

/** Keep the systems installation path independent from Game Library's installPath key. */
export function getStarRailSystemsPath() {
    const systemsPath = localStorage.getItem(starRailSystemsPathKey);
    if (systemsPath !== null) return systemsPath;

    // Preserve the existing shared selection once, then allow the two pages to diverge.
    const previousPath = localStorage.getItem("installPath:StarRail") ?? "";
    if (previousPath) localStorage.setItem(starRailSystemsPathKey, previousPath);
    return previousPath;
}

export function saveStarRailSystemsPath(path: string) {
    localStorage.setItem(starRailSystemsPathKey, path);
}
