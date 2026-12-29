import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  CheckCircle2,
  ChevronRight,
  Download,
  FolderOpen,
  HardDrive,
  Headphones,
  Menu,
  Pause,
  Play,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import { FSService } from "@bindings/SilverWolf999-launcher/internal/fs-service";
import { fetchGameBackgroundMedia, fetchLauncherGameArtwork, launcherGames } from "@/helper/games";
import type { SophonBuild } from "@/components/sophonBuildSelector";
import SophonDownloadStatus from "@/components/sophonDownloadStatus";
import useLauncherStore from "@/stores/launcherStore";
import useSophonDownloadStore from "@/stores/sophonDownloadStore";
import { findGameExecutable } from "@/helper/gameLaunchPaths";

type GameConfig = {
  id: string;
  name: string;
  package: string;
  region: string;
  gameIds: Partial<Record<string, string[]>>;
  output: string;
  executable: string;
};

type SophonGamePageProps = {
  gameId: string;
};

type DownloadKind = "game" | "voice";
type DownloadMode = "full" | "diff";

type GameIdVersion = {
  builds: SophonBuild[];
  loading: boolean;
  error?: string;
};

function isAbsolutePath(path: string) {
  return /^[a-zA-Z]:[\\/]/.test(path) || path.startsWith("\\\\") || path.startsWith("/");
}

export default function SophonGamePage({ gameId }: SophonGamePageProps) {
  const prefersReducedMotion = useReducedMotion() ?? false;
  const { gameRunning, runningGameId, setGameRunning } = useLauncherStore();
  const thisGameRunning = gameRunning && (!runningGameId || runningGameId === gameId);
  const activeDownload = useSophonDownloadStore((state) => state.activeDownload);
  const startGlobalDownload = useSophonDownloadStore((state) => state.startDownload);
  const clearGlobalDownload = useSophonDownloadStore((state) => state.clearDownload);
  const setGlobalDownloadProgress = useSophonDownloadStore((state) => state.setDownloadProgress);
  const downloading = activeDownload !== null;
  const [game, setGame] = useState<GameConfig | undefined>();
  const [gameConfigError, setGameConfigError] = useState("");
  const gameShortcut = launcherGames.find((item) => item.id === gameId);
  const [gameBackgrounds, setGameBackgrounds] = useState<{ gameId: string; videoUrls: string[]; imageUrls: string[] } | null>(null);
  const [activeGameBackground, setActiveGameBackground] = useState<{ gameId: string; url: string } | null>(null);
  const backgroundUrls = gameBackgrounds?.gameId === gameId ? gameBackgrounds.imageUrls : [];
  const [introVideoUrl, setIntroVideoUrl] = useState("");
  const [showIntroVideo, setShowIntroVideo] = useState(false);
  const previousGameId = useRef(gameId);
  const [selectedBuild, setSelectedBuild] = useState<SophonBuild | null>(null);
  const [isDownloadMenuOpen, setIsDownloadMenuOpen] = useState(false);
  const [isActionsMenuOpen, setIsActionsMenuOpen] = useState(false);
  const [isDownloadStatusHovered, setIsDownloadStatusHovered] = useState(false);
  const [downloadKind, setDownloadKind] = useState<DownloadKind>("game");
  const [downloadMode, setDownloadMode] = useState<DownloadMode>("full");
  const [diffVersions, setDiffVersions] = useState<string[]>([]);
  const [diffFromVersion, setDiffFromVersion] = useState("");
  const [loadingDiffVersions, setLoadingDiffVersions] = useState(false);
  const [diffVersionsError, setDiffVersionsError] = useState("");
  const [voiceLanguage, setVoiceLanguage] = useState("en-us");
  const [gameIdVersions, setGameIdVersions] = useState<Record<string, GameIdVersion>>({});
  const [selectedBuildKeys, setSelectedBuildKeys] = useState<Record<string, string>>({});
  const [isInstallDialogOpen, setIsInstallDialogOpen] = useState(false);
  const [installPath, setInstallPath] = useState(() => game?.output ?? "");
  const [launchPath, setLaunchPath] = useState("");
  const [launchAvailable, setLaunchAvailable] = useState(false);
  const [launchPathError, setLaunchPathError] = useState("");
  const [pathRevision, setPathRevision] = useState(0);
  const [selectingFolder, setSelectingFolder] = useState(false);
  const [selectingExecutable, setSelectingExecutable] = useState(false);
  const [isChangingDownloadState, setIsChangingDownloadState] = useState(false);

  useEffect(() => {
    if (previousGameId.current === gameId) return;
    previousGameId.current = gameId;
    setGameBackgrounds(null);
    setActiveGameBackground(null);
    setIntroVideoUrl("");
    setShowIntroVideo(false);
  }, [gameId]);

  useEffect(() => {
    const controller = new AbortController();
    fetchGameBackgroundMedia(gameId, controller.signal)
      .then(async (media) => {
        if (controller.signal.aborted) return;
        let imageUrls = media.imageUrls;
        if (imageUrls.length === 0) {
          try {
            const fallback = await fetchLauncherGameArtwork(controller.signal);
            imageUrls = fallback.artwork[gameId]?.backgroundUrls ?? [];
          } catch {
            // The game icon remains the final image fallback.
          }
        }
        if (controller.signal.aborted) return;
        setGameBackgrounds({ gameId, videoUrls: media.videoUrls, imageUrls });
        const shouldPlayVideo = media.videoUrls.length > 0 && (imageUrls.length === 0 || Math.random() < 0.5);
        if (shouldPlayVideo) {
          setIntroVideoUrl(media.videoUrls[Math.floor(Math.random() * media.videoUrls.length)]);
          setShowIntroVideo(true);
        } else {
          setShowIntroVideo(false);
        }
      })
      .catch(async () => {
        if (controller.signal.aborted) return;
        try {
          const fallback = await fetchLauncherGameArtwork(controller.signal);
          if (controller.signal.aborted) return;
          setGameBackgrounds({ gameId, videoUrls: [], imageUrls: fallback.artwork[gameId]?.backgroundUrls ?? [] });
        } catch {
          if (!controller.signal.aborted) setGameBackgrounds({ gameId, videoUrls: [], imageUrls: [] });
        }
        setShowIntroVideo(false);
      });

    return () => controller.abort();
  }, [gameId]);

  useEffect(() => {
    const candidates = [...new Set(backgroundUrls.filter(Boolean))];
    if (candidates.length === 0) return;

    let active = true;
    let currentUrl = "";
    const showRandomBackground = () => {
      const alternatives = candidates.filter((url) => url !== currentUrl);
      const pool = alternatives.length > 0 ? alternatives : candidates;
      const nextUrl = pool[Math.floor(Math.random() * pool.length)];
      const image = new Image();
      image.onload = () => {
        if (!active) return;
        currentUrl = nextUrl;
        setActiveGameBackground({ gameId, url: nextUrl });
      };
      image.src = nextUrl;
    };

    const initialTimeout = window.setTimeout(showRandomBackground, 0);
    const interval = candidates.length > 1 ? window.setInterval(showRandomBackground, 5000) : undefined;
    return () => {
      active = false;
      window.clearTimeout(initialTimeout);
      if (interval !== undefined) window.clearInterval(interval);
    };
  }, [backgroundUrls, gameId]);

  useEffect(() => {
    let active = true;
    setGame(undefined);
    setGameConfigError("");
    FSService.GetGameConfig(gameId)
      .then((config) => {
        if (active) setGame(config as unknown as GameConfig);
      })
      .catch((error: unknown) => {
        if (active) setGameConfigError(error instanceof Error ? error.message : "Could not load game configuration.");
      });
    return () => {
      active = false;
    };
  }, [gameId]);

  useEffect(() => {
    setInstallPath(localStorage.getItem(`installPath:${gameId}`) || game?.output || "");
    setSelectedBuild(null);
    setSelectedBuildKeys({});
    setIsInstallDialogOpen(false);
    setIsDownloadMenuOpen(false);
    setIsActionsMenuOpen(false);
  }, [gameId, game?.output]);

  useEffect(() => {
    if (!isDownloadMenuOpen || !game) return;

    let active = true;
    const groups = Object.entries(game.gameIds)
      .filter(([regionLabel, ids]) =>
        regionLabel !== "gameid" &&
        /^(OSREL|CNREL|OSBETA|CNBETA)/i.test(regionLabel) &&
        ids?.some((id) => id && id !== "gameid"),
      )
      .map(([regionLabel, ids]) => ({
        regionLabel,
        region: regionLabel.match(/^(OSREL|CNREL|OSBETA|CNBETA)(?:\s|$)/i)?.[1].toUpperCase() ?? "",
        ids: (ids ?? []).filter((id) => id && id !== "gameid"),
      }))
      .filter(({ region, ids }) => region && ids.length > 0);

    const initialVersions: Record<string, GameIdVersion> = {};
    for (const { regionLabel, ids } of groups) {
      for (const id of ids) {
        initialVersions[`${regionLabel}:${id}`] = { builds: [], loading: true };
      }
    }
    setGameIdVersions(initialVersions);

    void Promise.all(groups.map(async ({ regionLabel, region, ids }) => {
      try {
        const builds = (await FSService.GetSophonVersions(ids, region)) as unknown as SophonBuild[];
        if (!active) return;
        setGameIdVersions((current) => {
          const next = { ...current };
          for (const id of ids) {
            const candidates = builds.filter((build) => build.gameId === id);
            next[`${regionLabel}:${id}`] = {
              builds: candidates.map((build) => ({ ...build, regionLabel })),
              loading: false,
              ...(candidates.length > 0 ? {} : { error: "No version available" }),
            };
          }
          return next;
        });
      } catch (error) {
        if (!active) return;
        const message = error instanceof Error ? error.message : "Could not load version";
        setGameIdVersions((current) => {
          const next = { ...current };
          for (const id of ids) {
            next[`${regionLabel}:${id}`] = { builds: [], loading: false, error: message };
          }
          return next;
        });
      }
    }));

    return () => {
      active = false;
    };
  }, [game, isDownloadMenuOpen]);

  useEffect(() => {
    if (!isInstallDialogOpen || downloadMode !== "diff" || !selectedBuild || !game) {
      return;
    }

    let active = true;
    const packageName = downloadKind === "voice" ? voiceLanguage : game.package;
    setLoadingDiffVersions(true);
    setDiffVersions([]);
    setDiffFromVersion("");
    setDiffVersionsError("");
    FSService.GetSophonDiffVersions(
      selectedBuild.gameId,
      packageName,
      selectedBuild.version,
      selectedBuild.region,
      selectedBuild.branch,
      selectedBuild.launcherId,
    )
      .then((result) => {
        if (!active) return;
        const available = (result as unknown as string[]).filter(Boolean);
        setDiffVersions(available);
        if (available.length === 0) setDiffVersionsError("No source versions are available for diff updates.");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setDiffVersionsError(error instanceof Error ? error.message : "Could not load diff versions.");
      })
      .finally(() => {
        if (active) setLoadingDiffVersions(false);
      });

    return () => {
      active = false;
    };
  }, [downloadKind, downloadMode, game, isInstallDialogOpen, selectedBuild, voiceLanguage]);

  useEffect(() => {
    let active = true;
    setLaunchAvailable(false);
    const resolveLaunchPath = async () => {
      const savedPath = localStorage.getItem(`launchPath:${gameId}`);
      if (savedPath) {
        try {
          const exists = await FSService.FileExists(savedPath);
          if (!active) return;
          if (exists) {
            setLaunchPath(savedPath);
            setLaunchPathError("");
            setLaunchAvailable(true);
            return;
          }
          localStorage.removeItem(`launchPath:${gameId}`);
        } catch (error) {
          if (active) {
            setLaunchPathError(error instanceof Error ? error.message : "Could not check the game executable");
          }
          return;
        }
      }
      if (!game?.executable || !installPath) {
        setLaunchPath("");
        setLaunchPathError("");
        return;
      }
      try {
        const installRoot = isAbsolutePath(installPath)
          ? installPath
          : await FSService.Join(await FSService.GetLauncherDir(), installPath);
        const executable = await findGameExecutable(gameId, installRoot, game.executable);
        if (active) {
          setLaunchPath(executable);
          setLaunchAvailable(Boolean(executable));
          setLaunchPathError("");
        }
      } catch (error) {
        if (active) {
          setLaunchPath("");
          setLaunchAvailable(false);
          setLaunchPathError(error instanceof Error ? error.message : "Could not resolve the game executable path");
        }
      }
    };
    void resolveLaunchPath();
    return () => {
      active = false;
    };
  }, [gameId, game?.executable, installPath, downloading, pathRevision]);

  const chooseFolder = async () => {
    setSelectingFolder(true);
    try {
      const folder = await FSService.PickFolder();
      if (folder) {
        setInstallPath(folder);
        localStorage.setItem(`installPath:${gameId}`, folder);
        localStorage.removeItem(`launchPath:${gameId}`);
        setPathRevision(value => value + 1);
        setLaunchPath("");
        setLaunchAvailable(false);
        setLaunchPathError("");
        toast.success("Game location updated");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not select an installation folder");
    } finally {
      setSelectingFolder(false);
    }
  };

  const chooseExecutable = async () => {
    setSelectingExecutable(true);
    try {
      const path = await FSService.PickFile("exe");
      if (path) {
        if (!(await FSService.FileExists(path))) {
          toast.error("The selected game executable does not exist");
          return;
        }
        if (!/\.exe$/i.test(path)) {
          toast.error("Select an .exe file.");
          return;
        }
        const folder = await FSService.GetDir(path);
        setInstallPath(folder);
        localStorage.setItem(`installPath:${gameId}`, folder);
        setLaunchPath(path);
        setLaunchAvailable(true);
        setLaunchPathError("");
        localStorage.setItem(`launchPath:${gameId}`, path);
        setPathRevision(value => value + 1);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not select the game executable");
    } finally {
      setSelectingExecutable(false);
    }
  };

  const launchGame = async () => {
    if (useLauncherStore.getState().gameRunning) return;
    if (!launchPath) {
      toast.error("Choose the game executable first");
      return;
    }
    try {
      if (!(await FSService.FileExists(launchPath))) {
        toast.error("Game executable was not found. Select the game executable file.");
        return;
      }
      setGameRunning(true, gameId);
      const [success, message] = await FSService.StartApp(launchPath);
      if (!success) {
        throw new Error(message || "Could not start the game");
      }
      toast.success(`Launching ${game?.name ?? "game"}`);
    } catch (error) {
      if (useLauncherStore.getState().runningGameId === gameId) setGameRunning(false);
      toast.error(error instanceof Error ? error.message : "Could not launch the game");
    }
  };

  const toggleDownloadPause = async () => {
    const currentDownload = useSophonDownloadStore.getState().activeDownload;
    if (!currentDownload || (currentDownload.status !== "running" && currentDownload.status !== "paused")) {
      return;
    }

    setIsChangingDownloadState(true);
    try {
      const resume = currentDownload.status === "paused";
      const success = resume
        ? await FSService.ResumeDownloader()
        : await FSService.PauseDownloader();
      if (!success) {
        throw new Error(resume ? "Could not resume download" : "Could not pause download");
      }
      useSophonDownloadStore.getState().setDownloadStatus(resume ? "running" : "paused");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change download state");
    } finally {
      setIsChangingDownloadState(false);
    }
  };

  const chooseBuild = (build: SophonBuild) => {
    setSelectedBuild(build);
    setDownloadMode("full");
    setDiffVersions([]);
    setDiffFromVersion("");
    setIsDownloadMenuOpen(false);
    setIsInstallDialogOpen(true);
  };

  const startDownload = async () => {
    if (useSophonDownloadStore.getState().activeDownload) {
      toast.error("A download is already running. Use the download panel to manage it.");
      return;
    }
    if (!game || !selectedBuild || !isInstallDialogOpen) {
      toast.error("Choose a game ID before downloading.");
      return;
    }
    const output = installPath.trim();
    if (!output) {
      toast.error("Choose an installation folder first");
      return;
    }
    if (downloadMode === "diff" && !diffFromVersion) {
      toast.error("Choose the installed source version for the diff update.");
      return;
    }

    const kind = downloadKind;
    const packageName = kind === "voice" ? voiceLanguage : game.package;
    setIsInstallDialogOpen(false);
    startGlobalDownload({
      gameId,
      gameName: game.name,
      kind,
      status: "starting",
      progress: null,
    });
    localStorage.setItem(`installPath:${gameId}`, output);

    try {
      const success = await FSService.RunDownloader(
        selectedBuild.gameId,
        packageName,
        selectedBuild.version,
        output,
        selectedBuild.region,
        selectedBuild.branch,
        selectedBuild.launcherId,
        downloadMode,
        downloadMode === "diff" ? diffFromVersion : ""
      );
      if (!success) {
        if (useSophonDownloadStore.getState().activeDownload?.status === "canceling") {
          toast.info("Download canceled");
        } else {
          toast.error("Download failed");
        }
        return;
      }

      if (kind === "game" && game.executable) {
        try {
          const installRoot = isAbsolutePath(output)
            ? output
            : await FSService.Join(await FSService.GetLauncherDir(), output);
          const executable = await findGameExecutable(gameId, installRoot, game.executable);
          if (executable) {
            localStorage.setItem(`launchPath:${gameId}`, executable);
            setLaunchPath(executable);
            setLaunchAvailable(true);
            setLaunchPathError("");
          } else {
            localStorage.removeItem(`launchPath:${gameId}`);
            setLaunchPath("");
            setLaunchAvailable(false);
          }
        } catch (error) {
          localStorage.removeItem(`launchPath:${gameId}`);
          setLaunchPath("");
          setLaunchAvailable(false);
          const message = error instanceof Error ? error.message : "Could not locate the game executable";
          setLaunchPathError(message);
          toast.error(`Game downloaded, but its executable could not be detected: ${message}`);
        }
      }

      const progress = useSophonDownloadStore.getState().activeDownload?.progress;
      setGlobalDownloadProgress({
        percent: 100,
        downloaded: progress?.total ?? "",
        total: progress?.total ?? "",
        speed: "",
        eta: "",
        stage: "Complete",
        currentFile: "",
      });
      useSophonDownloadStore.getState().setDownloadStatus("completed");
      toast.success("Download complete");
      await new Promise((resolve) => window.setTimeout(resolve, 1500));
    } catch (error) {
      if (useSophonDownloadStore.getState().activeDownload?.status === "canceling") {
        toast.info("Download canceled");
      } else {
        toast.error(error instanceof Error ? error.message : "Download failed");
      }
    } finally {
      clearGlobalDownload();
    }
  };

  const regionLabel = selectedBuild?.regionLabel ?? selectedBuild?.region ?? game?.region ?? "";
  const isBetaRegion = /BETA/i.test(regionLabel);
  let downloadButtonLabel = launchAvailable ? (thisGameRunning ? "Game is running" : gameRunning ? "Another game is running" : "Open game") : "Download game";
  if (downloading) {
    switch (activeDownload?.status) {
      case "paused":
        downloadButtonLabel = "Resume download";
        break;
      case "running":
        downloadButtonLabel = activeDownload.kind === "voice" ? "Pause voice download" : "Pause game download";
        break;
      case "canceling":
        downloadButtonLabel = "Canceling download...";
        break;
      default:
        downloadButtonLabel = "Starting download...";
    }
  }
  const downloadButtonIcon = downloading
    ? activeDownload?.status === "paused"
      ? <Play size={16} fill="currentColor" />
      : <Pause size={16} />
    : launchAvailable
      ? <Play size={16} fill="currentColor" />
      : <Download size={18} />;
  const regionGroups = new Map<string, { ids: string[]; labels: Map<string, string> }>();
  for (const [regionLabel, configuredIds] of Object.entries(game?.gameIds ?? {})) {
    const region = regionLabel.match(/^(CNREL|CNBETA|OSREL|OSBETA)(?:\s|$)/i)?.[1].toUpperCase();
    const ids = (configuredIds ?? []).filter((id) => id && id !== "gameid");
    if (!region || ids.length === 0) continue;
    const group = regionGroups.get(region) ?? { ids: [], labels: new Map<string, string>() };
    for (const id of ids) {
      if (!group.ids.includes(id)) group.ids.push(id);
      group.labels.set(id, regionLabel);
    }
    regionGroups.set(region, group);
  }
  const regionOrder = ["CNREL", "CNBETA", "OSREL", "OSBETA"];
  const availableRegions = [...regionGroups.entries()].sort(
    ([left], [right]) => regionOrder.indexOf(left) - regionOrder.indexOf(right),
  );
  return (
    <div className="fixed inset-0 z-0 overflow-hidden text-white">
      <AnimatePresence initial={false} mode="sync">
        {showIntroVideo ? (
          <motion.video
            key={`intro-${gameId}-${introVideoUrl}`}
            src={introVideoUrl}
            autoPlay
            muted
            playsInline
            preload="auto"
            onEnded={() => setShowIntroVideo(false)}
            onError={() => setShowIntroVideo(false)}
            initial={{ opacity: 0, scale: prefersReducedMotion ? 1 : 1.035 }}
            animate={{ opacity: 1, scale: 1.025 }}
            exit={{ opacity: 0, scale: prefersReducedMotion ? 1 : 1.015 }}
            transition={{ duration: prefersReducedMotion ? 0 : 1.2, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <motion.img
            key={`artwork-${gameId}-${activeGameBackground?.url ?? gameShortcut?.icon ?? "fallback"}`}
            src={activeGameBackground?.gameId === gameId ? activeGameBackground.url : gameShortcut?.icon ?? ""}
            alt=""
            aria-hidden="true"
            initial={{ opacity: 0, scale: prefersReducedMotion ? 1 : 1.045 }}
            animate={{ opacity: 1, scale: 1.025 }}
            exit={{ opacity: 0, scale: prefersReducedMotion ? 1 : 1.015 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 1.35,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
      </AnimatePresence>
      <div className="absolute inset-0 bg-gradient-to-r from-[#080a12]/65 via-[#111427]/35 to-[#17102c]/10" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#080a12]/55 via-transparent to-[#111427]/15" />

      <header className="fixed bottom-24 left-[calc(76px+1rem)] z-30 flex max-w-[calc(100vw-9rem)] items-center gap-3 sm:bottom-8 sm:left-[calc(76px+2.5rem)] sm:max-w-[calc(100vw-30rem)]">
        {gameShortcut && (
          <img
            src={gameShortcut.icon}
            alt=""
            className="size-12 shrink-0 border-2 border-cyan-200/70 bg-black/50 object-cover shadow-[3px_3px_0_rgba(250,77,255,0.45)] sm:size-14"
          />
        )}
        <div className="min-w-0">
          <p className="arcade-kicker mb-1 text-[9px] sm:text-[10px]">PLAYER SELECT · {game?.region ?? "GAME"}</p>
          <h1 className="truncate font-black uppercase tracking-wide text-white drop-shadow-[3px_3px_0_rgba(250,77,255,0.5)] sm:text-2xl">
            {game?.name ?? "Game unavailable"}
          </h1>
          {!game && <p className="mt-1 text-xs text-rose-200">{gameConfigError || "Loading game configuration..."}</p>}
        </div>
      </header>

      <div className="fixed bottom-8 right-8 z-40 w-[min(20rem,calc(100vw-7rem))]">
        <div className="flex items-stretch gap-2">
          <div
            className="relative min-w-0 flex-1"
            onMouseEnter={() => setIsDownloadStatusHovered(true)}
            onMouseLeave={() => setIsDownloadStatusHovered(false)}
            onFocusCapture={() => setIsDownloadStatusHovered(true)}
            onBlurCapture={(event) => {
              if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
                setIsDownloadStatusHovered(false);
              }
            }}
          >
            {activeDownload && isDownloadStatusHovered && (
              <div className="absolute bottom-full right-0 z-50 w-[min(25rem,calc(100vw-6rem))] animate-[download-menu-pop_180ms_ease-out_both]">
                <SophonDownloadStatus showControls={false} showCancelControl />
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                if (downloading) {
                  void toggleDownloadPause();
                } else if (launchAvailable) {
                  void launchGame();
                } else {
                  setDownloadKind("game");
                  setIsDownloadMenuOpen(true);
                }
              }}
              disabled={
                !game ||
                isChangingDownloadState ||
                (downloading && activeDownload?.status !== "running" && activeDownload?.status !== "paused") ||
                (!downloading && launchAvailable && gameRunning)
              }
              className="arcade-button arcade-button--primary flex min-h-12 w-full items-center justify-center gap-2 px-4 py-3 text-xs disabled:cursor-not-allowed"
            >
              {downloadButtonIcon}
              {downloadButtonLabel}
              {downloading && (
                <span className="ml-1 inline-flex shrink-0 items-center border-l border-black/20 pl-2 font-mono tabular-nums">
                  {activeDownload?.progress?.percent ?? 0}%
                </span>
              )}
            </button>
          </div>
          <button
            type="button"
            aria-label="More game actions"
            aria-haspopup="menu"
            aria-expanded={isActionsMenuOpen}
            onClick={() => setIsActionsMenuOpen((open) => !open)}
            disabled={!game || downloading}
            className="arcade-button grid min-h-12 w-12 shrink-0 place-items-center px-0 disabled:opacity-50"
          >
            <Menu size={20} />
          </button>
        </div>
        {launchPathError && (
          <p className="mt-2 truncate text-right text-[10px] text-rose-200 drop-shadow" title={launchPathError}>
            {launchPathError}
          </p>
        )}
        {isActionsMenuOpen && (
          <>
            <button
              type="button"
              aria-label="Close game actions menu"
              className="fixed inset-0 z-[35] cursor-default"
              onClick={() => setIsActionsMenuOpen(false)}
            />
            <div role="menu" aria-label="Game actions" className="absolute bottom-full right-0 z-50 mb-3 w-full overflow-hidden border border-cyan-200/35 bg-[#080b16]/95 p-2 shadow-[0_12px_36px_rgba(0,0,0,0.65),0_0_24px_rgba(83,246,255,0.08)] backdrop-blur-xl animate-[download-menu-pop_180ms_ease-out_both]">
              <div className="flex items-center justify-between border-b border-white/10 px-3 pb-2.5 pt-1">
                <span className="arcade-kicker text-[9px]">Game options</span>
                <span className="max-w-36 truncate text-[9px] uppercase tracking-wider text-white/40">{game?.name}</span>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setDownloadKind("game");
                  setIsActionsMenuOpen(false);
                  setIsDownloadMenuOpen(true);
                }}
                className="group flex w-full items-center gap-3 border-b border-white/5 px-3 py-3 text-left text-xs font-bold text-white/85 transition hover:bg-cyan-200/[0.08] hover:text-cyan-100"
              >
                <span className="grid size-8 shrink-0 place-items-center border border-cyan-200/20 bg-cyan-200/[0.06] text-cyan-100 group-hover:border-cyan-200/50">
                  <Download size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block">Download / update game</span>
                  <span className="mt-1 block text-[10px] font-normal text-white/45">Choose a game ID and version</span>
                </span>
                <ChevronRight size={15} className="text-white/30 transition group-hover:translate-x-0.5 group-hover:text-cyan-100" />
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setDownloadKind("voice");
                  setIsActionsMenuOpen(false);
                  setIsDownloadMenuOpen(true);
                }}
                className="group flex w-full items-center gap-3 border-b border-white/5 px-3 py-3 text-left text-xs font-bold text-white/85 transition hover:bg-cyan-200/[0.08] hover:text-cyan-100"
              >
                <span className="grid size-8 shrink-0 place-items-center border border-cyan-200/20 bg-cyan-200/[0.06] text-cyan-100 group-hover:border-cyan-200/50">
                  <Headphones size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block">Download voice pack</span>
                  <span className="mt-1 block text-[10px] font-normal text-white/45">Select a language and game ID</span>
                </span>
                <ChevronRight size={15} className="text-white/30 transition group-hover:translate-x-0.5 group-hover:text-cyan-100" />
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsActionsMenuOpen(false);
                  void chooseFolder();
                }}
                disabled={selectingFolder}
                className="group flex w-full items-center gap-3 px-3 py-3 text-left text-xs font-bold text-white/85 transition hover:bg-cyan-200/[0.08] hover:text-cyan-100 disabled:opacity-50"
              >
                <span className="grid size-8 shrink-0 place-items-center border border-white/10 bg-white/[0.03] text-white/65 group-hover:border-cyan-200/40 group-hover:text-cyan-100">
                  <FolderOpen size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block">{selectingFolder ? "Choosing folder..." : "Change game location"}</span>
                  <span className="mt-1 block truncate text-[10px] font-normal text-white/40">{installPath || "No location selected"}</span>
                </span>
                <ChevronRight size={15} className="text-white/30 transition group-hover:translate-x-0.5 group-hover:text-cyan-100" />
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsActionsMenuOpen(false);
                  void chooseExecutable();
                }}
                disabled={selectingExecutable}
                className="group flex w-full items-center gap-3 px-3 py-3 text-left text-xs font-bold text-white/85 transition hover:bg-cyan-200/[0.08] hover:text-cyan-100 disabled:opacity-50"
              >
                <span className="grid size-8 shrink-0 place-items-center border border-white/10 bg-white/[0.03] text-white/65 group-hover:border-cyan-200/40 group-hover:text-cyan-100">
                  <HardDrive size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block">{selectingExecutable ? "Choosing file..." : "Choose game executable"}</span>
                  <span className="mt-1 block truncate text-[10px] font-normal text-white/40">{launchPath || "Set the installed game file"}</span>
                </span>
                <ChevronRight size={15} className="text-white/30 transition group-hover:translate-x-0.5 group-hover:text-cyan-100" />
              </button>
            </div>
          </>
        )}
      </div>

      {isDownloadMenuOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm animate-[download-menu-in_180ms_ease-out_both] motion-reduce:animate-none"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsDownloadMenuOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="download-menu-title"
            className="arcade-frame w-full max-w-2xl overflow-hidden text-white animate-[download-menu-pop_320ms_cubic-bezier(0.22,1,0.36,1)_both] motion-reduce:animate-none"
          >
            <header className="relative flex items-center justify-between border-b border-cyan-100/15 bg-gradient-to-r from-cyan-300/[0.08] via-transparent to-fuchsia-300/[0.06] px-5 py-5 sm:px-7">
              <div>
                <p className="arcade-kicker text-[9px]">{downloadKind === "voice" ? "Additional content" : "Game download"} · {game?.name}</p>
                <h2 id="download-menu-title" className="mt-1 text-xl font-black uppercase tracking-wide sm:text-2xl">
                  {downloadKind === "voice" ? "Select voice pack source" : "Choose region and version"}
                </h2>
                <p className="mt-1 text-[11px] text-white/45">Choose a region, then select the version to download.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsDownloadMenuOpen(false)}
                aria-label="Close game ID selection"
                className="grid size-9 shrink-0 place-items-center border border-white/10 text-white/55 transition hover:border-cyan-200/50 hover:bg-cyan-200/10 hover:text-white"
              >
                <X size={19} />
              </button>
            </header>

            <div className="max-h-[min(65vh,34rem)] space-y-3 overflow-y-auto p-5 sm:p-7">
              {downloadKind === "voice" && (
                <label className="mb-5 block border border-white/10 bg-white/[0.025] p-4 text-sm">
                  <span className="arcade-kicker mb-2 block text-[9px]">Voice language</span>
                  <select
                    aria-label="Voice language"
                    className="select select-bordered h-11 min-h-11 w-full rounded-none border-cyan-200/25 bg-[#090b15] text-white focus:border-cyan-200"
                    value={voiceLanguage}
                    onChange={(event) => setVoiceLanguage(event.target.value)}
                  >
                    <option value="zh-cn">Chinese</option>
                    <option value="en-us">English</option>
                    <option value="ja-jp">Japanese</option>
                    <option value="ko-kr">Korean</option>
                  </select>
                </label>
              )}
              {availableRegions.map(([regionName, group]) => {
                  const versionInfos = group.ids.map((id) => gameIdVersions[`${group.labels.get(id)}:${id}`]);
                  const builds = versionInfos.flatMap((info) => info?.builds ?? []);
                  const buildMap = new Map<string, SophonBuild>();
                  for (const build of builds) {
                    buildMap.set([build.gameId, build.launcherId, build.version, build.branch].join(":"), build);
                  }
                  const uniqueBuilds = [...buildMap.values()].sort((left, right) =>
                    right.version.localeCompare(left.version, undefined, { numeric: true }),
                  );
                  const uniqueVersionCount = new Set(uniqueBuilds.map((build) => `${build.version}:${build.branch}`)).size;
                  const serverLabels = new Set(uniqueBuilds.map((build) => group.labels.get(build.gameId) ?? regionName));
                  const hasNamedServers = [...serverLabels].some((label) => label !== regionName);
                  const isLoading = versionInfos.some((info) => !info || info.loading);
                  const selectedKey = selectedBuildKeys[regionName] ?? (uniqueBuilds[0]
                    ? [uniqueBuilds[0].gameId, uniqueBuilds[0].launcherId, uniqueBuilds[0].version, uniqueBuilds[0].branch].join(":")
                    : "");
                  const selectedRegionBuild = uniqueBuilds.find((build) =>
                    [build.gameId, build.launcherId, build.version, build.branch].join(":") === selectedKey,
                  );
                  const regionError = versionInfos.find((info) => info?.error)?.error;
                  return (
                    <div
                      key={regionName}
                      className="border border-white/10 bg-gradient-to-r from-white/[0.045] to-transparent p-4 transition hover:border-cyan-200/35 hover:from-cyan-200/[0.06]"
                    >
                      <div className="mb-3 flex items-center gap-3">
                        <span className="grid size-10 shrink-0 place-items-center border border-cyan-200/20 bg-cyan-200/[0.06] font-mono text-[10px] font-black text-cyan-100">
                          {regionName.slice(0, 2)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-white">{regionName}</span>
                            <span className={`border px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider ${regionName.includes("BETA") ? "border-fuchsia-200/25 bg-fuchsia-300/[0.06] text-fuchsia-100/80" : "border-emerald-200/20 bg-emerald-300/[0.05] text-emerald-100/75"}`}>
                              {regionName.includes("BETA") ? "Beta" : "Release"}
                            </span>
                          </div>
                          <span className="text-[10px] text-white/40">
                            {isLoading
                              ? "Loading versions..."
                              : `${hasNamedServers ? `${serverLabels.size} server${serverLabels.size === 1 ? "" : "s"} · ` : ""}${uniqueVersionCount} version${uniqueVersionCount === 1 ? "" : "s"} available`}
                          </span>
                        </div>
                      </div>
                      {uniqueBuilds.length > 0 ? (
                        <div className="flex gap-2">
                          <select
                            aria-label={`${regionName} version`}
                            value={selectedKey}
                            onChange={(event) => setSelectedBuildKeys((current) => ({ ...current, [regionName]: event.target.value }))}
                            className="select select-bordered h-10 min-h-10 min-w-0 flex-1 rounded-none border-cyan-200/25 bg-[#090b15] text-white"
                          >
                            {uniqueBuilds.map((build) => {
                              const key = [build.gameId, build.launcherId, build.version, build.branch].join(":");
                              const configuredServerLabel = group.labels.get(build.gameId) ?? "";
                              const serverName = configuredServerLabel.replace(/^(OSREL|CNREL|OSBETA|CNBETA)\s*/i, "").trim();
                              return (
                                <option key={key} value={key}>
                                  {serverName ? `${serverName} · ` : ""}{build.version} · {build.branch === "pre_download" ? "Pre-download" : "Main"}
                                </option>
                              );
                            })}
                          </select>
                          <button
                            type="button"
                            disabled={!selectedRegionBuild}
                            onClick={() => selectedRegionBuild && chooseBuild(selectedRegionBuild)}
                            className="arcade-button inline-flex shrink-0 items-center gap-1 px-3 text-[9px] disabled:opacity-50"
                          >
                            Select <ChevronRight size={13} />
                          </button>
                        </div>
                      ) : (
                        <p className="text-[10px] text-amber-100/55">
                          {isLoading ? "Checking available versions..." : regionError || "No versions available"}
                        </p>
                      )}
                    </div>
                  );
                })}
              {availableRegions.length === 0 && (
                <p className="border border-amber-200/15 bg-amber-300/[0.04] px-4 py-6 text-center text-sm text-amber-100/70">No game IDs are configured for this game.</p>
              )}
            </div>
          </section>
        </div>
      )}

      {isInstallDialogOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-dialog-title"
            className="arcade-frame w-full max-w-xl overflow-hidden text-white"
          >
            <header className="flex items-center justify-between border-b border-white/10 px-6 py-5">
              <div>
                <p className="arcade-kicker">Installation setup · Player config</p>
                <h2 id="install-dialog-title" className="mt-1 text-lg font-black uppercase">Choose installation folder</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsInstallDialogOpen(false)}
                aria-label="Close installation setup"
                className="rounded-lg p-2 text-white/60 transition hover:bg-white/10 hover:text-white"
              >
                <X size={19} />
              </button>
            </header>

            <div className="space-y-5 px-6 py-5">
              <div>
                <p className="mb-2 text-sm font-semibold text-white/80">Download method</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDownloadMode("full");
                      setDiffFromVersion("");
                    }}
                    disabled={downloading}
                    aria-pressed={downloadMode === "full"}
                    className={`border px-3 py-2.5 text-left transition ${downloadMode === "full" ? "border-cyan-200/60 bg-cyan-200/10 text-cyan-50" : "border-white/10 bg-black/20 text-white/60 hover:border-white/25"}`}
                  >
                    <span className="block text-xs font-bold uppercase">Full download</span>
                    <span className="mt-1 block text-[10px] text-white/45">Download all files for this version</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDownloadMode("diff")}
                    disabled={downloading}
                    aria-pressed={downloadMode === "diff"}
                    title="Download only chunks that differ from the selected source version"
                    className={`border px-3 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${downloadMode === "diff" ? "border-cyan-200/60 bg-cyan-200/10 text-cyan-50" : "border-white/10 bg-black/20 text-white/60 hover:border-white/25"}`}
                  >
                    <span className="block text-xs font-bold uppercase">Diff update</span>
                    <span className="mt-1 block text-[10px] text-white/45">Download changed chunks from the selected source version</span>
                  </button>
                </div>
                {downloadMode === "diff" && (
                  <div className="mt-3">
                    <label htmlFor="diff-source-version" className="mb-2 block text-xs font-semibold text-white/70">
                      {downloadKind === "voice" ? "Voice pack diff range" : "Diff version range"}
                    </label>
                    <select
                      id="diff-source-version"
                      value={diffFromVersion}
                      onChange={(event) => setDiffFromVersion(event.target.value)}
                      disabled={loadingDiffVersions || diffVersions.length === 0}
                      className="select select-bordered h-10 min-h-10 w-full rounded-none border-cyan-200/25 bg-[#090b15] text-white disabled:text-white/40"
                    >
                      <option value="">
                        {loadingDiffVersions ? "Loading available diff ranges..." : "Choose diff range"}
                      </option>
                      {diffVersions.map((sourceVersion) => (
                        <option key={sourceVersion} value={sourceVersion}>
                          {`${sourceVersion}-${selectedBuild?.version ?? ""}`}
                        </option>
                      ))}
                    </select>
                    {diffVersionsError && <p className="mt-2 text-[10px] text-amber-100/70">{diffVersionsError}</p>}
                  </div>
                )}
              </div>
              <div>
                <label htmlFor="install-path" className="mb-2 block text-sm font-semibold text-white/80">
                  Game installation path
                </label>
                <div className="flex gap-2">
                  <div className="relative min-w-0 flex-1">
                    <HardDrive size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
                    <input
                      id="install-path"
                      value={installPath}
                      onChange={(event) => setInstallPath(event.target.value)}
                      disabled={downloading}
                      className="h-11 w-full rounded-none border border-cyan-200/25 bg-black/40 pl-10 pr-3 text-sm outline-none transition placeholder:text-white/35 focus:border-cyan-200"
                      placeholder="Select where game files will be installed"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={chooseFolder}
                    disabled={selectingFolder || downloading}
                    className="arcade-button flex h-11 shrink-0 items-center gap-2 px-3 text-[10px] disabled:opacity-50"
                  >
                    <FolderOpen size={16} />
                    {selectingFolder ? "Opening..." : "Browse"}
                  </button>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-white/45">
                  {downloadMode === "diff"
                    ? "Select the folder containing the installed source version. Missing or changed chunks will be downloaded."
                    : "Choose a folder with enough free space. The launcher will create it if it does not exist."}
                </p>
              </div>

              <div className="relative overflow-hidden border border-cyan-200/20 bg-gradient-to-br from-cyan-200/[0.07] via-[#111526] to-fuchsia-200/[0.05] p-4 sm:p-5">
                <div className="absolute right-0 top-0 h-20 w-20 translate-x-1/3 -translate-y-1/3 rounded-full bg-cyan-200/[0.08] blur-2xl" />
                <div className="relative flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center border border-emerald-200/20 bg-emerald-300/[0.06] text-emerald-200">
                    <CheckCircle2 size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-white">
                        {game?.name} · {downloadKind === "voice" ? `${voiceLanguage} voice pack` : "Game files"}
                      </p>
                      {selectedBuild && (
                        <span className={`border px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider ${isBetaRegion ? "border-fuchsia-200/25 text-fuchsia-100/80" : "border-emerald-200/20 text-emerald-100/75"}`}>
                          {isBetaRegion ? "Beta channel" : "Release channel"}
                        </span>
                      )}
                    </div>
                    <p className="mt-3 text-[9px] font-bold uppercase tracking-[0.18em] text-cyan-100/55">Selected version</p>
                    <p className="mt-1 break-all font-mono text-lg font-black leading-tight text-cyan-50 sm:text-xl">
                      {selectedBuild?.version ?? "No build selected"}
                    </p>
                    {selectedBuild && (
                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-white/45">
                        <span>{selectedBuild.branch === "pre_download" ? "Pre-download" : "Main branch"}</span>
                        <span>{regionLabel}</span>
                        <span className="font-mono">{selectedBuild.gameId}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <footer className="flex justify-end gap-3 border-t border-white/10 px-6 py-4">
              <button
                type="button"
                onClick={() => setIsInstallDialogOpen(false)}
                className="border border-white/15 px-4 py-2.5 text-xs font-bold uppercase text-white/65 transition hover:bg-white/5 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={startDownload}
                disabled={!selectedBuild || !installPath.trim() || downloading || (downloadMode === "diff" && (!diffFromVersion || loadingDiffVersions))}
                className="arcade-button arcade-button--primary flex items-center gap-2 px-5 py-2.5 text-[10px] disabled:cursor-not-allowed"
              >
                <Download size={16} />
                Start download
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
