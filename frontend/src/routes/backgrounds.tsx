import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Image as ImageIcon, LoaderCircle, RefreshCw, Video } from "lucide-react";
import { FSService } from "@bindings/SilverWolf999-launcher/internal/fs-service";
import { fetchGameBackgroundMedia, gameBackgroundLanguages, launcherGames, type GameBackgroundRegion, type LauncherGameBackgroundMedia } from "@/helper/games";
import { bindHorizontalWheelScroll } from "@/helper/horizontalWheelScroll";

export const Route = createFileRoute("/backgrounds")({
    component: BackgroundGalleryPage,
});

type ArchivedBackground = {
    type: "image" | "video";
    category: string;
    url: string;
    cover_url?: string;
    metadata: { format: string; width?: number; height?: number; size?: number; framerate?: number; duration?: number };
    time: string;
};

const archiveCategories: Record<string, string> = {
    Impact3rd: "bh3", Genshin: "hk4e", StarRail: "hkrpg", Zenless: "nap", PetitPlanet: "hyg", Nexusanima: "abc",
};

function archiveMonth(time: string) {
    return time.length >= 6 ? `${time.slice(0, 4)}-${time.slice(4, 6)}` : "Unknown date";
}

function BackgroundGalleryPage() {
    const [selectedGameId, setSelectedGameId] = useState("StarRail");
    const [selectedRegion, setSelectedRegion] = useState<GameBackgroundRegion>("OS");
    const [selectedLanguage, setSelectedLanguage] = useState<string>(gameBackgroundLanguages[0].value);
    const [media, setMedia] = useState<LauncherGameBackgroundMedia | null>(null);
    const [viewMode, setViewMode] = useState<"current" | "archive">("current");
    const [archiveSource, setArchiveSource] = useState<"game" | "launcher">("launcher");
    const [archivedMedia, setArchivedMedia] = useState<ArchivedBackground[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [reloadSequence, setReloadSequence] = useState(0);
    const gameCarouselRef = useRef<HTMLDivElement>(null);
    const selectedGame = launcherGames.find((game) => game.id === selectedGameId) ?? launcherGames[0];
    const visibleGames = viewMode === "archive"
        ? launcherGames.filter((game) => archiveCategories[game.id])
        : launcherGames;

    useEffect(() => {
        const carousel = gameCarouselRef.current;
        if (!carousel) return;
        return bindHorizontalWheelScroll(carousel);
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError("");
        if (viewMode === "current") setMedia(null);
        else setArchivedMedia([]);

        if (viewMode === "archive") {
            (FSService.GetArchivedGameBackgrounds(selectedRegion, archiveSource) as unknown as Promise<ArchivedBackground[]>)
                .then((result) => {
                    if (!controller.signal.aborted) {
                        const prefix = archiveCategories[selectedGameId];
                        setArchivedMedia(prefix ? result.filter((item) => item.category?.startsWith(prefix)) : []);
                    }
                })
                .catch((cause: unknown) => {
                    if (controller.signal.aborted) return;
                    setError(cause instanceof Error ? cause.message : "Could not load background archive.");
                })
                .finally(() => {
                    if (!controller.signal.aborted) setLoading(false);
                });
            return () => controller.abort();
        }

        fetchGameBackgroundMedia(selectedGameId, controller.signal, {
            region: selectedRegion,
            language: selectedLanguage,
        })
            .then((result) => {
                if (!controller.signal.aborted) setMedia(result);
            })
            .catch((cause: unknown) => {
                if (controller.signal.aborted) return;
                setError(cause instanceof Error ? cause.message : "Could not load game backgrounds.");
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [selectedGameId, selectedRegion, selectedLanguage, reloadSequence, viewMode, archiveSource]);

    const assets = [
        ...(media?.imageUrls ?? []).map((url, index) => ({ type: "image" as const, url, number: index + 1 })),
        ...(media?.videoUrls ?? []).map((url, index) => ({ type: "video" as const, url, number: index + 1 })),
        ...(media?.themeUrls ?? []).map((url, index) => ({ type: "theme" as const, url, number: index + 1 })),
    ];
    const archiveGroups = Object.entries(archivedMedia.reduce<Record<string, ArchivedBackground[]>>((groups, item) => {
        const month = archiveMonth(item.time);
        (groups[month] ??= []).push(item);
        return groups;
    }, {})).sort(([left], [right]) => right.localeCompare(left));

    return (
        <main className="fixed inset-0 z-0 overflow-y-auto bg-[#080913] text-white">
            <div className="pointer-events-none fixed inset-y-0 left-[76px] right-0 bg-[radial-gradient(ellipse_at_75%_0%,rgba(27,129,161,0.18),transparent_50%),linear-gradient(145deg,#0b1020,#080913_60%)]" />
            <div className="relative ml-[76px] min-h-full px-5 pb-10 pt-24 sm:px-9 lg:px-12">
                <header className="mb-7 max-w-3xl">
                    <p className="arcade-kicker mb-2 text-[10px]">HOYOPLAY · BACKGROUND ARCHIVE</p>
                    <h1 className="text-2xl font-black uppercase tracking-wide text-white sm:text-4xl">Game backgrounds</h1>
                    <p className="mt-2 max-w-2xl text-sm text-white/55">
                        Browse current HoYoPlay media or historical backgrounds grouped by month from June 2024.
                    </p>
                </header>

                <div className="mb-6 flex gap-2" role="tablist" aria-label="Background source">
                    {(["current", "archive"] as const).map((mode) => (
                        <button key={mode} role="tab" aria-selected={viewMode === mode} type="button" onClick={() => {
                            if (mode === "archive" && !archiveCategories[selectedGameId]) setSelectedGameId("Genshin");
                            setViewMode(mode);
                        }}
                            className={`border px-4 py-2 text-xs font-black uppercase tracking-wider transition ${viewMode === mode ? "border-cyan-200/80 bg-cyan-200/10 text-cyan-100" : "border-white/10 text-white/55 hover:text-white"}`}>
                            {mode === "current" ? "Current API" : "Historical archive"}
                        </button>
                    ))}
                </div>

                <section aria-label="Choose a game" className="mb-7">
                    <div className="mb-3 flex items-center justify-between gap-3">
                        <h2 className="arcade-kicker text-[10px]">SELECT GAME</h2>
                        {selectedGame && (
                            <span className="text-[10px] text-white/40">{selectedGame.name}</span>
                        )}
                    </div>
                    <div
                        ref={gameCarouselRef}
                        className="background-game-carousel flex gap-2 overflow-x-auto pb-2"
                    >
                        {visibleGames.map((game) => {
                            const selected = game.id === selectedGameId;
                            return (
                                <button
                                    key={game.id}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => setSelectedGameId(game.id)}
                                    className={`flex shrink-0 items-center gap-2 border px-3 py-2 text-left text-xs font-bold transition ${selected
                                        ? "border-cyan-200/80 bg-cyan-200/10 text-cyan-100 shadow-[2px_2px_0_rgba(250,77,255,0.28)]"
                                        : "border-white/10 bg-white/[0.025] text-white/60 hover:border-white/30 hover:text-white"
                                    }`}
                                >
                                    <img src={game.icon} alt="" className="size-7 border border-white/20 object-cover" />
                                    <span>{game.name}</span>
                                </button>
                            );
                        })}
                    </div>
                </section>

                <section aria-label="Filter backgrounds" className="mb-6 flex flex-wrap items-end gap-4 border-y border-white/10 py-4">
                    <fieldset>
                        <legend className="mb-2 arcade-kicker text-[9px]">SERVER REGION</legend>
                        <div className="flex gap-2">
                            {(["OS", "CN"] as const).map((region) => (
                                <button
                                    key={region}
                                    type="button"
                                    aria-pressed={selectedRegion === region}
                                    onClick={() => setSelectedRegion(region)}
                                    className={`border px-4 py-2 text-xs font-black transition ${selectedRegion === region
                                        ? "border-cyan-200/80 bg-cyan-200/10 text-cyan-100"
                                        : "border-white/10 text-white/55 hover:border-white/30 hover:text-white"
                                    }`}
                                >
                                    {region === "OS" ? "OS · GLOBAL" : "CN · MAINLAND"}
                                </button>
                            ))}
                        </div>
                    </fieldset>
                    {viewMode === "current" ? <label className="grid gap-2 text-[9px] arcade-kicker">
                        LANGUAGE
                        <select
                            value={selectedLanguage}
                            onChange={(event) => setSelectedLanguage(event.target.value)}
                            className="min-w-48 border border-white/15 bg-[#0b0e1a] px-3 py-2 text-xs font-semibold normal-case tracking-normal text-white outline-none focus:border-cyan-200/70"
                        >
                            {gameBackgroundLanguages.map((language) => (
                                <option key={language.value} value={language.value}>{language.label} · {language.value}</option>
                            ))}
                        </select>
                    </label> : <fieldset>
                        <legend className="mb-2 arcade-kicker text-[9px]">ARCHIVE CATEGORY</legend>
                        <div className="flex gap-2">
                            {(["game", "launcher"] as const).map((source) => (
                                <button key={source} type="button" aria-pressed={archiveSource === source} onClick={() => setArchiveSource(source)}
                                    className={`border px-4 py-2 text-xs font-black transition ${archiveSource === source ? "border-cyan-200/80 bg-cyan-200/10 text-cyan-100" : "border-white/10 text-white/55 hover:border-white/30 hover:text-white"}`}>
                                    {source === "game" ? "Game selection backgrounds" : "Launcher backgrounds"}
                                </button>
                            ))}
                        </div>
                    </fieldset>}
                </section>

                <section aria-live="polite">
                    <div className="mb-3 flex min-h-7 items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/55">
                            {viewMode === "current" ? <>
                                <span className="inline-flex items-center gap-1.5"><ImageIcon size={14} /> {media?.imageUrls.length ?? 0} images</span>
                                <span className="inline-flex items-center gap-1.5"><Video size={14} /> {media?.videoUrls.length ?? 0} videos</span>
                                <span className="inline-flex items-center gap-1.5"><ImageIcon size={14} /> {media?.themeUrls.length ?? 0} themes</span>
                            </> : <>
                                <span className="inline-flex items-center gap-1.5"><ImageIcon size={14} /> {archivedMedia.filter((item) => item.type === "image").length} images</span>
                                <span className="inline-flex items-center gap-1.5"><Video size={14} /> {archivedMedia.filter((item) => item.type === "video").length} videos</span>
                                <span className="text-white/40">From June 2024</span>
                            </>}
                        </div>
                        <button
                            type="button"
                            onClick={() => setReloadSequence((current) => current + 1)}
                            disabled={loading}
                            className="inline-flex items-center gap-1.5 border border-white/10 px-2.5 py-1.5 text-[10px] font-bold text-white/60 transition hover:border-cyan-200/40 hover:text-cyan-100 disabled:opacity-40"
                            title="Reload backgrounds"
                        >
                            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
                        </button>
                    </div>

                    {loading ? (
                        <div className="flex min-h-48 items-center justify-center gap-3 border border-white/10 bg-white/[0.02] text-sm text-white/55">
                            <LoaderCircle size={18} className="animate-spin text-cyan-200" />
                            Loading {selectedGame.name} backgrounds…
                        </div>
                    ) : error ? (
                        <div role="alert" className="border border-rose-300/20 bg-rose-300/[0.04] p-5 text-sm text-rose-100/80">
                            <p>{error}</p>
                            <p className="mt-2 text-xs text-white/45">{viewMode === "archive" ? `Could not load the ${selectedRegion} historical archive.` : `Could not load ${selectedRegion} backgrounds in ${selectedLanguage}.`}</p>
                        </div>
                    ) : (viewMode === "current" ? assets.length === 0 : archivedMedia.length === 0) ? (
                        <div className="flex min-h-48 flex-col items-center justify-center border border-white/10 bg-white/[0.02] px-5 text-center">
                            <ImageIcon size={24} className="mb-3 text-white/30" />
                            <p className="text-sm font-bold text-white/70">No backgrounds found</p>
                            <p className="mt-1 text-xs text-white/40">{viewMode === "archive" ? "No historical backgrounds were found for this game and region." : "The API returned no images, videos or themes for this game, region and language."}</p>
                        </div>
                    ) : viewMode === "archive" ? (
                        <div className="space-y-8 pb-6">
                            {archiveGroups.map(([month, items]) => (
                                <section key={month} aria-label={month}>
                                    <h2 className="mb-3 text-xl font-black text-white">{month}</h2>
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                                        {items.map((item, index) => (
                                            <article key={`${item.url}:${index}`} className="overflow-hidden border border-white/10 bg-[#0c1020]/90 shadow-[0_8px_24px_rgba(0,0,0,0.2)]">
                                                {item.type === "video" ? (
                                                    <video src={item.url} poster={item.cover_url} controls muted playsInline preload="metadata" className="aspect-video w-full bg-black object-contain" aria-label={`${selectedGame.name} archive video ${index + 1}`} />
                                                ) : (
                                                    <a href={item.url} target="_blank" rel="noreferrer" className="block aspect-video bg-black/50">
                                                        <img src={item.cover_url || item.url} alt={`${selectedGame.name} archive image`} loading="lazy" className="h-full w-full object-cover transition duration-300 hover:scale-[1.02]" />
                                                    </a>
                                                )}
                                                <div className="flex items-center justify-between gap-3 border-t border-white/10 px-3 py-2.5">
                                                    <span className="truncate text-xs font-bold text-white/80">{item.metadata.width && item.metadata.height ? `${item.metadata.width} × ${item.metadata.height}` : item.metadata.format}</span>
                                                    <span className={`shrink-0 text-[9px] font-bold uppercase tracking-[0.15em] ${item.type === "video" ? "text-fuchsia-200" : "text-cyan-200"}`}>
                                                        {item.type}{item.metadata.size ? ` · ${(item.metadata.size / (1024 * 1024)).toFixed(1)} MB` : ""}
                                                    </span>
                                                </div>
                                            </article>
                                        ))}
                                    </div>
                                </section>
                            ))}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-4 pb-6 sm:grid-cols-2 xl:grid-cols-3">
                            {assets.map((asset, index) => (
                                <article key={`${asset.type}:${asset.url}`} className="overflow-hidden border border-white/10 bg-[#0c1020]/90 shadow-[0_8px_24px_rgba(0,0,0,0.2)]">
                                    {asset.type === "video" ? (
                                        <video src={asset.url} controls muted playsInline preload="metadata" className="aspect-video w-full bg-black object-contain" aria-label={`${selectedGame.name} background video ${index + 1}`} />
                                    ) : (
                                        <a href={asset.url} target="_blank" rel="noreferrer" className="block aspect-video bg-black/50">
                                            <img src={asset.url} alt={`${selectedGame.name} ${asset.type} ${asset.number}`} loading="lazy" className="h-full w-full object-cover transition duration-300 hover:scale-[1.02]" />
                                        </a>
                                    )}
                                    <div className="flex items-center justify-between gap-3 border-t border-white/10 px-3 py-2.5">
                                        <span className="truncate text-xs font-bold text-white/80">{selectedGame.name}</span>
                                        <span className={`shrink-0 text-[9px] font-bold uppercase tracking-[0.15em] ${asset.type === "video" ? "text-fuchsia-200" : asset.type === "theme" ? "text-amber-200" : "text-cyan-200"}`}>{asset.type} {asset.number}</span>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </main>
    );
}
