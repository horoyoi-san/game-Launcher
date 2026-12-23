import { FSService } from "@bindings/SilverWolf999-launcher/internal/fs-service";

type GameRegion = "OSREL" | "CNREL" | "OSBETA" | "CNBETA";

type LauncherGame = {
    id: string;
    name: string;
    route: string;
    icon: string;
    publisher?: string;
    apiGameIds: Partial<Record<GameRegion, readonly string[]>>;
};

export const launcherGames: readonly LauncherGame[] = [
    {
        id: "PetitPlanet",
        name: "Petit Planet",
        route: "/hyg",
        icon: "/icon/hyg.png",
        apiGameIds: {
            OSREL: ["viiywh5G2H", "a26PNg1Mgk"],
            CNREL: ["ERYDdvf0w8"],
            OSBETA: ["679gqJWz4L"],
            CNBETA: ["0fijU7nET7", "Dg5IUTLSzd"],
        },
    },
    {
        id: "Nexusanima",
        name: "Honkai: Nexus Anima",
        route: "/abc",
        icon: "/icon/abc.png",
        apiGameIds: {
            OSREL: ["yneO4yGc4x", "3qXq1I0N6o"],
            CNREL: ["m8TGERqknS"],
            OSBETA: ["4qvmDrMwKS", "IWISpEcDbC"],
            CNBETA: ["j7rlly0oYR", "lgyIM35mz8"],
        },
    },
    {
        id: "Zenless",
        name: "Zenless Zone Zero",
        route: "/nap",
        icon: "/icon/nap.png",
        apiGameIds: { OSREL: ["U5hbdsT9W7"], CNREL: ["x6znKlJ0xK"] },
    },
    {
        id: "StarRail",
        name: "Honkai: Star Rail",
        route: "/hkrpg",
        icon: "/icon/hkrpg.png",
        apiGameIds: { OSREL: ["4ziysqXOQ8"], CNREL: ["64kMb5iAWu"] },
    },
    {
        id: "Wuwa",
        name: "Wuthering Waves",
        route: "/ww",
        icon: "/wuwa/SP_FuncIconRole.webp",
        publisher: "Kuro Games",
        apiGameIds: {},
    },
    {
        id: "Genshin",
        name: "Genshin Impact",
        route: "/hk4e",
        icon: "/icon/hk4e.png",
        apiGameIds: { OSREL: ["gopR6Cufr3"], CNREL: ["1Z8W5NHUQb"] },
    },
    {
        id: "Impact3rd",
        name: "Honkai Impact 3rd",
        route: "/bh3",
        icon: "/icon/bh3.png",
        apiGameIds: {
            OSREL: ["5TIVvvcwtM", "g0mMIvshDb", "uxB4MC7nzC", "bxPTXSET5t", "wkE5P5WsIf"],
            CNREL: ["osvnlOc0S8"],
        },
    },
    {
        id: "TheWeavers",
        name: "The Weavers",
        route: "/kl",
        icon: "/icon/kl.png",
        apiGameIds: { 
            CNBETA: ["pkMBmK7jxJ"], 
            OSBETA: ["SIAMAGOONER"] },
    },
    {
        id: "Varsapura",
        name: "Varsapura",
        route: "/varsapura",
        icon: "/icon/varsapura.png",
        apiGameIds: { 
            CNBETA: ["SIAMAGOONER"], 
            OSBETA: ["SIAMAGOONER"] },
    },
];

export type LauncherGameArtwork = {
    backgroundUrls: string[];
    thumbnailUrl?: string;
};

type GameArtworkRecord = {
    gameId: string;
    biz: string;
    backgroundUrl?: string;
    thumbnailUrl?: string;
};

export type LauncherGameBackgroundMedia = {
    videoUrls: string[];
    imageUrls: string[];
    themeUrls: string[];
};

export type GameBackgroundRegion = "ALL" | "OS" | "CN";

export const gameBackgroundLanguages = [
    { value: "en-us", label: "English" },
    { value: "zh-cn", label: "简体中文" },
    { value: "zh-tw", label: "繁體中文" },
    { value: "ja-jp", label: "日本語" },
    { value: "ko-kr", label: "한국어" },
    { value: "fr-fr", label: "Français" },
    { value: "de-de", label: "Deutsch" },
    { value: "es-es", label: "Español" },
    { value: "pt-pt", label: "Português" },
    { value: "ru-ru", label: "Русский" },
    { value: "id-id", label: "Bahasa Indonesia" },
    { value: "vi-vn", label: "Tiếng Việt" },
    { value: "th-th", label: "ไทย" },
] as const;

const gameMetadataRegions: Record<GameRegion, { launcherIds: readonly string[] }> = {
    OSREL: {
        launcherIds: ["VYTpXlbWo8", "dYgxEMpG3U", "JMNdqmbl9I"],
    },
    CNREL: {
        launcherIds: ["jGHBHlcOq1"],
    },
    OSBETA: {
        launcherIds: ["9HDza24TWA", "95ODRGH3xC", "KAGKS3zS99"],
    },
    CNBETA: {
        launcherIds: ["GcFHm7rte6", "kwykHprMm9", "TC4836G73s", "WBjNy0hOrG", "TATUNXLuIq"],
    },
};

function getGameMetadataRequests() {
    const requests: Array<{ region: GameRegion; launcherId: string; gameIds: string[] }> = [];

    for (const [region, config] of Object.entries(gameMetadataRegions) as [GameRegion, (typeof gameMetadataRegions)[GameRegion]][]) {
        const gameIds = launcherGames.flatMap((game) => game.apiGameIds[region] ?? []);
        if (gameIds.length === 0) continue;

        for (const launcherId of config.launcherIds) {
            requests.push({ region, launcherId, gameIds });
        }
    }

    return requests;
}

const gameMetadataRequests = getGameMetadataRequests();

async function mapSettledWithConcurrency<T, R>(
    items: readonly T[],
    concurrency: number,
    mapper: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
    const results: PromiseSettledResult<R>[] = new Array(items.length);
    let nextIndex = 0;
    await Promise.all(
        Array.from({ length: Math.min(concurrency, items.length) }, async () => {
            while (nextIndex < items.length) {
                const index = nextIndex++;
                try {
                    results[index] = { status: "fulfilled", value: await mapper(items[index]) };
                } catch (reason) {
                    results[index] = { status: "rejected", reason };
                }
            }
        }),
    );
    return results;
}

export async function fetchGameBackgroundMedia(
    gameId: string,
    signal?: AbortSignal,
    options: { region?: GameBackgroundRegion; language?: string } = {},
) {
    const game = launcherGames.find((item) => item.id === gameId);
    if (!game) throw new Error(`Unknown game: ${gameId}`);

    const gameRegions = (Object.entries(game.apiGameIds) as [GameRegion, readonly string[]][])
        .filter(([region, gameIds]) =>
            gameIds.length > 0 &&
            (options.region === undefined || options.region === "ALL" || region.startsWith(options.region)),
        );
    const catalogRequests = gameRegions.flatMap(([region, gameIds]) =>
        gameMetadataRegions[region].launcherIds.map((launcherId, launcherIndex) => ({
            region,
            gameIds,
            launcherId,
            launcherIndex,
        })),
    );
    const catalogResults = await mapSettledWithConcurrency<typeof catalogRequests[number], GameArtworkRecord[]>(catalogRequests, 4, ({ region, gameIds, launcherId }) =>
        FSService.GetGameArtwork([...gameIds], region, launcherId) as unknown as Promise<GameArtworkRecord[]>,
    );
    if (signal?.aborted) {
        throw new DOMException("Game background request was cancelled", "AbortError");
    }

    const backgroundRequests: Array<{
        region: GameRegion;
        gameIds: readonly string[];
        bizIds: string[];
        launcherId: string;
        language: string;
    }> = [];
    for (let index = 0; index < catalogResults.length; index += 1) {
        const result = catalogResults[index];
        const request = catalogRequests[index];
        if (result.status === "rejected" && request.launcherIndex !== 0) continue;
        const matchingGames = result.status === "fulfilled"
            ? result.value.filter((entry) => request.gameIds.includes(entry.gameId))
            : [];
        if (request.launcherIndex !== 0 && matchingGames.length === 0) continue;

        backgroundRequests.push({
            region: request.region,
            gameIds: request.gameIds,
            bizIds: matchingGames.map((entry) => entry.biz).filter(Boolean),
            launcherId: request.launcherId,
            language: options.language ?? "en-us",
        });
    }

    const results = await mapSettledWithConcurrency<typeof backgroundRequests[number], Array<{ gameId: string; biz: string; videoUrls: string[]; imageUrls: string[]; themeUrls?: string[] }>>(backgroundRequests, 4, ({ region, launcherId, language }) =>
        FSService.GetAllGameBackgroundMedia(region, launcherId, language) as unknown as Promise<Array<{ gameId: string; biz: string; videoUrls: string[]; imageUrls: string[]; themeUrls?: string[] }>>,
    );
    if (signal?.aborted) {
        throw new DOMException("Game background request was cancelled", "AbortError");
    }

    const videoUrls: string[] = [];
    const imageUrls: string[] = [];
    const themeUrls: string[] = [];
    let successfulEndpoints = 0;
    for (let index = 0; index < results.length; index += 1) {
        const result = results[index];
        if (result.status !== "fulfilled") continue;
        successfulEndpoints += 1;
        const request = backgroundRequests[index];
        for (const gameMedia of result.value) {
            const matchesGameId = gameMedia.gameId && request.gameIds.includes(gameMedia.gameId);
            const matchesBiz = gameMedia.biz && request.bizIds.includes(gameMedia.biz);
            if (!matchesGameId && !matchesBiz) continue;

            for (const videoUrl of gameMedia.videoUrls) {
                if (videoUrl && !videoUrls.includes(videoUrl)) videoUrls.push(videoUrl);
            }
            for (const imageUrl of gameMedia.imageUrls) {
                if (imageUrl && !imageUrls.includes(imageUrl)) imageUrls.push(imageUrl);
            }
            for (const themeUrl of gameMedia.themeUrls ?? []) {
                if (themeUrl && !themeUrls.includes(themeUrl)) themeUrls.push(themeUrl);
            }
        }
    }

    if (successfulEndpoints === 0 && backgroundRequests.length > 0) {
        throw new Error(`Could not load ${game.name} backgrounds from HoYoverse API.`);
    }

    return {
        videoUrls,
        imageUrls,
        themeUrls,
        hasUnavailableEndpoints: successfulEndpoints < backgroundRequests.length,
    } satisfies LauncherGameBackgroundMedia & { hasUnavailableEndpoints: boolean };
}

export async function fetchLauncherGameArtwork(signal?: AbortSignal) {
    const results = await Promise.allSettled(
        gameMetadataRequests.map(({ region, launcherId, gameIds }) =>
            FSService.GetGameArtwork(gameIds, region, launcherId),
        ),
    );
    if (signal?.aborted) {
        throw new DOMException("Game artwork request was cancelled", "AbortError");
    }
    const artwork: Record<string, LauncherGameArtwork> = {};
    let successfulEndpoints = 0;

    for (let index = 0; index < results.length; index += 1) {
        const result = results[index];
        if (result.status === "rejected") continue;
        successfulEndpoints += 1;
        const region = gameMetadataRequests[index].region;

        for (const metadata of result.value) {
            const game = launcherGames.find((item) => item.apiGameIds[region]?.includes(metadata.gameId));
            if (!game) continue;

            const currentArtwork = artwork[game.id] ?? { backgroundUrls: [] };
            const backgroundUrls = currentArtwork.backgroundUrls ?? [];
            if (metadata.backgroundUrl && !backgroundUrls.includes(metadata.backgroundUrl)) {
                backgroundUrls.push(metadata.backgroundUrl);
            }
            artwork[game.id] = {
                backgroundUrls,
                thumbnailUrl: currentArtwork.thumbnailUrl ?? (metadata.thumbnailUrl || undefined),
            };
        }
    }

    if (successfulEndpoints === 0) {
        throw new Error("Could not load game artwork from any HoYoverse API.");
    }

    return {
        artwork,
        hasUnavailableEndpoints: successfulEndpoints < gameMetadataRequests.length,
    };
}
