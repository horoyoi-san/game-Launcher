import { useEffect, useState } from "react";
import { CheckCircle2, Download, FolderOpen, Languages, LoaderCircle, Play, RefreshCw, Save, Server, ShieldCheck, X } from "lucide-react";
import { toast } from "react-toastify";
import { FSService } from "@bindings/SilverWolf999-launcher/internal/fs-service";
import { GitService } from "@bindings/SilverWolf999-launcher/internal/git-service";
import { LanguageService } from "@bindings/SilverWolf999-launcher/internal/language-service";
import useLauncherStore from "@/stores/launcherStore";
import { launcherGames } from "@/helper/games";
import { getStarRailSystemsPath, saveStarRailSystemsPath } from "@/helper/gamePaths";

type ConnectionMode = "server" | "proxy" | "patch";
type UIDCustomConfig = { beta_text: string; version_text: string };

function isAbsolutePath(path: string) {
    return /^[a-zA-Z]:[\\/]/.test(path) || path.startsWith("\\\\") || path.startsWith("/");
}

const textLanguages = [
    ["en", "English"], ["cn", "Chinese"], ["jp", "Japanese"], ["kr", "Korean"],
] as const;
const voiceLanguages = [
    ["en", "English"], ["cn", "Chinese"], ["jp", "Japanese"], ["kr", "Korean"],
] as const;

export default function HKRPGSystemPage() {
    const starRail = launcherGames.find((game) => game.id === "StarRail");
    const [gameDir, setGameDir] = useState(getStarRailSystemsPath);
    const [resolvedGameDir, setResolvedGameDir] = useState("");
    const [connectionMode, setConnectionMode] = useState<ConnectionMode>(() =>
        (localStorage.getItem("hkrpgConnectionMode") as ConnectionMode) || "server",
    );
    const [selectingFolder, setSelectingFolder] = useState(false);
    const [working, setWorking] = useState("");
    const [status, setStatus] = useState("");
    const [isUIDOpen, setIsUIDOpen] = useState(false);
    const [uid, setUid] = useState<UIDCustomConfig>({ beta_text: "", version_text: "" });
    const [uidSaved, setUidSaved] = useState<UIDCustomConfig>({ beta_text: "", version_text: "" });
    const [textLanguage, setTextLanguage] = useState("");
    const [voiceLanguage, setVoiceLanguage] = useState("");
    const [selectedTextLanguage, setSelectedTextLanguage] = useState("en");
    const [selectedVoiceLanguage, setSelectedVoiceLanguage] = useState("en");
    const [thaiPackageDir, setThaiPackageDir] = useState("");
    const [thaiLiveDir, setThaiLiveDir] = useState("");
    const [thaiLog, setThaiLog] = useState("");
    const [thaiDispatchDir, setThaiDispatchDir] = useState("./server");
    const { serverRunning, setServerRunning, proxyRunning, setProxyRunning, gameRunning, setGameRunning, progressDownload } = useLauncherStore();

    useEffect(() => {
        let active = true;
        if (!gameDir) {
            setResolvedGameDir("");
            return () => { active = false; };
        }
        void (async () => {
            try {
                const path = isAbsolutePath(gameDir) ? gameDir : await FSService.Join(await FSService.GetLauncherDir(), gameDir);
                if (active) setResolvedGameDir(path);
            } catch (error) {
                if (active) toast.error(error instanceof Error ? error.message : "Could not resolve game folder");
            }
        })();
        return () => { active = false; };
    }, [gameDir]);

    useEffect(() => {
        localStorage.setItem("hkrpgConnectionMode", connectionMode);
    }, [connectionMode]);

    useEffect(() => {
        let active = true;
        if (!resolvedGameDir) return;
        void (async () => {
            try {
                const streamingAssets = await FSService.Join(resolvedGameDir, "StarRail_Data", "StreamingAssets");
                const designData = await FSService.Join(streamingAssets, "DesignData", "Windows");
                if (!(await FSService.DirExists(designData))) {
                    if (active) setStatus(`Language data not found at ${designData}`);
                    return;
                }
                const [ok, text, voice, error] = await LanguageService.GetLanguage(streamingAssets);
                if (!active) return;
                if (ok) {
                    setTextLanguage(text);
                    setVoiceLanguage(voice);
                    setSelectedTextLanguage(text || "en");
                    setSelectedVoiceLanguage(voice || "en");
                } else {
                    setStatus(error || "Language settings could not be read");
                }
            } catch (error) {
                if (active) {
                    const message = error instanceof Error ? error.message : String(error);
                    setStatus(message === "Unexpected EOF" || message.toLowerCase() === "unexpected eof"
                        ? "Could not decode the language response. Rebuild/restart the launcher so Go backend bindings and frontend bindings match."
                        : `Language settings are unavailable: ${message}`);
                }
            }
        })();
        return () => { active = false; };
    }, [resolvedGameDir]);

    const chooseFolder = async () => {
        setSelectingFolder(true);
        try {
            const path = await FSService.PickFolder();
            if (!path) return;
            setGameDir(path);
            saveStarRailSystemsPath(path);
            toast.success("Honkai: Star Rail folder selected");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not select game folder");
        } finally {
            setSelectingFolder(false);
        }
    };

    const prepareServer = async () => {
        setWorking("server");
        setStatus("Checking server update...");
        useLauncherStore.getState().setProgressDownload(0);
        try {
            const [ok, version, error] = await GitService.GetLatestHKRPGServerVersion();
            if (!ok) throw new Error(error || "Could not check server version");
            setStatus(`Downloading server ${version}...`);
            const [downloaded, downloadError] = await GitService.DownloadHKRPGServerProgress(version);
            if (!downloaded) throw new Error(downloadError || "Could not download server");
            setStatus(`Extracting server ${version}...`);
            const [extracted, extractError] = await GitService.ExtractHKRPGServer(version);
            if (!extracted) throw new Error(extractError || "Could not extract server");
            setStatus(`Server ${version} is ready`);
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
        setStatus("Downloading proxy...");
        useLauncherStore.getState().setProgressDownload(0);
        try {
            const [downloaded, downloadError] = await GitService.DownloadHKRPGProxyProgress();
            if (!downloaded) throw new Error(downloadError || "Could not download proxy");
            setStatus("Extracting proxy...");
            const [extracted, extractError] = await GitService.ExtractHKRPGProxy();
            if (!extracted) throw new Error(extractError || "Could not extract proxy");
            setStatus("Proxy is ready");
            toast.success("Proxy is ready");
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setStatus(message);
            toast.error(message);
        } finally {
            setWorking("");
        }
    };

    const preparePatch = async () => {
        if (!resolvedGameDir) {
            toast.error("Select the game folder first");
            return;
        }
        setWorking("patch");
        setStatus("Downloading patch...");
        useLauncherStore.getState().setProgressDownload(0);
        try {
            const [downloaded, downloadError] = await GitService.DownloadHKRPGPatchProgress();
            if (!downloaded) throw new Error(downloadError || "Could not download patch");
            setStatus("Installing patch...");
            const [installed, installError] = await GitService.InstallHKRPGPatch(resolvedGameDir);
            if (!installed) throw new Error(installError || "Could not install patch");
            setStatus("Patch is installed");
            toast.success("HKRPG patch installed");
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setStatus(message);
            toast.error(message);
        } finally {
            setWorking("");
        }
    };

    const openUID = async () => {
        try {
            const config = await FSService.ReadHKRPGUIDCustom() as unknown as UIDCustomConfig;
            setUid(config);
            setUidSaved(config);
            setIsUIDOpen(true);
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not read UID custom settings");
        }
    };

    const saveUID = async () => {
        try {
            await FSService.SaveHKRPGUIDCustom(uid as never);
            setUidSaved(uid);
            toast.success("UID custom settings saved");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not save UID custom settings");
        }
    };

    const applyLanguage = async () => {
        if (!resolvedGameDir) {
            toast.error("Select the game folder first");
            return;
        }
        setWorking("language");
        try {
            const designData = await FSService.Join(resolvedGameDir, "StarRail_Data", "StreamingAssets", "DesignData", "Windows");
            const [ok, error] = await LanguageService.SetLanguage(designData, selectedTextLanguage, selectedVoiceLanguage);
            if (!ok) throw new Error(error || "Could not set language");
            setTextLanguage(selectedTextLanguage);
            setVoiceLanguage(selectedVoiceLanguage);
            toast.success("Game language updated");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not update language");
        } finally {
            setWorking("");
        }
    };

    const launchByMode = async (modeOverride?: ConnectionMode) => {
        if (!resolvedGameDir) {
            toast.error("Select the game folder first");
            return;
        }
        if (gameRunning) return;
        const launchMode = modeOverride ?? connectionMode;
        setWorking("launch");
        try {
            if (!serverRunning) {
                const [serverStarted, serverError] = await FSService.StartHKRPGServer();
                if (!serverStarted) throw new Error(serverError || "Could not start server");
                setServerRunning(true);
            }

            if (launchMode === "proxy" && !proxyRunning) {
                const proxy = await FSService.ResolveLauncherPath("proxy/Proxy.exe");
                const [proxyStarted, proxyError] = await FSService.StartWithConsole(proxy);
                if (!proxyStarted) throw new Error(proxyError || "Could not start proxy");
                setProxyRunning(true);
            }

            await new Promise((resolve) => window.setTimeout(resolve, 2000));

            const executable = launchMode === "patch"
                ? await FSService.Join(resolvedGameDir, "launcher.exe")
                : await FSService.Join(resolvedGameDir, "StarRail.exe");
            const [gameStarted, gameError] = launchMode === "patch"
                ? await FSService.StartWithConsole(executable)
                : await FSService.StartApp(executable);
            if (!gameStarted) throw new Error(gameError || "Could not start game");
            setGameRunning(true);
            toast.success(launchMode === "patch"
                ? "Server and patched Honkai: Star Rail started"
                : launchMode === "proxy"
                    ? "Server, proxy and Honkai: Star Rail started"
                    : "Server and Honkai: Star Rail started");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not launch Honkai: Star Rail");
        } finally {
            setWorking("");
        }
    };

    const launchVanilla = () => launchByMode("server");

    return (
        <main className="fixed inset-0 z-0 overflow-y-auto bg-[#080913] text-white">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_72%_18%,rgba(152,117,255,0.18),transparent_48%),linear-gradient(135deg,#090b17,#16122a_55%,#090b17)]" />
            <div className="relative ml-[76px] min-h-full px-5 pb-10 pt-20 sm:px-9 lg:px-14">
                <header className="mx-auto max-w-6xl">
                    <p className="arcade-kicker flex items-center gap-2"><img src={starRail?.icon} alt="" className="size-6 rounded-sm object-cover" /> GAME SYSTEMS · HONKAI: STAR RAIL</p>
                    <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-5xl">Honkai: Star Rail</h1>
                    <p className="mt-3 max-w-3xl text-sm leading-relaxed text-white/55">Server, proxy and patched-launcher systems, updates, UID custom text and live game language controls.</p>
                </header>

                <div className="mx-auto mt-7 grid max-w-6xl gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
                    <section className="arcade-frame p-5 sm:p-7">
                        <div className="flex items-start justify-between gap-4">
                            <div><p className="arcade-kicker text-[9px]">GAME INSTALLATION</p><h2 className="mt-2 text-lg font-bold">Game folder</h2></div>
                            <FolderOpen className="text-cyan-100" size={20} />
                        </div>
                        <p className="mt-3 break-all rounded border border-white/10 bg-black/20 p-3 font-mono text-xs text-white/60">{gameDir || "No game folder selected"}</p>
                        <button type="button" onClick={() => void chooseFolder()} disabled={selectingFolder} className="arcade-button mt-3 inline-flex min-h-10 items-center gap-2 px-4 text-xs disabled:opacity-50">
                            {selectingFolder ? <LoaderCircle size={15} className="animate-spin" /> : <FolderOpen size={15} />}{selectingFolder ? "Selecting..." : "Select game folder"}
                        </button>

                        <div className="mt-7 border-t border-white/10 pt-6">
                            <p className="arcade-kicker text-[9px]">CONNECTION METHOD</p>
                            <div className="mt-3 grid grid-cols-3 gap-2">
                                {(["server", "proxy", "patch"] as ConnectionMode[]).map((mode) => (
                                    <button key={mode} type="button" aria-pressed={connectionMode === mode} onClick={() => setConnectionMode(mode)} className={`arcade-button min-h-11 px-3 text-xs capitalize ${connectionMode === mode ? "border-cyan-200/60 bg-cyan-200/10 text-cyan-100" : "text-white/65"}`}>{mode}</button>
                                ))}
                            </div>
                        </div>

                        <div className="mt-7 grid gap-3 border-t border-white/10 pt-6 sm:grid-cols-3">
                            <button type="button" onClick={() => void prepareServer()} disabled={working !== ""} className="arcade-button flex min-h-12 items-center justify-center gap-2 px-3 text-xs disabled:opacity-50"><Server size={16} />Update server</button>
                            <button type="button" onClick={() => void prepareProxy()} disabled={working !== ""} className="arcade-button flex min-h-12 items-center justify-center gap-2 px-3 text-xs disabled:opacity-50"><ShieldCheck size={16} />Update proxy</button>
                            <button type="button" onClick={() => void preparePatch()} disabled={working !== "" || !resolvedGameDir} className="arcade-button flex min-h-12 items-center justify-center gap-2 px-3 text-xs disabled:opacity-50"><Download size={16} />Update patch</button>
                        </div>
                        {status && <p role="status" className="mt-4 text-xs text-cyan-100/75">{status}{working ? ` · ${Math.round(progressDownload)}%` : ""}</p>}

                        <div className="mt-7 border-t border-white/10 pt-6">
                            <div className="flex items-center justify-between gap-3">
                                <div><p className="arcade-kicker text-[9px]">LIVE LANGUAGE</p><h2 className="mt-2 text-lg font-bold">Text & voice</h2></div>
                                <Languages size={20} className="text-cyan-100" />
                            </div>
                            <p className="mt-2 text-xs text-white/45">Current: {textLanguage || "unknown"} text · {voiceLanguage || "unknown"} voice</p>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                <label className="text-xs text-white/65">Text<select value={selectedTextLanguage} onChange={(event) => setSelectedTextLanguage(event.target.value)} className="mt-2 h-10 w-full border border-white/15 bg-[#090b15] px-3 text-xs text-white">{textLanguages.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                                <label className="text-xs text-white/65">Voice<select value={selectedVoiceLanguage} onChange={(event) => setSelectedVoiceLanguage(event.target.value)} className="mt-2 h-10 w-full border border-white/15 bg-[#090b15] px-3 text-xs text-white">{voiceLanguages.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                            </div>
                            <button type="button" onClick={() => void applyLanguage()} disabled={working !== "" || !resolvedGameDir} className="arcade-button mt-3 inline-flex min-h-10 items-center gap-2 px-4 text-xs disabled:opacity-50">{working === "language" ? <LoaderCircle size={15} className="animate-spin" /> : <RefreshCw size={15} />}Apply language</button>
                        </div>

                        <div className="mt-7 border-t border-white/10 pt-6">
                            <div>
                                <p className="arcade-kicker text-[9px]">THAI BETA SPECIAL SYSTEM</p>
                                <h2 className="mt-2 text-lg font-bold">Thai text patch</h2>
                            </div>
                            <p className="mt-2 text-xs leading-relaxed text-white/45">
                                Thai is not a normal language entry: use the prebuilt package for Beta, or build/restore dispatch Thai text with Python 3.
                            </p>
                            <div className="mt-3 grid gap-2">
                                <button type="button" onClick={async () => {
                                    const folder = await FSService.PickFolder();
                                    if (folder) setThaiPackageDir(folder);
                                }} className="arcade-button min-h-10 px-3 text-left text-xs">{thaiPackageDir || "Choose Thai patch package folder"}</button>
                                <button type="button" onClick={async () => {
                                    const folder = await FSService.PickFolder();
                                    if (folder) setThaiLiveDir(folder);
                                }} className="arcade-button min-h-10 px-3 text-left text-xs">{thaiLiveDir || "Choose Live game folder (optional for Thai build)"}</button>
                            </div>
                            <label className="mt-3 block text-xs text-white/65">
                                Dispatch/server folder
                                <input value={thaiDispatchDir} onChange={(event) => setThaiDispatchDir(event.target.value)} className="mt-2 h-10 w-full border border-white/15 bg-[#090b15] px-3 text-xs text-white" />
                            </label>
                            <div className="mt-3 grid gap-2 sm:grid-cols-3">
                                <button type="button" disabled={working !== "" || !resolvedGameDir || !thaiPackageDir} onClick={async () => {
                                    setWorking("thai");
                                    try {
                                        const [ok, message] = await LanguageService.InstallThaiPatch(resolvedGameDir, thaiPackageDir);
                                        setThaiLog(message);
                                        if (!ok) throw new Error(message);
                                        toast.success("Thai patch package installed");
                                    } catch (error) {
                                        const message = error instanceof Error ? error.message : String(error);
                                        setThaiLog(message);
                                        toast.error(message);
                                    } finally { setWorking(""); }
                                }} className="arcade-button min-h-10 px-3 text-xs disabled:opacity-50">Install package</button>
                                <button type="button" disabled={working !== "" || !resolvedGameDir || !thaiDispatchDir} onClick={async () => {
                                    setWorking("thai");
                                    try {
                                        const dispatch = thaiDispatchDir.trim();
                                        const [ok, message] = await LanguageService.BuildThaiText(resolvedGameDir, thaiLiveDir, dispatch);
                                        setThaiLog(message);
                                        if (!ok) throw new Error(message);
                                        toast.success("Thai text build completed");
                                    } catch (error) {
                                        const message = error instanceof Error ? error.message : String(error);
                                        setThaiLog(message);
                                        toast.error(message);
                                    } finally { setWorking(""); }
                                }} className="arcade-button min-h-10 px-3 text-xs disabled:opacity-50">Build Thai text</button>
                                <button type="button" disabled={working !== "" || !resolvedGameDir || !thaiDispatchDir} onClick={async () => {
                                    setWorking("thai");
                                    try {
                                        const dispatch = thaiDispatchDir.trim();
                                        const [ok, message] = await LanguageService.RestoreThaiText(resolvedGameDir, dispatch);
                                        setThaiLog(message);
                                        if (!ok) throw new Error(message);
                                        toast.success("Thai text restored");
                                    } catch (error) {
                                        const message = error instanceof Error ? error.message : String(error);
                                        setThaiLog(message);
                                        toast.error(message);
                                    } finally { setWorking(""); }
                                }} className="arcade-button min-h-10 px-3 text-xs disabled:opacity-50">Restore</button>
                            </div>
                            {thaiLog && <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap border border-white/10 bg-black/30 p-3 text-[10px] text-white/60">{thaiLog}</pre>}
                        </div>
                    </section>

                    <aside className="flex flex-col gap-4">
                        <section className="arcade-frame p-5 sm:p-7">
                            <p className="arcade-kicker text-[9px]">ACTIONS</p>
                            <h2 className="mt-2 text-lg font-bold">UID custom & launch</h2>
                            <button type="button" onClick={() => void openUID()} className="arcade-button mt-5 flex min-h-11 w-full items-center justify-center gap-2 px-4 text-xs"><Languages size={16} />UID Custom Text</button>
                            <button type="button" onClick={() => void launchByMode()} disabled={working !== "" || gameRunning || !resolvedGameDir} className="arcade-button arcade-button--primary mt-3 flex min-h-12 w-full items-center justify-center gap-2 px-4 text-xs disabled:opacity-50">
                                {working === "launch" ? <LoaderCircle size={17} className="animate-spin" /> : <Play size={17} fill="currentColor" />}
                                {connectionMode === "proxy" ? "Start server + proxy + game" : connectionMode === "patch" ? "Start server + patched game" : "Start server + game"}
                            </button>
                            <button type="button" onClick={() => void launchVanilla()} disabled={working !== "" || gameRunning || !resolvedGameDir} className="arcade-button mt-3 flex min-h-10 w-full items-center justify-center gap-2 px-4 text-xs disabled:opacity-50"><Play size={15} />Launch selected vanilla game</button>
                            {serverRunning && <p className="mt-3 flex items-center gap-1 text-xs text-emerald-200"><CheckCircle2 size={14} />Server running</p>}
                            {proxyRunning && <p className="mt-2 flex items-center gap-1 text-xs text-emerald-200"><CheckCircle2 size={14} />Proxy running</p>}
                            {gameRunning && <p className="mt-2 flex items-center gap-1 text-xs text-emerald-200"><CheckCircle2 size={14} />Game running</p>}
                        </section>
                        <section className="border border-amber-200/15 bg-amber-100/[0.04] p-4 text-xs leading-relaxed text-amber-100/65">
                            Server and proxy assets come from the Cyrene update sources. Patch files are installed in the selected game folder; launcher updates remain separate.
                        </section>
                    </aside>
                </div>
            </div>

            {isUIDOpen && (
                <div className="fixed inset-0 z-[100] grid place-items-center bg-black/70 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsUIDOpen(false); }}>
                    <section role="dialog" aria-modal="true" aria-labelledby="uid-title" className="arcade-frame w-full max-w-2xl p-5 sm:p-7">
                        <div className="flex items-center justify-between"><div><p className="arcade-kicker text-[9px]">SERVER CUSTOMIZATION</p><h2 id="uid-title" className="mt-2 text-xl font-bold">UID Custom Text</h2></div><button type="button" aria-label="Close" onClick={() => setIsUIDOpen(false)} className="grid size-9 place-items-center border border-white/15"><X size={17} /></button></div>
                        <label className="mt-5 block text-xs text-white/65">Beta text<textarea value={uid.beta_text} onChange={(event) => setUid((current) => ({ ...current, beta_text: event.target.value }))} className="mt-2 min-h-24 w-full resize-y border border-white/15 bg-[#090b15] p-3 font-mono text-xs text-white" /></label>
                        <label className="mt-4 block text-xs text-white/65">Version text<textarea value={uid.version_text} onChange={(event) => setUid((current) => ({ ...current, version_text: event.target.value }))} className="mt-2 min-h-28 w-full resize-y border border-white/15 bg-[#090b15] p-3 font-mono text-xs text-white" /></label>
                        <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setUid(uidSaved)} className="arcade-button min-h-10 px-4 text-xs">Reset</button><button type="button" onClick={() => void saveUID()} className="arcade-button arcade-button--primary inline-flex min-h-10 items-center gap-2 px-4 text-xs"><Save size={14} />Save</button></div>
                    </section>
                </div>
            )}
        </main>
    );
}
