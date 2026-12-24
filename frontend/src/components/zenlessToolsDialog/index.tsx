import { useEffect, useState } from "react";
import { Download, FileText, FolderOpen, RefreshCw, Save, X } from "lucide-react";
import { toast } from "react-toastify";
import { FSService } from "@bindings/SilverWolf999-launcher/internal/fs-service";
import { GitService } from "@bindings/SilverWolf999-launcher/internal/git-service";

type EditorTab = "offsets" | "config";
type PatchChoice = "sunbringer" | "kafka";

const configFiles = [
  "uid_custom.txt",
  "UID_Custom.txt",
  "uid_custom",
  "crypto_custom.txt",
  "Crypto_Custom.txt",
  "crypto_custom",
  "message.txt",
];

export default function ZenlessToolsDialog({
  gameDir,
  patchChoice,
  onClose,
}: {
  gameDir: string;
  patchChoice: PatchChoice;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<EditorTab>("offsets");
  const [offsets, setOffsets] = useState("");
  const [savedOffsets, setSavedOffsets] = useState("");
  const [offsetsError, setOffsetsError] = useState("");
  const [configFile, setConfigFile] = useState("uid_custom.txt");
  const [configContent, setConfigContent] = useState("");
  const [savedConfigContent, setSavedConfigContent] = useState("");
  const [configError, setConfigError] = useState("");
  const [knownConfigFiles, setKnownConfigFiles] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [isInstallingPatch, setIsInstallingPatch] = useState(false);
  const [patchStatus, setPatchStatus] = useState("Checking installed patch...");
  const [offsetVersion, setOffsetVersion] = useState("3.5.3");
  const [offsetVersions, setOffsetVersions] = useState<string[]>([]);

  const loadOffsets = async () => {
    setIsLoading(true);
    setOffsetsError("");
    try {
      const content = await FSService.ReadOffsetsFile(gameDir);
      setOffsets(content);
      setSavedOffsets(content);
    } catch (error) {
      setOffsetsError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsLoading(false);
    }
  };

  const loadConfig = async (target: string) => {
    setIsLoading(true);
    setConfigError("");
    try {
      const content = await FSService.ReadCustomConfigFile(gameDir, target);
      setConfigContent(content);
      setSavedConfigContent(content);
    } catch (error) {
      setConfigError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    if (!gameDir) {
      setOffsetsError("Choose the Zenless game folder before editing game files.");
      setPatchStatus("Select the game folder to check patch status.");
      return;
    }

    void loadOffsets();
    void FSService.ListNAPOffsetVersions()
      .then((versions) => {
        if (!active) return;
        setOffsetVersions(versions);
        const betaVersions = versions
          .filter((version) => /^CNBetaWin/.test(version))
          .sort((left, right) => right.localeCompare(left, undefined, { numeric: true }));
        if (betaVersions.length > 0) {
          setOffsetVersion(betaVersions[0].replace(/\.zon$/, "").replace(/^CNBetaWin/, ""));
        }
      })
      .catch((error: unknown) => {
        if (active) setOffsetsError(error instanceof Error ? error.message : String(error));
      });
    void FSService.GetExistingConfigFiles(gameDir, configFiles)
      .then((files) => {
        if (active) setKnownConfigFiles(files);
      })
      .catch((error: unknown) => {
        if (active) setConfigError(error instanceof Error ? error.message : String(error));
      });
    void GitService.IsNAPPatchCurrent(gameDir, patchChoice)
      .then(([current, message]) => {
        if (active) setPatchStatus(current ? "Selected client patch is installed and current." : message || "Client patch needs to be installed or updated.");
      })
      .catch((error: unknown) => {
        if (active) setPatchStatus(error instanceof Error ? error.message : String(error));
      });
    return () => {
      active = false;
    };
  }, [gameDir, patchChoice]);

  const fetchOffsets = async () => {
    if (offsets !== savedOffsets && !window.confirm("Replace unsaved offsets.zon edits with the upstream version?")) return;
    setIsFetching(true);
    setOffsetsError("");
    try {
      const content = await FSService.FetchUpstreamOffsetsFile(offsetVersion);
      if (!content.trim()) throw new Error("The upstream offsets.zon file is empty.");
      setOffsets(content);
      toast.success("Latest offsets loaded. Save to apply them.");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setOffsetsError(message);
      toast.error(`Could not fetch offsets.zon: ${message}`);
    } finally {
      setIsFetching(false);
    }
  };

  const saveOffsets = async () => {
    setIsSaving(true);
    setOffsetsError("");
    try {
      await FSService.WriteOffsetsFile(gameDir, offsets);
      setSavedOffsets(offsets);
      toast.success("offsets.zon saved");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setOffsetsError(message);
      toast.error(`Could not save offsets.zon: ${message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const saveConfig = async () => {
    setIsSaving(true);
    setConfigError("");
    try {
      await FSService.WriteCustomConfigFile(gameDir, configFile, configContent);
      setSavedConfigContent(configContent);
      const fileName = configFile.split(/[\\/]/).pop() || configFile;
      setKnownConfigFiles((current) => current.includes(fileName) ? current : [...current, fileName]);
      toast.success(`${fileName} saved`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setConfigError(message);
      toast.error(`Could not save configuration: ${message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const selectConfigFile = async () => {
    try {
      const selected = await FSService.PickFile("config");
      if (!selected) return;
      if (configContent !== savedConfigContent && !window.confirm("Discard unsaved config edits and open another file?")) return;
      setConfigFile(selected);
      await loadConfig(selected);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setConfigError(message);
      toast.error(`Could not open configuration file: ${message}`);
    }
  };

  const installPatch = async () => {
    setIsInstallingPatch(true);
    setPatchStatus("Downloading and verifying client patch...");
    try {
      const [downloaded, downloadError] = await GitService.DownloadNAPPatchProgress(patchChoice);
      if (!downloaded) throw new Error(downloadError || "Could not download client patch.");
      const [installed, installError] = await GitService.InstallNAPPatch(gameDir, patchChoice);
      if (!installed) throw new Error(installError || "Could not install client patch.");
      setPatchStatus("Selected client patch is installed and current.");
      toast.success("Client patch installed");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setPatchStatus(message);
      toast.error(`Could not install client patch: ${message}`);
    } finally {
      setIsInstallingPatch(false);
    }
  };

  const chooseTab = async (nextTab: EditorTab) => {
    if (nextTab === tab) return;
    if (tab === "offsets" && offsets !== savedOffsets && !window.confirm("Discard unsaved offsets.zon edits?")) return;
    if (tab === "config" && configContent !== savedConfigContent && !window.confirm("Discard unsaved configuration edits?")) return;
    setTab(nextTab);
    if (nextTab === "config") await loadConfig(configFile);
    else await loadOffsets();
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#05060c]/85 p-4 backdrop-blur-md"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="zenless-tools-title"
        className="arcade-frame flex max-h-[min(850px,calc(100vh-2rem))] w-full max-w-4xl flex-col overflow-hidden text-white"
      >
        <header className="flex items-center justify-between border-b border-white/10 px-5 py-4 sm:px-7">
          <div>
            <p className="arcade-kicker text-[9px]">Zenless Zone Zero</p>
            <h2 id="zenless-tools-title" className="mt-1 text-xl font-black uppercase tracking-wide">Patch & Configuration Tools</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close tools" className="grid size-9 place-items-center border border-white/15 text-white/70 hover:border-cyan-200/50 hover:text-white">
            <X size={18} />
          </button>
        </header>

        <div className="flex flex-wrap gap-2 border-b border-white/10 px-5 py-3 sm:px-7">
          {(["offsets", "config"] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => void chooseTab(item)}
              className={`arcade-button min-h-9 px-4 text-[10px] uppercase tracking-wider ${tab === item ? "border-cyan-200/60 bg-cyan-200/10 text-cyan-100" : "text-white/60"}`}
            >
              {item === "offsets" ? "offsets.zon" : "UID / Custom Config"}
            </button>
          ))}
        </div>

        <div className="min-h-0 space-y-4 overflow-y-auto p-5 sm:p-7">
          <section className="border border-cyan-200/20 bg-cyan-200/[0.04] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold">Client patch · {patchChoice === "kafka" ? "Kafka" : "Sunbringer"}</p>
                <p className="mt-1 break-words text-xs text-white/50">{patchStatus}</p>
              </div>
              <button type="button" onClick={() => void installPatch()} disabled={!gameDir || isInstallingPatch} className="arcade-button inline-flex min-h-10 shrink-0 items-center gap-2 px-4 text-xs disabled:opacity-50">
                {isInstallingPatch ? <RefreshCw size={15} className="animate-spin" /> : <Download size={15} />}
                {isInstallingPatch ? "Installing..." : "Download & install"}
              </button>
            </div>
          </section>

          {tab === "offsets" ? (
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold">offsets.zon</h3>
                  <p className="mt-1 text-xs text-white/45">Choose an upstream version, review it, then save it into the game folder.</p>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="flex flex-col gap-1 text-[9px] uppercase tracking-wider text-white/50">
                    Version
                    <input
                      type="text"
                      list="nap-offset-versions"
                      value={offsetVersion}
                      onChange={(event) => setOffsetVersion(event.target.value)}
                      placeholder="3.5.3"
                      disabled={isFetching}
                      className="h-9 w-40 border border-white/10 bg-[#070a12] px-3 text-xs normal-case tracking-normal text-cyan-50 outline-none focus:border-cyan-200/50"
                    />
                    <datalist id="nap-offset-versions">
                      {offsetVersions.map((version) => <option key={version} value={version.replace(/\.zon$/, "")} />)}
                    </datalist>
                  </label>
                  <button type="button" onClick={() => void loadOffsets()} disabled={!gameDir || isLoading || isFetching || isSaving} className="arcade-button inline-flex min-h-9 items-center gap-2 px-3 text-[10px] disabled:opacity-50">
                    <RefreshCw size={13} />Reload
                  </button>
                  <button type="button" onClick={() => void fetchOffsets()} disabled={!gameDir || !offsetVersion.trim() || isLoading || isFetching || isSaving} className="arcade-button inline-flex min-h-9 items-center gap-2 px-3 text-[10px] disabled:opacity-50">
                    <Download size={13} />{isFetching ? "Fetching..." : "Update data"}
                  </button>
                </div>
              </div>
              {offsetsError && <p role="alert" className="mb-3 border border-rose-300/25 bg-rose-300/10 p-3 text-xs text-rose-100">{offsetsError}</p>}
              <textarea aria-label="offsets.zon contents" spellCheck={false} value={offsets} onChange={(event) => setOffsets(event.target.value)} disabled={!gameDir || isLoading || Boolean(offsetsError)} placeholder={isLoading ? "Loading offsets.zon..." : "File contents will appear here"} className="min-h-72 w-full resize-y border border-white/10 bg-[#070a12] p-4 font-mono text-xs leading-relaxed text-cyan-50 outline-none focus:border-cyan-200/50 disabled:opacity-50" />
              <div className="mt-3 flex justify-end">
                <button type="button" onClick={() => void saveOffsets()} disabled={!gameDir || isLoading || isSaving || Boolean(offsetsError) || offsets === savedOffsets} className="arcade-button inline-flex min-h-10 items-center gap-2 px-4 text-xs disabled:opacity-40">
                  <Save size={14} />{isSaving ? "Saving..." : "Save offsets"}
                </button>
              </div>
            </section>
          ) : (
            <section>
              <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                <label className="min-w-0 flex-1 text-xs font-semibold text-white/70">
                  Config file
                  <select value={configFile} onChange={(event) => {
                    if (configContent !== savedConfigContent && !window.confirm("Discard unsaved config edits?")) return;
                    setConfigFile(event.target.value);
                    void loadConfig(event.target.value);
                  }} className="mt-2 h-10 w-full border border-white/15 bg-[#090b15] px-3 text-xs text-white">
                    {[...new Set(["uid_custom.txt", ...knownConfigFiles])].map((file) => <option key={file} value={file}>{file}</option>)}
                  </select>
                </label>
                <button type="button" onClick={() => void selectConfigFile()} disabled={!gameDir || isLoading || isSaving} className="arcade-button inline-flex min-h-10 items-center gap-2 px-3 text-[10px] disabled:opacity-50">
                  <FolderOpen size={14} />Choose file
                </button>
              </div>
              <p className="mb-3 text-xs text-white/45">Files must be directly inside the selected game folder. Missing files can be created by saving.</p>
              {configError && <p role="alert" className="mb-3 border border-rose-300/25 bg-rose-300/10 p-3 text-xs text-rose-100">{configError}</p>}
              <textarea aria-label="UID and custom configuration contents" spellCheck={false} value={configContent} onChange={(event) => setConfigContent(event.target.value)} disabled={!gameDir || isLoading || Boolean(configError)} placeholder={isLoading ? "Loading configuration..." : "Edit or enter custom configuration"} className="min-h-72 w-full resize-y border border-white/10 bg-[#070a12] p-4 font-mono text-xs leading-relaxed text-cyan-50 outline-none focus:border-cyan-200/50 disabled:opacity-50" />
              <div className="mt-3 flex justify-end">
                <button type="button" onClick={() => void saveConfig()} disabled={!gameDir || isLoading || isSaving || Boolean(configError) || configContent === savedConfigContent} className="arcade-button inline-flex min-h-10 items-center gap-2 px-4 text-xs disabled:opacity-40">
                  <FileText size={14} />{isSaving ? "Saving..." : "Save config"}
                </button>
              </div>
            </section>
          )}
        </div>
      </section>
    </div>
  );
}
