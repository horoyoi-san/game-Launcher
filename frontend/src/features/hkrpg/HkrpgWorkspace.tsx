import { useMemo, useState } from "react";
import {
    Activity,
    Braces,
    ChevronRight,
    Database,
    FileJson,
    FolderOpen,
    Gauge,
    Gamepad2,
    Network,
    PackageOpen,
    Play,
    RefreshCw,
    Save,
    Search,
    Settings2,
    Terminal,
    Trash2,
    WandSparkles,
} from "lucide-react";
import { Dialogs } from "@wailsio/runtime";
import { HkrpgService } from "@bindings/SilverWolf999-launcher/internal/hkrpg-service";

type Tab =
    | "overview"
    | "extractor"
    | "extract"
    | "dumper"
    | "morax"
    | "sniffer"
    | "lua"
    | "unpacker"
    | "design"
    | "gacha"
    | "uid"
    | "config"
    | "console"
    | "resources";

type ActionRequest = {
    action: string;
    game_dir?: string;
    input_dir?: string;
    output_dir?: string;
    data_json?: string;
    excel_paths?: string;
    name?: string;
    old_name?: string;
    new_name?: string;
    payload?: string;
    script?: string;
    uid?: string;
    dumper?: string;
    proto_mode?: string;
    max_blocks?: string;
};

type ResourceFile = {
    relative_path: string;
    name: string;
    extension: string;
    size: number;
    is_image: boolean;
};

type ResourceFileData = {
    relative_path: string;
    mime_type: string;
    base64: string;
};

const systems: Array<{ id: Tab; label: string; detail: string; icon: typeof Database }> = [
    { id: "extractor", label: "Extractor", detail: "ตรวจโฟลเดอร์เกมด้วย backend ของ launcher", icon: PackageOpen },
    { id: "extract", label: "Extract JSON", detail: "ดึง ExcelOutput, TextMap, LevelOutput และ Config เป็น JSON", icon: FileJson },
    { id: "dumper", label: "Dumper", detail: "ดึงข้อมูลจาก process ของเกม", icon: Database },
    { id: "morax", label: "Metadata", detail: "วิเคราะห์และสรุป GameAssembly กับ IL2CPP metadata", icon: WandSparkles },
    { id: "sniffer", label: "Sniffer", detail: "ดึงและวิเคราะห์ packet", icon: Network },
    { id: "lua", label: "Lua", detail: "จัดการและรัน Lua", icon: Braces },
    { id: "unpacker", label: "Asset scan", detail: "สแกนและสร้าง manifest ของ AssetBundles", icon: PackageOpen },
    { id: "design", label: "Design scan", detail: "สแกนและสร้าง manifest ของ DesignData", icon: FileJson },
    { id: "gacha", label: "Gacha cache", detail: "ค้นหา Warp links จาก webCaches", icon: Gauge },
    { id: "uid", label: "UID", detail: "ดูข้อมูลตัวละครและ relic", icon: Search },
    { id: "config", label: "Config", detail: "จัดการ config ของระบบ", icon: Settings2 },
    { id: "console", label: "Console", detail: "ดู log และสถานะระบบ", icon: Terminal },
    { id: "resources", label: "Resources", detail: "คอมไพล์ server resources จาก dump", icon: Database },
];

function errorMessage(error: unknown) {
    return error instanceof Error ? error.message : String(error);
}

async function chooseFolder(title: string, current = "") {
    return Dialogs.OpenFile({
        CanChooseDirectories: true,
        CanChooseFiles: false,
        AllowsMultipleSelection: false,
        Title: title,
        ButtonText: "เลือกโฟลเดอร์",
        Directory: current || undefined,
    });
}

async function chooseFile(title: string, pattern = "*") {
    return Dialogs.OpenFile({
        CanChooseDirectories: false,
        CanChooseFiles: true,
        AllowsMultipleSelection: false,
        Title: title,
        ButtonText: "เลือกไฟล์",
        Filters: [{ DisplayName: title, Pattern: pattern }],
    });
}

function ActionButton({
    children,
    onClick,
    disabled,
}: {
    children: React.ReactNode;
    onClick: () => void;
    disabled?: boolean;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className="inline-flex min-h-10 items-center justify-center gap-2 border border-cyan-200/50 bg-cyan-200/12 px-4 text-xs text-cyan-100 transition hover:bg-cyan-200/22 disabled:cursor-not-allowed disabled:opacity-45"
        >
            {children}
        </button>
    );
}

export default function HkrpgWorkspace() {
    const [tab, setTab] = useState<Tab>("overview");
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState("");
    const [error, setError] = useState("");
    const [gameDir, setGameDir] = useState("");
    const [inputDir, setInputDir] = useState("");
    const [outputDir, setOutputDir] = useState("");
    const [dataJson, setDataJson] = useState("");
    const [excelPaths, setExcelPaths] = useState("");
    const [dumperAction, setDumperAction] = useState("csharp");
    const [protoMode, setProtoMode] = useState("write_to");
    const [snifferRunning, setSnifferRunning] = useState(false);
    const [luaName, setLuaName] = useState("main");
    const [luaScript, setLuaScript] = useState("print(\"Lua Here\")");
    const [uid, setUid] = useState("");
    const [uidPayload, setUidPayload] = useState("");
    const [configName, setConfigName] = useState("");
    const [configPayload, setConfigPayload] = useState("{}");
    const [oldConfigName, setOldConfigName] = useState("");
    const [newConfigName, setNewConfigName] = useState("");
    const [maxBlocks, setMaxBlocks] = useState("");
    const [configList, setConfigList] = useState<string[]>([]);
    const [logs, setLogs] = useState<string[]>([]);
    const [resourceFiles, setResourceFiles] = useState<ResourceFile[]>([]);
    const [resourceFilter, setResourceFilter] = useState("");
    const [resourcePreview, setResourcePreview] = useState<ResourceFileData | null>(null);
    const [resourceJsonPreview, setResourceJsonPreview] = useState("");
    const [resourcesLaunched, setResourcesLaunched] = useState(false);

    const active = useMemo(() => systems.find((item) => item.id === tab), [tab]);

    const run = async (request: ActionRequest): Promise<string | null> => {
        setBusy(true);
        setError("");
        setResult("");
        try {
            const response = await HkrpgService.RunAction({
                action: request.action,
                game_dir: request.game_dir ?? "",
                input_dir: request.input_dir ?? "",
                output_dir: request.output_dir ?? "",
                data_json: request.data_json ?? "",
                excel_paths: request.excel_paths ?? "",
                name: request.name ?? "",
                old_name: request.old_name ?? "",
                new_name: request.new_name ?? "",
                payload: request.payload ?? "",
                script: request.script ?? "",
                uid: request.uid ?? "",
                dumper: request.dumper ?? "",
                proto_mode: request.proto_mode ?? "",
                max_blocks: request.max_blocks ?? "",
            });
            setResult(response);
            return response;
        } catch (reason) {
            setError(errorMessage(reason));
            return null;
        } finally {
            setBusy(false);
        }
    };

    const refreshConsole = async () => {
        const response = await run({ action: "console" });
        if (!response) return;
        try {
            const decoded = JSON.parse(response) as { logs?: string[] };
            setLogs(decoded.logs ?? []);
        } catch {
            setError("Console response is invalid");
        }
    };

    const refreshConfigs = async () => {
        const response = await run({ action: "config_list" });
        if (!response) return;
        try {
            const decoded = JSON.parse(response) as { configs?: string[] };
            setConfigList(decoded.configs ?? []);
        } catch {
            setError("Config list response is invalid");
        }
    };

    const refreshResourceFiles = async () => {
        if (!outputDir) return;
        setError("");
        try {
            const files = await HkrpgService.ListResourceFiles(outputDir);
            setResourceFiles(files as ResourceFile[]);
        } catch (reason) {
            setError(errorMessage(reason));
        }
    };

    const previewResource = async (relativePath: string) => {
        if (!outputDir) return;
        setError("");
        try {
            const data = await HkrpgService.ReadResourceFile(outputDir, relativePath);
            setResourcePreview(data as ResourceFileData);
            if (relativePath.toLowerCase().endsWith(".json")) {
                const bytes = Uint8Array.from(window.atob(data.base64), (character) => character.charCodeAt(0));
                const text = new TextDecoder("utf-8").decode(bytes);
                try {
                    setResourceJsonPreview(JSON.stringify(JSON.parse(text), null, 2));
                } catch {
                    setResourceJsonPreview(text);
                }
            } else {
                setResourceJsonPreview("");
            }
        } catch (reason) {
            setError(errorMessage(reason));
        }
    };

    const selectGame = async () => {
        try {
            const selected = await chooseFolder("เลือกโฟลเดอร์เกม Honkai: Star Rail", gameDir);
            if (selected) {
                setGameDir(selected);
                setResourcesLaunched(false);
            }
        } catch (reason) {
            setError(errorMessage(reason));
        }
    };

    const selectOutput = async () => {
        try {
            const selected = await chooseFolder("เลือกโฟลเดอร์ผลลัพธ์", outputDir);
            if (selected) setOutputDir(selected);
        } catch (reason) {
            setError(errorMessage(reason));
        }
    };

    const selectInput = async () => {
        try {
            const selected = await chooseFolder("เลือกโฟลเดอร์ DesignData", inputDir);
            if (selected) setInputDir(selected);
        } catch (reason) {
            setError(errorMessage(reason));
        }
    };

    const selectDataJson = async () => {
        try {
            const selected = await chooseFile("เลือก data.json", "*.json");
            if (selected) setDataJson(selected);
        } catch (reason) {
            setError(errorMessage(reason));
        }
    };

    const selectExcelPaths = async () => {
        try {
            const selected = await chooseFile("เลือก excel_paths.json", "*.json");
            if (selected) setExcelPaths(selected);
        } catch (reason) {
            setError(errorMessage(reason));
        }
    };

    const pathRow = (label: string, value: string, select: () => void) => (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="w-32 shrink-0 text-xs text-white/55">{label}</span>
            <input value={value} readOnly placeholder="ยังไม่ได้เลือก" className="min-w-0 flex-1 border border-white/15 bg-black/20 px-3 py-2 text-xs text-white/70" />
            <ActionButton onClick={select}><FolderOpen size={14} /> เลือก</ActionButton>
        </div>
    );

    return (
        <div className="flex h-full min-h-0 bg-[#080913]">
            <aside className="w-[230px] shrink-0 border-r border-white/10 bg-[#0c0f1c] p-3">
                <div className="mb-4 flex items-center gap-3 px-2 py-2">
                    <div className="grid size-9 place-items-center border border-cyan-200/30 bg-cyan-200/10 text-cyan-100">
                        <Gamepad2 size={18} />
                    </div>
                    <div>
                        <p className="text-xs font-bold">HSR OWNER</p>
                        <p className="text-[9px] uppercase tracking-[0.18em] text-white/35">Honkai: Star Rail</p>
                    </div>
                </div>
                <nav className="space-y-1">
                    <button type="button" onClick={() => setTab("overview")} className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs ${tab === "overview" ? "bg-cyan-200/12 text-cyan-100" : "text-white/55 hover:bg-white/5"}`}>
                        <Activity size={14} /> ภาพรวม
                    </button>
                    {systems.map((item) => {
                        const Icon = item.icon;
                        return (
                            <button key={item.id} type="button" onClick={() => setTab(item.id)} className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs ${tab === item.id ? "bg-cyan-200/12 text-cyan-100" : "text-white/55 hover:bg-white/5"}`}>
                                <Icon size={14} /><span className="flex-1">{item.label}</span><ChevronRight size={12} className="text-white/25" />
                            </button>
                        );
                    })}
                </nav>
            </aside>

            <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
                {tab === "overview" && (
                    <div className="mx-auto max-w-6xl space-y-4">
                        <section className="border border-cyan-200/20 bg-[#101322] p-5 sm:p-7">
                            <p className="text-[10px] uppercase tracking-[0.22em] text-cyan-100/55">Honkai: Star Rail native workspace</p>
                            <h2 className="mt-2 text-xl font-bold">ระบบ HSR Owner ใน launcher</h2>
                            <p className="mt-2 max-w-3xl text-xs leading-relaxed text-white/55">
                                หน้านี้สร้างใหม่ใน launcher และแยกระบบ Hkrpg จากเกมอื่น ทุก action ใช้ backend ของ launcher โดยตรง
                            </p>
                        </section>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {systems.map((item) => {
                                const Icon = item.icon;
                                return (
                                    <button key={item.id} type="button" onClick={() => setTab(item.id)} className="border border-white/10 bg-[#101322] p-4 text-left hover:border-cyan-200/35">
                                        <Icon size={18} className="text-cyan-200" />
                                        <span className="mt-3 block text-xs font-bold">{item.label}</span>
                                        <span className="mt-1 block text-[10px] text-white/45">{item.detail}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {tab !== "overview" && (
                    <div className="mx-auto max-w-5xl space-y-4">
                        <section className="border border-white/10 bg-[#101322] p-5">
                            <h2 className="text-lg font-bold">{active?.label}</h2>
                            <p className="mt-1 text-xs text-white/45">{active?.detail}</p>
                        </section>

                        {tab === "extractor" && (
                            <section className="space-y-4 border border-white/10 bg-[#101322] p-5">
                                {pathRow("โฟลเดอร์เกม", gameDir, selectGame)}
                                {pathRow("โฟลเดอร์ผลลัพธ์", outputDir, selectOutput)}
                                <div className="flex flex-wrap gap-2">
                                    <ActionButton disabled={busy || !gameDir} onClick={() => void run({ action: "validate", game_dir: gameDir })}>
                                        {busy ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />} ตรวจโฟลเดอร์เกม
                                    </ActionButton>
                                    <ActionButton disabled={busy || !gameDir || !outputDir} onClick={() => void run({ action: "inventory", game_dir: gameDir, output_dir: outputDir })}>
                                        {busy ? <RefreshCw size={14} className="animate-spin" /> : <Database size={14} />} สร้างไฟล์ Inventory
                                    </ActionButton>
                                </div>
                            </section>
                        )}

                        {tab === "extract" && (
                            <section className="space-y-4 border border-white/10 bg-[#101322] p-5">
                                <p className="text-xs leading-relaxed text-white/55">
                                    ดึงข้อมูลเกมเป็น JSON ตามกลุ่ม ExcelOutput, TextMap, LevelOutput, Config, Stages, Story และ manifest พร้อม coverage
                                </p>
                                {pathRow("โฟลเดอร์เกม", gameDir, selectGame)}
                                {pathRow("โฟลเดอร์ผลลัพธ์", outputDir, selectOutput)}
                                <ActionButton disabled={busy || !gameDir || !outputDir} onClick={() => void run({ action: "extract", game_dir: gameDir, output_dir: outputDir })}>
                                    {busy ? <RefreshCw size={14} className="animate-spin" /> : <FileJson size={14} />} ดึงข้อมูล JSON
                                </ActionButton>
                            </section>
                        )}

                        {tab === "morax" && (
                            <section className="space-y-4 border border-white/10 bg-[#101322] p-5">
                                {pathRow("โฟลเดอร์เกม", gameDir, selectGame)}
                                {pathRow("โฟลเดอร์ผลลัพธ์", outputDir, selectOutput)}
                                <ActionButton disabled={busy || !gameDir || !outputDir} onClick={() => void run({ action: "morax", game_dir: gameDir, output_dir: outputDir })}>
                                    {busy ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />} สร้าง metadata summary
                                </ActionButton>
                            </section>
                        )}

                        {tab === "dumper" && (
                            <section className="space-y-4 border border-white/10 bg-[#101322] p-5">
                                {pathRow("โฟลเดอร์เกม", gameDir, selectGame)}
                                {pathRow("โฟลเดอร์ผลลัพธ์", outputDir, selectOutput)}
                                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                    {[
                                        ["csharp", "Csharp", "Dump IL2CPP Csharp metadata"],
                                        ["script", "Script", "Dump Script metadata"],
                                        ["script_v2", "Struct", "Dump Il2cpp.h"],
                                        ["proto", "Proto (Offline)", "ดึง StarRail.proto และ packet IDs จาก GameAssembly.dll โดยไม่เปิดเกม"],
                                        ["parser_data", "Data", "Dump data.json and excel_paths.json"],
                                        ["resources", "Resources", "Dump runtime resource data"],
                                    ].map(([id, label, detail]) => (
                                        <button
                                            key={id}
                                            type="button"
                                            onClick={() => setDumperAction(id)}
                                            className={`border p-3 text-left ${dumperAction === id ? "border-cyan-200/60 bg-cyan-200/12" : "border-white/10 bg-black/15 hover:border-cyan-200/30"}`}
                                        >
                                            <span className="block text-xs font-bold">{label}</span>
                                            <span className="mt-1 block text-[10px] text-white/45">{detail}</span>
                                        </button>
                                    ))}
                                </div>
                                {dumperAction === "proto" && (
                                    <select value={protoMode} onChange={(event) => setProtoMode(event.target.value)} className="border border-white/15 bg-[#0c0e18] px-3 py-2 text-xs">
                                        {["write_to", "merge_from", "class_field_number", "asm"].map((mode) => <option key={mode} value={mode}>{mode}</option>)}
                                    </select>
                                )}
                                <ActionButton disabled={busy || !gameDir} onClick={() => void run({
                                    action: "dumper",
                                    game_dir: gameDir,
                                    output_dir: outputDir,
                                    dumper: dumperAction,
                                    proto_mode: protoMode,
                                })}>
                                    {busy ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />} ดึง .proto แบบ offline
                                </ActionButton>
                            </section>
                        )}

                        {tab === "sniffer" && (
                            <section className="space-y-4 border border-white/10 bg-[#101322] p-5">
                                <p className="text-xs leading-relaxed text-white/55">ควบคุม packet sniffer ที่ทำงานภายใน launcher และเก็บสถานะ/ log ของ session</p>
                                <div className="flex gap-2">
                                    <ActionButton disabled={busy || snifferRunning} onClick={async () => {
                                        const response = await run({ action: "sniffer_start" });
                                        if (response) setSnifferRunning(true);
                                    }}>
                                        <Play size={14} /> Start Sniffer
                                    </ActionButton>
                                    <ActionButton disabled={busy || !snifferRunning} onClick={async () => {
                                        const response = await run({ action: "sniffer_stop" });
                                        if (response) setSnifferRunning(false);
                                    }}>
                                        <Terminal size={14} /> Stop Sniffer
                                    </ActionButton>
                                </div>
                                <p className="text-xs text-white/45">สถานะ: {snifferRunning ? "กำลังทำงาน" : "หยุดอยู่"}</p>
                            </section>
                        )}

                        {tab === "lua" && (
                            <section className="space-y-4 border border-white/10 bg-[#101322] p-5">
                                <input value={luaName} onChange={(event) => setLuaName(event.target.value)} placeholder="ชื่อ script" className="w-full border border-white/15 bg-black/20 px-3 py-2 text-xs" />
                                <textarea value={luaScript} onChange={(event) => setLuaScript(event.target.value)} rows={12} spellCheck={false} className="w-full border border-white/15 bg-black/20 px-3 py-3 font-mono text-xs outline-none focus:border-cyan-200/50" />
                                <div className="flex gap-2">
                                    <ActionButton disabled={busy} onClick={() => void run({ action: "lua_lint", script: luaScript })}>
                                        <Braces size={14} /> ตรวจ syntax
                                    </ActionButton>
                                    <ActionButton disabled={busy || !luaName} onClick={() => void run({ action: "lua_save", name: luaName, script: luaScript })}>
                                        <FileJson size={14} /> บันทึก script
                                    </ActionButton>
                                </div>
                            </section>
                        )}

                        {tab === "unpacker" && (
                            <section className="space-y-4 border border-white/10 bg-[#101322] p-5">
                                {pathRow("โฟลเดอร์เกม", gameDir, selectGame)}
                                {pathRow("โฟลเดอร์ผลลัพธ์", outputDir, selectOutput)}
                                <input value={maxBlocks} onChange={(event) => setMaxBlocks(event.target.value)} placeholder="จำกัดจำนวน blocks (ไม่บังคับ)" className="w-full border border-white/15 bg-black/20 px-3 py-2 text-xs" />
                                <ActionButton disabled={busy || !gameDir || !outputDir} onClick={() => void run({ action: "unpack", game_dir: gameDir, output_dir: outputDir, max_blocks: maxBlocks })}>
                                    {busy ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />} แตก AssetBundles
                                </ActionButton>
                            </section>
                        )}

                        {tab === "design" && (
                            <section className="space-y-4 border border-white/10 bg-[#101322] p-5">
                                {pathRow("DesignData", inputDir, selectInput)}
                                {pathRow("data.json", dataJson, selectDataJson)}
                                {pathRow("excel_paths.json", excelPaths, selectExcelPaths)}
                                {pathRow("โฟลเดอร์ผลลัพธ์", outputDir, selectOutput)}
                                <ActionButton disabled={busy || !inputDir || !dataJson || !outputDir} onClick={() => void run({ action: "design", input_dir: inputDir, data_json: dataJson, excel_paths: excelPaths, output_dir: outputDir })}>
                                    {busy ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />} สแกน DesignData
                                </ActionButton>
                            </section>
                        )}

                        {tab === "gacha" && (
                            <section className="space-y-4 border border-white/10 bg-[#101322] p-5">
                                {pathRow("โฟลเดอร์เกม", gameDir, selectGame)}
                                <ActionButton disabled={busy || !gameDir} onClick={() => void run({ action: "gacha", game_dir: gameDir })}>
                                    {busy ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />} ค้นหา Warp links
                                </ActionButton>
                            </section>
                        )}

                        {tab === "resources" && (
                            <section className="space-y-4 border border-white/10 bg-[#101322] p-5">
                                <p className="text-xs leading-relaxed text-white/55">
                                    ดึง TextMap, ExcelOutput และ Config จากตัวเกมที่กำลังรัน โดยใช้ Dumper runtime ของ launcher
                                </p>
                                {pathRow("โฟลเดอร์เกม", gameDir, selectGame)}
                                {pathRow("โฟลเดอร์ผลลัพธ์", outputDir, selectOutput)}
                                <div className="flex flex-wrap gap-2">
                                    <ActionButton disabled={busy || !gameDir} onClick={() => {
                                        if (window.confirm("เปิด StarRail.exe แบบ administrator และติดตั้ง Dumper runtime ชั่วคราว แล้วเข้าโลกเกมก่อนดึง Resources")) {
                                            void (async () => {
                                                const response = await run({ action: "resources_launch", game_dir: gameDir });
                                                if (response) setResourcesLaunched(true);
                                            })();
                                        }
                                    }}>
                                        {busy ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />} 1. เปิดเกม
                                    </ActionButton>
                                    <ActionButton disabled={busy || !resourcesLaunched || !outputDir} onClick={() => void (async () => {
                                        const response = await run({ action: "resources_dump", game_dir: gameDir, output_dir: outputDir });
                                        if (response) await refreshResourceFiles();
                                    })()}>
                                        {busy ? <RefreshCw size={14} className="animate-spin" /> : <Database size={14} />} 2. ดึง Resources
                                    </ActionButton>
                                </div>
                                <p className={`text-[10px] ${resourcesLaunched ? "text-emerald-200" : "text-amber-100/70"}`}>
                                    {resourcesLaunched ? "เกมพร้อมแล้ว ให้เข้าโลกเกมก่อนกดดึง Resources" : "ขั้นตอน: เปิดเกม → เข้าโลกเกม → กดดึง Resources"}
                                </p>

                                <div className="border-t border-white/10 pt-4">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <input value={resourceFilter} onChange={(event) => setResourceFilter(event.target.value)} placeholder="กรองชื่อไฟล์ภาพหรือ resource" className="min-w-0 flex-1 border border-white/15 bg-black/20 px-3 py-2 text-xs" />
                                        <ActionButton disabled={!outputDir} onClick={() => void refreshResourceFiles()}>
                                            <Search size={14} /> โหลดรายการไฟล์
                                        </ActionButton>
                                    </div>
                                    {resourceFiles.length > 0 && (
                                        <div className="mt-3 grid gap-3 lg:grid-cols-[260px_minmax(0,1fr)]">
                                            <div className="max-h-80 overflow-auto border border-white/10 bg-black/15 p-2">
                                                {resourceFiles
                                                    .filter((file) => file.name.toLowerCase().includes(resourceFilter.toLowerCase()))
                                                    .map((file) => (
                                                        <button
                                                            key={file.relative_path}
                                                            type="button"
                                                            onClick={() => void previewResource(file.relative_path)}
                                                            className={`block w-full border-b border-white/5 px-2 py-2 text-left text-[10px] ${file.is_image ? "text-cyan-100/80" : "text-white/55"} hover:bg-white/5`}
                                                        >
                                                            {file.name}
                                                            <span className="ml-2 text-white/25">{file.size.toLocaleString()} bytes</span>
                                                        </button>
                                                    ))}
                                            </div>
                                            <div className="flex min-h-80 items-center justify-center overflow-auto border border-white/10 bg-black/20 p-3">
                                                {resourcePreview?.mime_type.startsWith("image/") ? (
                                                    <img
                                                        src={`data:${resourcePreview.mime_type};base64,${resourcePreview.base64}`}
                                                        alt={resourcePreview.relative_path}
                                                        className="max-h-[70vh] max-w-full object-contain"
                                                    />
                                                ) : resourcePreview ? (
                                                    resourcePreview.relative_path.toLowerCase().endsWith(".json") ? (
                                                        <pre className="max-h-[70vh] w-full overflow-auto whitespace-pre-wrap break-words text-[10px] leading-relaxed text-white/65">
                                                            {resourceJsonPreview}
                                                        </pre>
                                                    ) : (
                                                        <p className="text-xs text-white/45">ไฟล์นี้ไม่ใช่ภาพหรือ JSON: {resourcePreview.relative_path}</p>
                                                    )
                                                ) : (
                                                    <p className="text-xs text-white/35">เลือกไฟล์ภาพหรือ JSON เพื่อแสดงตัวอย่าง</p>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <div className="border-t border-white/10 pt-4">
                                    <p className="mb-3 text-xs text-white/45">หรือคอมไพล์ server resources จากโฟลเดอร์ Dump ที่มีอยู่แล้ว</p>
                                    {pathRow("โฟลเดอร์ Dump", inputDir, selectInput)}
                                    <ActionButton disabled={busy || !inputDir || !outputDir} onClick={() => void (async () => {
                                        const response = await run({ action: "compile_resources", input_dir: inputDir, output_dir: outputDir });
                                        if (response) await refreshResourceFiles();
                                    })()}>
                                        {busy ? <RefreshCw size={14} className="animate-spin" /> : <Database size={14} />} คอมไพล์ Resources
                                    </ActionButton>
                                </div>
                            </section>
                        )}

                        {tab === "uid" && (
                            <section className="space-y-4 border border-white/10 bg-[#101322] p-5">
                                <input value={uid} onChange={(event) => setUid(event.target.value)} placeholder="UID ตัวเลข" className="w-full border border-white/15 bg-black/20 px-3 py-2 text-xs" />
                                <textarea value={uidPayload} onChange={(event) => setUidPayload(event.target.value)} rows={8} placeholder="วาง detail JSON ที่ได้รับจากเกม (ไม่บังคับ)" className="w-full border border-white/15 bg-black/20 px-3 py-3 font-mono text-xs" />
                                <ActionButton disabled={busy || !uid} onClick={() => void run({ action: "uid", uid, payload: uidPayload })}>
                                    <Search size={14} /> โหลด UID
                                </ActionButton>
                            </section>
                        )}

                        {tab === "config" && (
                            <section className="space-y-4 border border-white/10 bg-[#101322] p-5">
                                <input value={configName} onChange={(event) => setConfigName(event.target.value)} placeholder="ชื่อ config" className="w-full border border-white/15 bg-black/20 px-3 py-2 text-xs" />
                                <textarea value={configPayload} onChange={(event) => setConfigPayload(event.target.value)} rows={10} spellCheck={false} className="w-full border border-white/15 bg-black/20 px-3 py-3 font-mono text-xs" />
                                <div className="flex flex-wrap gap-2">
                                    <ActionButton disabled={busy || !configName} onClick={() => void run({ action: "config_save", name: configName, payload: configPayload })}>
                                        <Save size={14} /> Save
                                    </ActionButton>
                                    <ActionButton disabled={busy || !configName} onClick={() => void run({ action: "config_load", name: configName })}>
                                        <FolderOpen size={14} /> Load
                                    </ActionButton>
                                    <ActionButton disabled={busy || !configName} onClick={() => void run({ action: "config_delete", name: configName })}>
                                        <Trash2 size={14} /> Delete
                                    </ActionButton>
                                    <ActionButton disabled={busy} onClick={() => void refreshConfigs()}>
                                        <RefreshCw size={14} /> List
                                    </ActionButton>
                                </div>
                                {configList.length > 0 && <div className="flex flex-wrap gap-2">{configList.map((name) => <button key={name} type="button" onClick={() => setConfigName(name)} className="border border-white/15 px-3 py-1 text-xs text-white/65 hover:border-cyan-200/40">{name}</button>)}</div>}
                                <div className="grid gap-2 sm:grid-cols-2">
                                    <input value={oldConfigName} onChange={(event) => setOldConfigName(event.target.value)} placeholder="ชื่อเดิม" className="border border-white/15 bg-black/20 px-3 py-2 text-xs" />
                                    <input value={newConfigName} onChange={(event) => setNewConfigName(event.target.value)} placeholder="ชื่อใหม่" className="border border-white/15 bg-black/20 px-3 py-2 text-xs" />
                                </div>
                                <ActionButton disabled={busy || !oldConfigName || !newConfigName} onClick={() => void run({ action: "config_rename", old_name: oldConfigName, new_name: newConfigName })}>
                                    <RefreshCw size={14} /> Rename
                                </ActionButton>
                            </section>
                        )}

                        {tab === "console" && (
                            <section className="space-y-4 border border-white/10 bg-[#101322] p-5">
                                <ActionButton disabled={busy} onClick={() => void refreshConsole()}>
                                    <RefreshCw size={14} /> Refresh logs
                                </ActionButton>
                                <pre className="max-h-96 overflow-auto whitespace-pre-wrap border border-white/10 bg-black/25 p-3 text-[10px] leading-relaxed text-white/65">
                                    {logs.length ? logs.join("\n") : "ยังไม่มี log"}
                                </pre>
                            </section>
                        )}


                        {(result || error) && (
                            <section className="border border-white/10 bg-[#101322] p-4">
                                <h3 className="text-xs font-bold">{error ? "เกิดข้อผิดพลาด" : "ผลลัพธ์"}</h3>
                                <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap border border-white/10 bg-black/25 p-3 text-[10px] leading-relaxed text-white/65">
                                    {error || result}
                                </pre>
                            </section>
                        )}
                    </div>
                )}
            </main>
        </div>
    );
}
