import { useEffect, useState } from "react";
import { ExternalLink, FolderOpen, Gamepad2, Home, Image as ImageIcon, Languages, Menu, Minus, Monitor, Play, RefreshCw, RotateCcw, Server, Settings, ShieldCheck, Wrench, X } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "react-toastify";
import { FSService } from "@bindings/SilverWolf999-launcher/internal/fs-service";
import { GitService } from "@bindings/SilverWolf999-launcher/internal/git-service";
import { LanguageService } from "@bindings/SilverWolf999-launcher/internal/language-service";
import { AppService } from "@bindings/SilverWolf999-launcher/internal/app-service";
import { UpdateLauncher } from "@/helper/launcher";
import useLauncherStore from "@/stores/launcherStore";
import useSettingStore from "@/stores/settingStore";
import { getStarRailSystemsPath, saveStarRailSystemsPath } from "@/helper/gamePaths";
import { fetchLauncherGameArtwork, launcherGames } from "@/helper/games";
import "./hkrpgSystems.css";

type Panel = "home" | "language" | "patch";
type Mode = "server" | "proxy" | "patch";

function absolute(path: string) {
    return /^[a-zA-Z]:[\\/]/.test(path) || path.startsWith("\\\\") || path.startsWith("/");
}

export default function HKRPGSystemsPage() {
    const navigate = useNavigate();
    const game = launcherGames.find((item) => item.id === "StarRail");
    const [background, setBackground] = useState("/bg.jpg");
    const [panel, setPanel] = useState<Panel>("home");
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [settingsWorking, setSettingsWorking] = useState("");
    const [launcherVersion, setLauncherVersion] = useState("");
    const [launcherUpdateVersion, setLauncherUpdateVersion] = useState("");
    const [launcherVersionStatus, setLauncherVersionStatus] = useState("");
    const [serverVersionStatus, setServerVersionStatus] = useState("");
    const [uidOpen, setUidOpen] = useState(false);
    const [quickMenuOpen, setQuickMenuOpen] = useState(false);
    const [backgroundUrlOpen, setBackgroundUrlOpen] = useState(false);
    const [backgroundUrlInput, setBackgroundUrlInput] = useState("");
    const [videoSource, setVideoSource] = useState(() => localStorage.getItem("hkrpgSystemsVideo") || "/video4.mp4");
    const [gameDir, setGameDir] = useState(getStarRailSystemsPath);
    const [resolvedGameDir, setResolvedGameDir] = useState("");
    const [gameExecutableAvailable, setGameExecutableAvailable] = useState(false);
    const [pathRevision, setPathRevision] = useState(0);
    const [mode, setMode] = useState<Mode>(() => (localStorage.getItem("hkrpgConnectionMode") as Mode) || "server");
    const [working, setWorking] = useState("");
    const [status, setStatus] = useState("");
    const [selectedText, setSelectedText] = useState("en");
    const [selectedVoice, setSelectedVoice] = useState("en");
    const [uid, setUid] = useState({ beta_text: "", version_text: "" });
    const [uidSaved, setUidSaved] = useState({ beta_text: "", version_text: "" });
    const [thaiPackage, setThaiPackage] = useState("");
    const [thaiLive, setThaiLive] = useState("");
    const [thaiDispatch, setThaiDispatch] = useState("./server");
    const { serverRunning, setServerRunning, proxyRunning, setProxyRunning, gameRunning, runningGameId, setGameRunning } = useLauncherStore();
    const thisGameRunning = gameRunning && (!runningGameId || runningGameId === "StarRail");
    const { closingOption, setClosingOption } = useSettingStore();

    useEffect(() => {
        const controller = new AbortController();
        fetchLauncherGameArtwork(controller.signal)
            .then((result) => {
                const images = result.artwork?.StarRail?.backgroundUrls ?? [];
                if (images.length) setBackground(images[0]);
            })
            .catch(() => undefined);
        return () => controller.abort();
    }, []);

    useEffect(() => {
        let active = true;
        if (!gameDir) {
            setResolvedGameDir("");
            return () => { active = false; };
        }
        void (async () => {
            try {
                const resolved = absolute(gameDir) ? gameDir : await FSService.Join(await FSService.GetLauncherDir(), gameDir);
                if (active) setResolvedGameDir(resolved);
            } catch (error) {
                if (active) toast.error(error instanceof Error ? error.message : "Could not resolve game folder");
            }
        })();
        return () => { active = false; };
    }, [gameDir]);

    useEffect(() => {
        let active = true;
        if (!resolvedGameDir) {
            setGameExecutableAvailable(false);
            return () => { active = false; };
        }
        void (async () => {
            try {
                const executable = await FSService.Join(resolvedGameDir, mode === "patch" ? "launcher.exe" : "StarRail.exe");
                const exists = await FSService.FileExists(executable);
                if (active) setGameExecutableAvailable(exists);
            } catch (error) {
                if (active) {
                    setGameExecutableAvailable(false);
                    toast.error(error instanceof Error ? error.message : "Could not check the Star Rail executable");
                }
            }
        })();
        return () => { active = false; };
    }, [mode, resolvedGameDir, pathRevision]);

    useEffect(() => localStorage.setItem("hkrpgConnectionMode", mode), [mode]);
    useEffect(() => localStorage.setItem("hkrpgSystemsVideo", videoSource), [videoSource]);
    useEffect(() => {
        if (panel !== "home") setQuickMenuOpen(false);
    }, [panel]);

    const openWebShortcut = (url: string) => {
        toast.info(`Opening ${new URL(url).hostname}`);
        window.open(url, "_blank", "noopener,noreferrer");
    };

    const selectMode = (nextMode: Mode) => {
        setMode(nextMode);
        toast.info(`Connection method set to ${nextMode === "server" ? "Private server" : nextMode === "proxy" ? "Proxy" : "Patched launcher"}`);
    };

    const changeBackground = (source: string, label: string) => {
        setVideoSource(source);
        toast.success(`${label} selected`);
    };

    const openFolder = async (path: string, label: string) => {
        const [ok, error] = await FSService.OpenFolder(path);
        if (!ok) return toast.error(error || `Could not open ${label}`);
        toast.success(`${label} opened`);
    };

    const resizeWindow = async (width: number, height: number) => {
        toast.info(`Changing window size to ${width} × ${height}…`);
        const [ok, error] = await AppService.SetWindowSize(width, height);
        if (!ok) return toast.error(error || "Could not resize the launcher");
        toast.success(`Window size changed to ${width} × ${height}`);
    };

    const setBackgroundFromUrl = () => {
        try {
            const parsed = new URL(backgroundUrlInput.trim());
            if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("Use an http or https video URL");
            setVideoSource(parsed.href);
            setBackgroundUrlOpen(false);
            setBackgroundUrlInput("");
            toast.success("Background video updated");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Enter a valid URL");
        }
    };

    const chooseFolder = async () => {
        try {
            const folder = await FSService.PickFolder();
            if (!folder) return;
            setGameDir(folder);
            setGameExecutableAvailable(false);
            setPathRevision(value => value + 1);
            saveStarRailSystemsPath(folder);
            toast.success("Game Systems location updated");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not select the game folder");
        }
    };

    const chooseGameExecutable = async () => {
        setWorking("select-game");
        try {
            const executable = await FSService.PickFile("exe");
            if (!executable) return;
            const name = executable.split(/[\\/]/).pop()?.toLowerCase();
            if (name !== "starrail.exe" && name !== "launcher.exe") {
                toast.error("Select StarRail.exe or launcher.exe from the Star Rail installation folder.");
                return;
            }
            if (!(await FSService.FileExists(executable))) {
                toast.error("The selected game executable does not exist.");
                return;
            }
            const folder = await FSService.GetDir(executable);
            setGameDir(folder);
            saveStarRailSystemsPath(folder);
            setResolvedGameDir(folder);
            setGameExecutableAvailable(false);
            setPathRevision(value => value + 1);
            toast.success("Star Rail game location selected");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not select the Star Rail executable");
        } finally {
            setWorking("");
        }
    };

    const prepareServer = async () => {
        setWorking("server");
        toast.info("Preparing private server files…");
        try {
            const [ok, version, error] = await GitService.GetLatestHKRPGServerVersion();
            if (!ok) throw new Error(error || "Could not check server");
            const [downloaded, downloadError] = await GitService.DownloadHKRPGServerProgress(version);
            if (!downloaded) throw new Error(downloadError || "Could not download server");
            const [extracted, extractError] = await GitService.ExtractHKRPGServer(version);
            if (!extracted) throw new Error(extractError || "Could not extract server");
            setStatus(`Server ${version} ready`);
            toast.success(`Server ${version} is ready`);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setStatus(message);
            toast.error(message);
        } finally {
            setWorking("");
        }
    };

    const prepareProxy = async () => {
        setWorking("proxy");
        toast.info("Preparing proxy files…");
        try {
            const [downloaded, downloadError] = await GitService.DownloadHKRPGProxyProgress();
            if (!downloaded) throw new Error(downloadError || "Could not download proxy");
            const [extracted, extractError] = await GitService.ExtractHKRPGProxy();
            if (!extracted) throw new Error(extractError || "Could not extract proxy");
            setStatus("Proxy ready");
            toast.success("Proxy files are ready");
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setStatus(message);
            toast.error(message);
        } finally {
            setWorking("");
        }
    };

    const preparePatch = async () => {
        if (!resolvedGameDir) { toast.error("Select the game folder first"); return; }
        setWorking("patch");
        toast.info("Installing the game patch…");
        try {
            const [downloaded, downloadError] = await GitService.DownloadHKRPGPatchProgress();
            if (!downloaded) throw new Error(downloadError || "Could not download patch");
            const [installed, installError] = await GitService.InstallHKRPGPatch(resolvedGameDir);
            if (!installed) throw new Error(installError || "Could not install patch");
            setStatus("Patch installed");
            toast.success("Game patch installed");
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setStatus(message);
            toast.error(message);
        } finally {
            setWorking("");
        }
    };

    const launch = async () => {
        if (gameRunning) return;
        try {
            if (!resolvedGameDir) {
                await chooseGameExecutable();
                return;
            }
            const gameExecutable = mode === "patch" ? "launcher.exe" : "StarRail.exe";
            const executable = await FSService.Join(resolvedGameDir, gameExecutable);
            if (!(await FSService.FileExists(executable))) {
                toast.info(`Choose ${gameExecutable} from the Star Rail installation folder.`);
                await chooseGameExecutable();
                return;
            }
            setWorking("launch");
            toast.info(`Starting Honkai: Star Rail with ${mode} mode…`);
            if (!serverRunning) {
                const [ok, error] = await FSService.StartHKRPGServer();
                if (!ok) throw new Error(error || "Could not start server");
                setServerRunning(true);
            }
            if (mode === "proxy" && !proxyRunning) {
                const proxy = await FSService.ResolveLauncherPath("proxy/Proxy.exe");
                const [ok, error] = await FSService.StartWithConsole(proxy);
                if (!ok) throw new Error(error || "Could not start proxy");
                setProxyRunning(true);
            }
            await new Promise((resolve) => window.setTimeout(resolve, 2000));
            setGameRunning(true, "StarRail");
            const [ok, error] = mode === "patch"
                ? await FSService.StartWithConsole(executable)
                : await FSService.StartApp(executable);
            if (!ok) throw new Error(error || "Could not start game");
            toast.success("Honkai: Star Rail started");
        } catch (error) {
            if (useLauncherStore.getState().runningGameId === "StarRail") setGameRunning(false);
            toast.error(error instanceof Error ? error.message : "Could not launch game");
        } finally {
            setWorking("");
        }
    };

    const applyLanguage = async () => {
        if (!resolvedGameDir) { toast.error("Select the game folder first"); return; }
        setWorking("language");
        toast.info("Applying game language…");
        try {
            const path = await FSService.Join(resolvedGameDir, "StarRail_Data", "StreamingAssets", "DesignData", "Windows");
            const [ok, error] = await LanguageService.SetLanguage(path, selectedText, selectedVoice);
            if (!ok) throw new Error(error || "Could not set language");
            toast.success("Game language updated. Restart the game to use the new language.");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not update language");
        } finally {
            setWorking("");
        }
    };

    const runThai = async (action: "install" | "build" | "restore") => {
        setWorking("thai");
        const toastId = toast.loading(action === "install" ? "Installing Thai package…" : action === "build" ? "Building Thai text…" : "Restoring Thai text…");
        try {
            const [ok, message] = action === "install"
                ? await LanguageService.InstallThaiPatch(resolvedGameDir, thaiPackage)
                : action === "build"
                    ? await LanguageService.BuildThaiText(resolvedGameDir, thaiLive, thaiDispatch)
                    : await LanguageService.RestoreThaiText(resolvedGameDir, thaiDispatch);
            if (!ok) throw new Error(message);
            toast.update(toastId, {
                render: action === "install" ? "Thai package installed" : action === "build" ? "Thai text build completed" : "Thai text restored",
                type: "success",
                isLoading: false,
                autoClose: 5000,
            });
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            toast.update(toastId, { render: message, type: "error", isLoading: false, autoClose: 9000 });
        } finally {
            setWorking("");
        }
    };

    const openUID = async () => {
        try {
            const value = await FSService.ReadHKRPGUIDCustom() as unknown as { beta_text: string; version_text: string };
            setUid(value);
            setUidSaved(value);
            setUidOpen(true);
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not read UID custom");
        }
    };

    const saveUID = async () => {
        try {
            await FSService.SaveHKRPGUIDCustom(uid as never);
            setUidSaved(uid);
            toast.success("UID custom saved");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not save UID custom");
        }
    };

    const checkLauncherUpdates = async () => {
        setSettingsWorking("launcher-check");
        toast.info("Checking launcher version…");
        try {
            const [currentOK, current] = await AppService.GetCurrentLauncherVersion();
            if (!currentOK) throw new Error("Could not read the installed launcher version");
            setLauncherVersion(current);
            const [latestOK, latest, error] = await GitService.GetLatestLauncherVersion();
            if (!latestOK) throw new Error(error || "Could not check launcher updates");
            setLauncherUpdateVersion(current === latest ? "" : latest);
            setLauncherVersionStatus(current === latest ? "You are using the latest version." : `Version ${latest} is available.`);
            toast.success(current === latest ? "Launcher is up to date" : `Launcher update ${latest} is available`);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setLauncherVersionStatus(message);
            toast.error(message);
        } finally {
            setSettingsWorking("");
        }
    };

    const installLauncherUpdate = async () => {
        if (!launcherUpdateVersion) return;
        setSettingsWorking("launcher-update");
        toast.info(`Installing launcher update ${launcherUpdateVersion}…`);
        try {
            await UpdateLauncher(launcherUpdateVersion);
            setLauncherVersionStatus(`Launcher ${launcherUpdateVersion} installed. Restart to finish updating.`);
            setLauncherVersion(launcherUpdateVersion);
            setLauncherUpdateVersion("");
        } catch (error) {
            setLauncherVersionStatus(error instanceof Error ? error.message : String(error));
        } finally {
            setSettingsWorking("");
        }
    };

    const checkServerVersion = async () => {
        setSettingsWorking("server-check");
        toast.info("Checking server version…");
        try {
            const [ok, version, error] = await GitService.GetLatestHKRPGServerVersion();
            if (!ok) throw new Error(error || "Could not check server version");
            setServerVersionStatus(`Latest server version: ${version}`);
            toast.success(`Latest server version: ${version}`);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setServerVersionStatus(message);
            toast.error(message);
        } finally {
            setSettingsWorking("");
        }
    };

    const nav = [
        ["home", "Home", Gamepad2],
        ["language", "Language", Languages],
        ["patch", "Game Patcher", Wrench],
    ] as const;

    return (
        <main className="hkrpg-systems">
            <video key={videoSource} className="hkrpg-systems__background" autoPlay loop muted playsInline preload="metadata" poster={background} aria-hidden="true">
                <source src={videoSource} type="video/mp4" />
            </video>
            <div className="hkrpg-systems__shade" />
            <aside className="hkrpg-systems__sidebar">
                <div className="hkrpg-systems__brand"><img src={game?.icon} alt="" /><div><strong>CYRENE</strong><small>GAME LAUNCHER</small></div></div>
                <p>LIBRARY</p>
                <nav>{nav.map(([key, label, Icon]) => <button key={key} type="button" className={panel === key ? "active" : ""} onClick={() => setPanel(key)}><Icon size={17} /><span>{label}</span></button>)}</nav>
                <p>SYSTEMS</p>
                <button type="button" onClick={() => void openUID()}><ShieldCheck size={17} /><span>UID Custom Text</span></button>
                <button type="button" onClick={() => { setSettingsOpen(true); void checkLauncherUpdates(); }}><Settings size={17} /><span>Settings</span></button>
                <button type="button" className="hkrpg-systems__home-button" onClick={() => void navigate({ to: "/" })}><Home size={17} /><span>Back to Home</span></button>
            </aside>

            <section className="hkrpg-systems__content">
                <div className="hkrpg-systems__window-controls">
                    <button type="button" aria-label="Settings" title="Settings" onClick={() => { setSettingsOpen(true); void checkLauncherUpdates(); }}><Settings size={16} /></button>
                    <button type="button" aria-label="Minimize" title="Minimize" onClick={() => void AppService.MinimizeApp()}><Minus size={16} /></button>
                    <button type="button" aria-label="Close" title="Close" onClick={() => void AppService.CloseApp()}><X size={17} /></button>
                </div>
                <div className="hkrpg-systems__stage">
                    <div className="hkrpg-systems__stage-main">
                        {panel === "home" ? (
                            <div className="hkrpg-systems__home-layout">
                                <div className="hkrpg-systems__companion-card">
                                    <small>ASTRAL COMPANION</small>
                                    <h1>Cyrene</h1>
                                    <p>Dedicated private-server, proxy, patch and language systems for Honkai: Star Rail.</p>
                                </div>
                                <div className="hkrpg-systems__game-card">
                                    <img src={game?.icon} alt="" />
                                    <div><strong>Honkai: Star Rail</strong><small>{gameDir || "No folder selected"}</small></div>
                                    <button type="button" onClick={() => void chooseFolder()}><FolderOpen size={15} />Select folder</button>
                                </div>
                            </div>
                        ) : (
                            <div className="hkrpg-systems__panel">
                        {panel === "language" && (
                            <div className="hkrpg-systems__language-page">
                                <header className="hkrpg-systems__language-heading">
                                    <p>GAME SETTINGS · LANGUAGE</p>
                                    <h2>Language studio</h2>
                                    <span>Choose text and voice language for the game client.</span>
                                </header>
                                <div className="hkrpg-systems__language-layout">
                                    <div className="hkrpg-systems__language-workflow">
                                        <section className="hkrpg-systems__studio-panel">
                                            <div className="hkrpg-systems__section-number">01</div>
                                            <h3>Game location</h3>
                                            <div className="hkrpg-systems__location-control">
                                                <FolderOpen size={18} />
                                                <div><strong>Game directory selected</strong><small>{resolvedGameDir || "Select a Star Rail installation"}</small></div>
                                                <button type="button" onClick={() => void chooseFolder()}>Change folder</button>
                                            </div>
                                        </section>
                                        <section className="hkrpg-systems__studio-panel">
                                            <div className="hkrpg-systems__section-number">02</div>
                                            <h3>Language preferences</h3>
                                            <div className="hkrpg-systems__language-select-grid">
                                                <label>Text language<select value={selectedText} onChange={(event) => setSelectedText(event.target.value)}>{[["en", "English"], ["cn", "简体中文"], ["jp", "日本語"], ["kr", "한국어"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                                                <label>Voice language<select value={selectedVoice} onChange={(event) => setSelectedVoice(event.target.value)}>{[["en", "English"], ["cn", "简体中文"], ["jp", "日本語"], ["kr", "한국어"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                                            </div>
                                            <button type="button" className="hkrpg-systems__apply" title="Writes these text and voice preferences to the Star Rail installation." onClick={() => void applyLanguage()}>Apply language</button>
                                        </section>
                                        <section className="hkrpg-systems__studio-panel hkrpg-systems__thai-panel">
                                            <h3>Thai beta special system</h3>
                                            <p className="hkrpg-systems__thai-note">Before the first Thai text build for a game version, start the game once with the private server so it can record that version in <code>versions.json</code>. Close the game, then run Build Thai text again.</p>
                                            <div className="hkrpg-systems__thai">
                                                <button type="button" onClick={async () => setThaiPackage(await FSService.PickFolder() || "")}>{thaiPackage || "Choose Thai package"}</button>
                                                <button type="button" onClick={async () => setThaiLive(await FSService.PickFolder() || "")}>{thaiLive || "Choose Live folder"}</button>
                                                <input value={thaiDispatch} onChange={(event) => setThaiDispatch(event.target.value)} aria-label="Dispatch server folder" />
                                                <button type="button" title="Installs the selected Thai package into the game folder." onClick={() => void runThai("install")}>Install package</button>
                                                <button type="button" title="Builds Thai text assets using the selected Live folder." onClick={() => void runThai("build")}>Build Thai text</button>
                                                <button type="button" title="Restores the previous Thai text backup." onClick={() => void runThai("restore")}>Restore Thai</button>
                                            </div>
                                        </section>
                                    </div>
                                    <aside className="hkrpg-systems__language-summary">
                                        <p>CURRENT CONFIGURATION</p>
                                        <small>TEXT & UI</small>
                                        <strong>{({ en: "English", cn: "简体中文", jp: "日本語", kr: "한국어" } as Record<string, string>)[selectedText]}</strong>
                                        <small>VOICE OVER</small>
                                        <strong>{({ en: "English", cn: "简体中文", jp: "日本語", kr: "한국어" } as Record<string, string>)[selectedVoice]}</strong>
                                        <small>QUICK GUIDE</small>
                                        <ol><li>Select your game directory</li><li>Choose text and voice</li><li>Apply your preferences</li></ol>
                                    </aside>
                                </div>
                            </div>
                        )}
                        {panel === "patch" && (
                            <div className="hkrpg-systems__patch-page">
                                <header className="hkrpg-systems__patch-heading">
                                    <p>GAME SETTINGS · GAME PATCHER</p>
                                    <h2>Server / proxy / patch</h2>
                                    <span>Prepare private-server assets and choose how the launcher connects.</span>
                                </header>
                                <div className="hkrpg-systems__patch-layout">
                                    <div className="hkrpg-systems__patch-main">
                                        <section className="hkrpg-systems__patch-section">
                                            <div className="hkrpg-systems__section-number">01</div>
                                            <h3>Connection method</h3>
                                            <div className="hkrpg-systems__modes">{([ ["server", "Private server", "Connect directly to the selected server."], ["proxy", "Proxy", "Route the game through the local proxy."], ["patch", "Patched launcher", "Use the patched game launcher files."] ] as [Mode, string, string][]).map(([value, label, description]) => <button type="button" key={value} className={mode === value ? "active" : ""} aria-pressed={mode === value} title={`${description} Selecting this changes how Start Game launches Star Rail.`} onClick={() => selectMode(value)}><span>{label}</span><small>{description}</small></button>)}</div>
                                        </section>
                                        <section className="hkrpg-systems__patch-section">
                                            <div className="hkrpg-systems__section-number">02</div>
                                            <h3>Required components</h3>
                                            <div className="hkrpg-systems__updates">
                                                <button type="button" title="Downloads and extracts the latest server files." onClick={() => void prepareServer()} disabled={working !== ""}><strong>Private server</strong><small>{working === "server" ? "Preparing…" : "Download or update server files"}</small></button>
                                                <button type="button" title="Downloads and extracts the proxy files." onClick={() => void prepareProxy()} disabled={working !== ""}><strong>Proxy</strong><small>{working === "proxy" ? "Preparing…" : "Download or update proxy files"}</small></button>
                                                <button type="button" title="Installs the game patch into the selected Star Rail folder." onClick={() => void preparePatch()} disabled={working !== ""}><strong>Game patch</strong><small>{working === "patch" ? "Installing…" : "Install or update game patch"}</small></button>
                                            </div>
                                        </section>
                                    </div>
                                    <aside className="hkrpg-systems__patch-summary">
                                        <p>CURRENT METHOD</p>
                                        <strong>{mode}</strong>
                                        <small>{status || "Server assets and selected connection components will be checked here."}</small>
                                    </aside>
                                </div>
                            </div>
                        )}
                            </div>
                        )}
                    </div>
                </div>
                {panel === "home" && <button className="hkrpg-systems__start" type="button" title={gameExecutableAvailable ? `Starts Honkai: Star Rail using ${mode} mode.` : "Select the Star Rail game executable to start."} onClick={() => void launch()} disabled={working !== "" || gameRunning}><Play size={18} fill="currentColor" />{thisGameRunning ? "Game running" : gameRunning ? "Another game is running" : working === "select-game" ? "Choosing game file…" : working === "launch" ? "Starting game…" : gameExecutableAvailable ? "Start game" : "Select game file"}</button>}
                {panel === "home" && <div className="hkrpg-systems__quick-menu">
                    <button type="button" className="hkrpg-systems__quick-trigger" aria-label="Open launcher shortcuts" aria-expanded={quickMenuOpen} onClick={() => setQuickMenuOpen((open) => !open)}><Menu size={20} /></button>
                    {quickMenuOpen && <div className="hkrpg-systems__quick-panel" onClick={(event) => { if ((event.target as HTMLElement).closest("button")) setQuickMenuOpen(false); }}>
                        <p>LAUNCHER SHORTCUTS</p>
                        <button type="button" onClick={() => openWebShortcut("https://github.com/horoyoi-san/game-Launcher/releases/download/hhkrpg/Cyrene-launcher.exe")}><ExternalLink size={15} />Cyrene Launcher Update</button>
                        <button type="button" onClick={() => openWebShortcut("https://github.com/horoyoi-san/Hoyo/tree/hkrpg-RobinSR")}><Server size={15} />RobinSR Server</button>
                        <p>BACKGROUND</p>
                        <button type="button" onClick={() => { setQuickMenuOpen(false); setBackgroundUrlOpen(true); }}><ImageIcon size={15} />Set Background URL</button>
                        <button type="button" title="Switches to the first built-in animated background." onClick={() => changeBackground("/video1.mp4", "Background 1")}><ImageIcon size={15} />Background 1</button>
                        <button type="button" title="Switches to the second built-in animated background." onClick={() => changeBackground("/video4.mp4", "Background 2")}><ImageIcon size={15} />Background 2</button>
                        <button type="button" title="Restores the default Cyrene background video." onClick={() => changeBackground("/video4.mp4", "the default background")}><RotateCcw size={15} />Reset to Default Background</button>
                        <p>UTILITIES</p>
                        <button type="button" onClick={() => { setQuickMenuOpen(false); void openUID(); }}><ShieldCheck size={15} />UID Custom Text</button>
                        <button type="button" onClick={() => { setQuickMenuOpen(false); void chooseFolder(); }}><FolderOpen size={15} />Change game location</button>
                        <button type="button" onClick={() => { setQuickMenuOpen(false); void chooseGameExecutable(); }}><Gamepad2 size={15} />Choose game executable</button>
                        <button type="button" title="Downloads the proxy files if needed, then extracts them." onClick={() => void prepareProxy()}><ShieldCheck size={15} />Check / prepare proxy files</button>
                        <button type="button" title="Opens the server folder in File Explorer." onClick={() => void openFolder("./server", "Server folder")}><FolderOpen size={15} />Open server folder</button>
                        <button type="button" title="Opens the proxy folder in File Explorer." onClick={() => void openFolder("./proxy", "Proxy folder")}><FolderOpen size={15} />Open proxy folder</button>
                        <button type="button" title="Opens Star Rail's installed voice files." disabled={!resolvedGameDir} onClick={() => resolvedGameDir && void openFolder(`${resolvedGameDir}/StarRail_Data/Persistent/Audio/AudioPackage/Windows`, "Voice folder")}><FolderOpen size={15} />Open voice folder</button>
                    </div>}
                </div>}
            </section>

            {settingsOpen && <div className="hkrpg-systems__modal" onMouseDown={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false); }}><section role="dialog" aria-modal="true"><header><div><small>PREFERENCES</small><h2>Settings</h2></div><button type="button" onClick={() => setSettingsOpen(false)}><X size={18} /></button></header><div className="hkrpg-systems__modal-body">
                <section className="hkrpg-systems__settings-section"><div className="hkrpg-systems__settings-title"><RefreshCw size={17} /><div><strong>Launcher updates</strong><small>Installed version: {launcherVersion || "Check to read current version"}</small></div></div><button title="Checks whether a newer launcher version is available." type="button" disabled={settingsWorking !== ""} onClick={() => void checkLauncherUpdates()}>{settingsWorking === "launcher-check" ? "Checking…" : "Check for updates"}</button>{launcherVersionStatus && <p role="status">{launcherVersionStatus}</p>}{launcherUpdateVersion && <button type="button" disabled={settingsWorking !== ""} onClick={() => void installLauncherUpdate()}>{settingsWorking === "launcher-update" ? "Installing…" : `Update to v${launcherUpdateVersion}`}</button>}</section>
                <section className="hkrpg-systems__settings-section"><div className="hkrpg-systems__settings-title"><Server size={17} /><div><strong>Server version</strong><small>Check the latest available server release.</small></div></div><button title="Checks the latest server release without changing files." type="button" disabled={settingsWorking !== ""} onClick={() => void checkServerVersion()}>{settingsWorking === "server-check" ? "Checking…" : "Check server version"}</button>{serverVersionStatus && <p role="status">{serverVersionStatus}</p>}<button type="button" disabled={working !== ""} onClick={() => void prepareServer()}>{working === "server" ? "Preparing…" : "Download / update server"}</button></section>
                <section className="hkrpg-systems__settings-section"><div className="hkrpg-systems__settings-title"><Monitor size={17} /><div><strong>Window size</strong><small>Choose a display size for the launcher.</small></div></div><div className="hkrpg-systems__settings-choices"><button title="Resizes the launcher to 1280 by 720." type="button" onClick={() => void resizeWindow(1280, 720)}><small>HD · Compact</small><strong>1280 × 720</strong></button><button title="Resizes the launcher to 1920 by 1080." type="button" onClick={() => void resizeWindow(1920, 1080)}><small>FHD · Full screen</small><strong>1920 × 1080</strong></button></div></section>
                <section className="hkrpg-systems__settings-section"><div className="hkrpg-systems__settings-title"><Server size={17} /><div><strong>HKRPG connection method</strong><small>Choose how the launcher connects the game to the server.</small></div></div><div className="hkrpg-systems__settings-choices">{([["server", "Private server"], ["proxy", "Proxy"], ["patch", "Patched launcher"]] as [Mode, string][]).map(([value, label]) => <button title={`Select ${label} for the next game launch.`} type="button" key={value} className={mode === value ? "active" : ""} onClick={() => selectMode(value)}><strong>{label}</strong></button>)}</div></section>
                <section className="hkrpg-systems__settings-section hkrpg-systems__closing-setting"><div className="hkrpg-systems__settings-title"><Settings size={17} /><div><strong>When closing the launcher</strong><small>Choose whether to confirm before closing.</small></div></div><label><span><strong>Don’t ask me again</strong><small>Close or minimize directly next time.</small></span><input type="checkbox" checked={!closingOption.isAsk} onChange={(event) => { const skipPrompt = event.target.checked; setClosingOption({ ...closingOption, isAsk: !skipPrompt }); toast.info(skipPrompt ? "Close confirmation disabled" : "Close confirmation enabled"); }} /></label></section>
            </div><footer><small>Cyrene Launcher</small><button type="button" onClick={() => setSettingsOpen(false)}>Done</button></footer></section></div>}
            {uidOpen && <div className="hkrpg-systems__modal" onMouseDown={(event) => { if (event.target === event.currentTarget) setUidOpen(false); }}><section role="dialog" aria-modal="true"><header><div><small>SERVER CUSTOMIZATION</small><h2>UID Custom Text</h2></div><button type="button" aria-label="Close UID Custom Text" onClick={() => setUidOpen(false)}><X size={18} /></button></header><div className="hkrpg-systems__uid"><label>Beta text<textarea title="Custom text shown in the game's beta hint." value={uid.beta_text} onChange={(event) => setUid((current) => ({ ...current, beta_text: event.target.value }))} /></label><label>Version text<textarea title="Custom text shown in the game's version label." value={uid.version_text} onChange={(event) => setUid((current) => ({ ...current, version_text: event.target.value }))} /></label></div><footer><button type="button" title="Discards edits and restores the last saved text." onClick={() => { setUid(uidSaved); toast.info("UID text reset to the last saved version"); }}>Reset</button><button type="button" title="Saves the custom text for the game." onClick={() => void saveUID()}>Save</button></footer></section></div>}
            {backgroundUrlOpen && <div className="hkrpg-systems__modal" onMouseDown={(event) => { if (event.target === event.currentTarget) setBackgroundUrlOpen(false); }}><section role="dialog" aria-modal="true"><header><div><small>BACKGROUND SETTINGS</small><h2>Use a video URL</h2></div><button type="button" onClick={() => setBackgroundUrlOpen(false)}><X size={18} /></button></header><div className="hkrpg-systems__uid"><label>Video URL<input value={backgroundUrlInput} onChange={(event) => setBackgroundUrlInput(event.target.value)} placeholder="https://example.com/background.mp4" /></label></div><footer><button type="button" onClick={() => setBackgroundUrlOpen(false)}>Cancel</button><button type="button" onClick={setBackgroundFromUrl}>Apply background</button></footer></section></div>}
        </main>
    );
}
