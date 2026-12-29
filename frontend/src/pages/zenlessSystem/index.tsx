import { useEffect, useState } from "react";
import { AppService } from "@bindings/SilverWolf999-launcher/internal/app-service";
import { FileText, FolderOpen, Gamepad2, Minus, Play, RefreshCw, Settings, X, Languages, Monitor, Server, Power, Menu, Image as ImageIcon, CheckCircle2, Sparkles, Home } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "react-toastify";
import { FSService } from "@bindings/SilverWolf999-launcher/internal/fs-service";
import { GitService } from "@bindings/SilverWolf999-launcher/internal/git-service";
import ZenlessToolsDialog from "@/components/zenlessToolsDialog";
import useLauncherStore from "@/stores/launcherStore";
import useSettingStore from "@/stores/settingStore";
import { CheckUpdateLauncher } from "@/helper";
import "./zenlessSystem.css";
import "./releaseField.css";

const ZENLESS_EXECUTABLES = ["ZenlessZoneZero.exe", "ZenlessZoneZeroBeta.exe"];

function isAbsolutePath(path: string) {
    return /^[a-zA-Z]:[\\/]/.test(path) || path.startsWith("\\\\") || path.startsWith("/");
}

async function hasZenlessExecutable(gameDir: string) {
    for (const executableName of ZENLESS_EXECUTABLES) {
        const executable = await FSService.Join(gameDir, executableName);
        if (await FSService.FileExists(executable)) return true;
    }
    return false;
}

export default function ZenlessSystemPage() {
    const navigate = useNavigate();
    const { serverChoice, setServerChoice, patchChoice, setPatchChoice, locale, setLocale } = useSettingStore();
    const { gameRunning, runningGameId, setGameRunning, serverRunning, setServerRunning } = useLauncherStore();
    const thisGameRunning = gameRunning && (!runningGameId || runningGameId === "Zenless");
    const [gameDir, setGameDir] = useState(() => localStorage.getItem("installPath:Zenless") || "");
    const [resolvedGameDir, setResolvedGameDir] = useState("");
    const [gameExecutableAvailable, setGameExecutableAvailable] = useState(false);
    const [pathRevision, setPathRevision] = useState(0);
    const [, setSelectingFolder] = useState(false);
    const [selectingExecutable, setSelectingExecutable] = useState(false);
    const [preparingServer, setPreparingServer] = useState(false);
    const [kafkaRelease, setKafkaRelease] = useState(() => localStorage.getItem("kafkaDataRelease") || "CNBetaWin3.5.3-r1");
    const [launching, setLaunching] = useState(false);
    const [serverStatus, setServerStatus] = useState("");
    const [patchCurrent, setPatchCurrent] = useState<boolean | null>(null);
    const [isToolsOpen, setIsToolsOpen] = useState(false);
    const [quickMenuOpen, setQuickMenuOpen] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [settingsTab, setSettingsTab] = useState<"server" | "display" | "language" | "updates" | "shutdown">("server");
    const [videoSource, setVideoSource] = useState(() => localStorage.getItem("zenlessSystemsVideo") || "");
    const [backgroundUrlOpen, setBackgroundUrlOpen] = useState(false);
    const [backgroundUrl, setBackgroundUrl] = useState("");
    const { closingOption, setClosingOption } = useSettingStore();

    const setSystemVideo = (source: string) => {
        setVideoSource(source);
        localStorage.setItem("zenlessSystemsVideo", source);
        toast.success("Background updated");
    };
    const openFolder = async (path: string, label: string) => {
        const [ok, error] = await FSService.OpenFolder(path);
        if (!ok) toast.error(error || `Could not open ${label}`);
        else toast.success(`${label} opened`);
    };
    const resizeWindow = async (width: number, height: number) => {
        const [ok, error] = await AppService.SetWindowSize(width, height);
        if (!ok) toast.error(error || "Could not resize launcher");
        else toast.success(`Window size changed to ${width} × ${height}`);
    };

    useEffect(() => {
        let active = true;
        if (!gameDir) {
            setResolvedGameDir("");
            return () => {
                active = false;
            };
        }
        void (async () => {
            try {
                const path = isAbsolutePath(gameDir)
                    ? gameDir
                    : await FSService.Join(await FSService.GetLauncherDir(), gameDir);
                if (active) setResolvedGameDir(path);
            } catch (error) {
                if (active) {
                    setResolvedGameDir("");
                    toast.error(error instanceof Error ? error.message : "Could not resolve the game folder");
                }
            }
        })();
        return () => {
            active = false;
        };
    }, [gameDir]);

    useEffect(() => {
        let active = true;
        if (!resolvedGameDir) {
            setGameExecutableAvailable(false);
            return () => {
                active = false;
            };
        }
        void (async () => {
            try {
                const exists = await hasZenlessExecutable(resolvedGameDir);
                if (active) setGameExecutableAvailable(exists);
            } catch (error) {
                if (active) {
                    setGameExecutableAvailable(false);
                    toast.error(error instanceof Error ? error.message : "Could not check the Zenless executable");
                }
            }
        })();
        return () => {
            active = false;
        };
    }, [resolvedGameDir, pathRevision]);

    useEffect(() => {
        let active = true;
        setPatchCurrent(null);
        if (!resolvedGameDir) return () => {
            active = false;
        };
        void GitService.IsNAPPatchCurrent(resolvedGameDir, patchChoice)
            .then(([current]) => {
                if (active) setPatchCurrent(current);
            })
            .catch((error: unknown) => {
                if (active) {
                    setPatchCurrent(false);
                    toast.error(error instanceof Error ? error.message : "Could not check the installed client patch");
                }
            });
        return () => {
            active = false;
        };
    }, [resolvedGameDir, patchChoice]);

    const chooseGameFolder = async () => {
        setSelectingFolder(true);
        try {
            const selected = await FSService.PickFolder();
            if (!selected) return;
            setGameDir(selected);
            setGameExecutableAvailable(false);
            setPathRevision(value => value + 1);
            localStorage.setItem("installPath:Zenless", selected);
            toast.success("Zenless game folder selected");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not select the game folder");
        } finally {
            setSelectingFolder(false);
        }
    };

    const chooseGameExecutable = async () => {
        setSelectingExecutable(true);
        try {
            const executable = await FSService.PickFile("exe");
            if (!executable) return;
            const executableName = executable.split(/[\\/]/).pop()?.toLowerCase();
            if (!ZENLESS_EXECUTABLES.some((name) => name.toLowerCase() === executableName)) {
                toast.error("Select ZenlessZoneZero.exe or ZenlessZoneZeroBeta.exe from the installed game folder.");
                return;
            }
            if (!(await FSService.FileExists(executable))) {
                toast.error("The selected Zenless executable does not exist.");
                return;
            }
            const folder = await FSService.GetDir(executable);
            setGameDir(folder);
            setResolvedGameDir(folder);
            setGameExecutableAvailable(true);
            setPathRevision(value => value + 1);
            localStorage.setItem("installPath:Zenless", folder);
            toast.success("Zenless game file selected");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not select the Zenless executable");
        } finally {
            setSelectingExecutable(false);
        }
    };

    const prepareServer = async () => {
        const serverName = serverChoice === "kafka" ? "Kafka" : "Remielle";
        const compilerVersion = serverChoice === "kafka" ? "0.17.1" : "0.16.0";
        if (!window.confirm(
            `Prepare ${serverName} with Zig ${compilerVersion}? Updating an existing checkout replaces its local source files and removes untracked files.`
        )) return;

        setPreparingServer(true);
        setServerStatus(`Downloading ${serverName} requirements...`);
        useLauncherStore.getState().setProgressDownload(0);
        try {
            const [downloaded, downloadError] = serverChoice === "kafka"
                ? await GitService.DownloadKafkaServerProgress()
                : await GitService.DownloadNAPServerProgress();
            if (!downloaded) throw new Error(downloadError || `Could not download ${serverName} requirements`);

            setServerStatus(`Building ${serverName} with Zig ${compilerVersion}...`);
            useLauncherStore.getState().setProgressDownload(0);
            const [built, buildError] = serverChoice === "kafka"
                ? await GitService.BuildKafkaServer(kafkaRelease.trim())
                : await GitService.ExtractNAPServer();
            if (!built) throw new Error(buildError || `Could not build ${serverName}`);
            setServerStatus(`${serverName} server is ready`);
            toast.success(`${serverName} server is ready`);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setServerStatus(message);
            toast.error(`Could not prepare ${serverName}: ${message}`);
        } finally {
            setPreparingServer(false);
        }
    };

    const launchPatchedGame = async () => {
        if (gameRunning || launching) return;

        setLaunching(true);
        try {
            if (!resolvedGameDir) {
                await chooseGameExecutable();
                return;
            }
            if (!(await FSService.DirExists(resolvedGameDir))) {
                toast.info("Select the installed ZenlessZoneZero.exe or ZenlessZoneZeroBeta.exe file.");
                await chooseGameExecutable();
                return;
            }
            if (!(await hasZenlessExecutable(resolvedGameDir))) {
                toast.info("Select the installed ZenlessZoneZero.exe or ZenlessZoneZeroBeta.exe file.");
                await chooseGameExecutable();
                return;
            }
            const [current, patchError] = await GitService.IsNAPPatchCurrent(resolvedGameDir, patchChoice);
            setPatchCurrent(current);
            if (!current) {
                throw new Error(patchError || "Install or update the selected client patch using Patch & Config Tools.");
            }

            const executable = await FSService.Join(resolvedGameDir, patchChoice === "kafka" ? "Kafka.exe" : "Sunbringer.exe");
            if (!(await FSService.FileExists(executable))) throw new Error("The selected game launch file is missing. Check the game folder and selected launch mode.");
            if (!serverRunning) {
                const [started, serverError] = serverChoice === "kafka"
                    ? await FSService.StartKafkaServer()
                    : await FSService.StartNAPServer();
                if (!started) throw new Error(serverError || `Could not start the ${serverChoice} server`);
                setServerRunning(true);
                await new Promise((resolve) => window.setTimeout(resolve, 2000));
            }

            setGameRunning(true, "Zenless");
            const [started, startError] = await FSService.StartWithConsole(executable);
            if (!started) throw new Error(startError || "Could not start the patched game");
            toast.success(`Launching Zenless with ${patchChoice === "kafka" ? "Kafka" : "Sunbringer"} patch`);
        } catch (error) {
            if (useLauncherStore.getState().runningGameId === "Zenless") setGameRunning(false);
            toast.error(error instanceof Error ? error.message : "Could not launch patched Zenless Zone Zero");
        } finally {
            setLaunching(false);
        }
    };

    return (
        <main className="sunbringer-system">
            <div className="sunbringer-system__backdrop" />
            <div className="sunbringer-system__glow" />
            <aside className="sunbringer-system__sidebar">
                <div className="sunbringer-system__brand" title="Zenless Zone Zero">
                    <img src="/sunbringerSystems/appicon.png" alt="" />
                    <span><strong>SUNBRINGER</strong><small>GAME LAUNCHER</small></span>
                </div>
                <div className="sunbringer-system__nav-group"><p>01&nbsp; GAME SYSTEMS</p>
                    <button type="button" className="active" title="Zenless Zone Zero Game Systems"><Gamepad2 size={17} /><span>Zenless Zone Zero</span></button>
                </div>
                <div className="sunbringer-system__sidebar-foot">
                    <span><i className={serverRunning ? "online" : ""} />{serverRunning ? "SERVER ONLINE" : "SERVER OFFLINE"}</span>
                    <small>ZENLESS ZONE ZERO · NAP BETA</small>
                </div>
                <button type="button" className="sunbringer-system__back-home" onClick={() => void navigate({ to: "/" })}><Home size={17} /><span>Back to Home</span></button>
            </aside>

            <section className="sunbringer-system__workspace">
                <div className="sunbringer-system__window-controls">
                    <button type="button" title="Settings" aria-label="Settings" onClick={() => setSettingsOpen(true)}><Settings size={17} /></button>
                    <button type="button" title="Minimize" aria-label="Minimize" onClick={() => void AppService.MinimizeApp()}><Minus size={17} /></button>
                    <button type="button" title="Close" aria-label="Close" onClick={() => void AppService.CloseApp()}><X size={18} /></button>
                </div>
                <img className="sunbringer-system__character" src="/sunbringerSystems/character.png" alt="" />
                <div className="sunbringer-system__character-overlay" aria-hidden="true">
                    <span className="sunbringer-system__character-index">001 <i /> 003</span>
                    <span className="sunbringer-system__character-caption">VOID HUNTER <b /> NEW ROSCAELIFER</span>
                    <span className="sunbringer-system__character-scan" />
                    <span className="sunbringer-system__character-particle particle-one" />
                    <span className="sunbringer-system__character-particle particle-two" />
                    <span className="sunbringer-system__character-particle particle-three" />
                </div>
                <header className="sunbringer-system__home-hero">
                    <p>✧ &nbsp; NAP / BETA CLIENT &nbsp;•&nbsp; COMMAND DECK</p>
                    <small>WELCOME, SIGMA GOONER</small>
                    <h1>Sunbringer</h1><span>Enter New Eridu</span>
                </header>
                <section className="sunbringer-system__field-card">
                    <div className="sunbringer-system__field-heading"><span><i /> FIELD TRANSMISSION</span><b>01 <em>/</em> 10</b></div>
                    <div className="sunbringer-system__field-screen"><span className="signal">● SIGNAL</span><div><small>NOW PLAYING</small><strong>NEW ROSCAELIFER // ARCHIVE</strong><span className="sunbringer-system__field-status">{serverStatus || (serverRunning ? "SERVER LINK ESTABLISHED" : "AWAITING SERVER CONNECTION")}</span></div></div>
                    <div className="sunbringer-system__field-slots">{["01", "02", "03", "04", "05"].map((slot, index) => <button key={slot} className={index === 0 ? "selected" : ""} aria-label={`Transmission ${slot}`}><small>{slot}</small></button>)}</div>
                    <div className="sunbringer-system__field-scroll"><span /></div>
                </section></section>
            <div className="sunbringer-system__bottom-actions">
                <button type="button" className="sunbringer-system__bottom-start" onClick={() => void launchPatchedGame()} disabled={launching || selectingExecutable || gameRunning}><Play size={17} fill="currentColor" />{selectingExecutable ? "Choosing game file..." : launching ? "Launching..." : thisGameRunning ? "Game running" : gameRunning ? "Another game is running" : gameExecutableAvailable ? "Start Game" : "Select game file"}</button>
                <button type="button" className="sunbringer-system__bottom-menu" aria-label="Quick menu" onClick={() => setQuickMenuOpen((open) => !open)}><Menu size={20} /></button>
            </div>
            {quickMenuOpen && <div className="sunbringer-system__quick-menu">
                <p>GAME SYSTEMS</p><button onClick={() => { setSettingsTab("updates"); setSettingsOpen(true); setQuickMenuOpen(false); }}><RefreshCw size={15} />Check for updates</button><button onClick={() => { setSettingsTab("server"); setSettingsOpen(true); setQuickMenuOpen(false); }}><Server size={15} />Server settings</button>
                <p>BACKGROUND</p><button onClick={() => { setBackgroundUrl(""); setBackgroundUrlOpen(true); }}><ImageIcon size={15} />Set Background URL</button>{["/video5.mp4", "/video6.mp4", "/video7.mp4", "/video8.mp4"].map((source, i) => <button key={source} onClick={() => setSystemVideo(source)}><ImageIcon size={15} />Background {i + 1}</button>)}<button onClick={() => setSystemVideo("")}><RefreshCw size={15} />Reset to Default Background</button>
                <p>GAME CONFIGURATION</p><button onClick={() => { setQuickMenuOpen(false); setIsToolsOpen(true); }} disabled={!resolvedGameDir}><FileText size={15} />Edit offsets / config files</button><button onClick={() => { setQuickMenuOpen(false); void chooseGameFolder(); }}><FolderOpen size={15} />Change game location</button><button onClick={() => { setQuickMenuOpen(false); void openFolder("./server", "Server folder"); }}><FolderOpen size={15} />Open server folder</button>
                <button onClick={() => { setQuickMenuOpen(false); void chooseGameExecutable(); }}><Gamepad2 size={15} />Choose game executable</button>
            </div>}
            {backgroundUrlOpen && <div className="sunbringer-system__modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setBackgroundUrlOpen(false); }}><section className="sunbringer-system__mini-modal"><h2>Set Background URL</h2><input autoFocus value={backgroundUrl} onChange={(event) => setBackgroundUrl(event.target.value)} placeholder="https://...mp4"/><footer><button onClick={() => setBackgroundUrlOpen(false)}>Cancel</button><button onClick={() => { setSystemVideo(backgroundUrl.trim()); setBackgroundUrlOpen(false); }}>Save</button></footer></section></div>}
            {settingsOpen && <div className="sunbringer-system__modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false); }}><section className="sunbringer-system__settings" role="dialog" aria-modal="true"><header><div className="sunbringer-system__settings-title"><span><Monitor size={20}/></span><div><small>PREFERENCES</small><h2>Settings</h2></div></div><button aria-label="Close settings" onClick={() => setSettingsOpen(false)}><X size={18}/></button></header><nav><small className="sunbringer-system__settings-nav-label">SYSTEM</small>{([ ["server", "Game server", "NAP BACKEND", Server], ["display", "Display", "WINDOW", Monitor], ["language", "Language", "INTERFACE", Languages], ["updates", "Updates", "VERSION", RefreshCw], ["shutdown", "Shutdown", "BEHAVIOR", Power] ] as const).map(([tab, label, hint, Icon]) => <button key={tab} className={settingsTab === tab ? "active" : ""} onClick={() => setSettingsTab(tab)}><Icon size={16}/><span><b>{label}</b><small>{hint}</small></span>{settingsTab === tab && <i/>}</button>)}<div className="sunbringer-system__local-config"><i/><span>LOCAL CONFIG<small>SUNBRINGER / NAP</small></span></div></nav><article>
                {settingsTab === "server" && <><p className="sunbringer-system__settings-kicker">CONTROL NODE / 01 <Sparkles size={15}/></p><section className="sunbringer-system__server-panel"><div className="sunbringer-system__server-heading"><span><Server size={18}/></span><div><h3>NAP game server</h3><p>Choose a server profile; Sunbringer switches to its matching client patch.</p></div></div><div className="sunbringer-system__matched-patch"><CheckCircle2 size={17}/><span><b>Matched client patch</b><small>{patchChoice === "sunbringer" ? "Sunbringer.exe + Roscaelifer.dll" : "Kafka.exe + Unknown_Realm.dll"}</small></span></div>{serverChoice === "kafka" && <label className="sunbringer-system__release-field"><span><strong>Data release</strong><small>Release tag for assets and protobuf</small></span><input spellCheck={false} value={kafkaRelease} disabled={preparingServer} onChange={(event) => { setKafkaRelease(event.target.value); localStorage.setItem("kafkaDataRelease", event.target.value); }} placeholder="CNBetaWin3.5.3-r1" /></label>}<div className="sunbringer-system__server-version"><div><small>SERVER VERSION · {serverChoice.toUpperCase()}</small><b>{serverChoice === "kafka" ? kafkaRelease : "CNBetaWin3.5.0"}</b><p>Client version configured by this server<br/>Fetches the latest server source and rebuilds it.</p></div><button onClick={() => void prepareServer()} disabled={preparingServer}><RefreshCw size={14}/>{preparingServer ? "Updating..." : "Update source"}</button><span className="sunbringer-system__supported">SUPPORTED BUILD</span></div><div className="sunbringer-system__server-choice">{(["remielle", "kafka"] as const).map((server, index) => <button key={server} aria-pressed={serverChoice === server} onClick={() => { setServerChoice(server); setPatchChoice(server === "remielle" ? "sunbringer" : "kafka"); }}><small>SERVER 0{index + 1} · PATCH 0{index + 1}</small><strong>{server === "remielle" ? "Remielle" : "Kafka"}</strong><span>{server === "remielle" ? "Sunbringer.exe + Roscaelifer.dll" : "Kafka.exe + Unknown_Realm.dll"}</span>{serverChoice === server && <CheckCircle2 size={15}/>}</button>)}</div></section></>}
                {settingsTab === "display" && <><p className="sunbringer-system__settings-kicker">CONTROL NODE / 02</p><section><h3>Window size</h3><p>Choose a display size for the launcher.</p><div className="sunbringer-system__choice-grid">{[[1280,720,"HD · Compact"],[1920,1080,"FHD · Full screen"]].map(([w,h,label])=><button key={label} onClick={() => void resizeWindow(Number(w),Number(h))}><strong>{label}</strong><small>{w} × {h}</small></button>)}</div></section></>}
                {settingsTab === "language" && <><p className="sunbringer-system__settings-kicker">CONTROL NODE / 03</p><section><h3>Language</h3><p>Set the launcher interface language.</p><select className="sunbringer-system__language-select" value={locale} onChange={(event) => { setLocale(event.target.value); toast.success("Language preference saved"); }}><option value="en">English</option><option value="th">ไทย</option></select></section></>}
                {settingsTab === "updates" && <><p className="sunbringer-system__settings-kicker">CONTROL NODE / 04</p><section><h3>Launcher updates</h3><p>Check whether a newer launcher version is available.</p><button className="wide" onClick={async () => { const result = await CheckUpdateLauncher(); toast[result.isUpdate ? "info" : "success"](result.isUpdate ? `Launcher update ${result.version} is available` : "Launcher is up to date"); }}>Check for updates</button></section><section><h3>Client patch</h3><p>{patchCurrent ? "Installed patch is current." : "Check and install the selected client patch."}</p><button className="wide" onClick={() => setIsToolsOpen(true)}>Check patch updates</button></section></>}
                {settingsTab === "shutdown" && <><p className="sunbringer-system__settings-kicker">CONTROL NODE / 05</p><section><h3>When closing the launcher</h3><p>Choose whether to confirm before closing.</p><label className="sunbringer-system__shutdown-toggle"><span>Don't ask me again</span><input type="checkbox" checked={!closingOption.isAsk} onChange={(e) => setClosingOption({...closingOption, isAsk: !e.target.checked})}/></label></section></>}
            </article><footer><span>Sunbringer</span><button onClick={() => setSettingsOpen(false)}>Done</button></footer></section></div>}
            {videoSource && <video className="sunbringer-system__video" src={videoSource} autoPlay muted loop playsInline />}
            {isToolsOpen && (
                <ZenlessToolsDialog
                    gameDir={resolvedGameDir}
                    patchChoice={patchChoice}
                    onClose={() => {
                        setIsToolsOpen(false);
                        void GitService.IsNAPPatchCurrent(resolvedGameDir, patchChoice)
                            .then(([current]) => setPatchCurrent(current))
                            .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Could not check patch status"));
                    }}
                />
            )}
        </main>
    );
}
