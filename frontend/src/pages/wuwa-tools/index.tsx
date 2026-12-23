import { useCallback, useEffect, useMemo, useState } from "react";
import { BadgeInfo, Check, CircleGauge, Copy, Filter, Heart, Images, LayoutGrid, Minus, PackagePlus, Plus, Search, Shield, Sparkles, Swords, Terminal, Waypoints, Zap, X } from "lucide-react";
import LuckdrawPreview from "./LuckdrawPreview";
import LuckdrawSnapshot from "./LuckdrawSnapshot";

type WuwaCategory = "character" | "weapon" | "monster" | "echo";
type WuwaEntry = Record<string, unknown> & { id: string; name: string; icon?: string; rank?: string; element?: string; type?: string; _local?: { icon?: string; gallery?: string[]; luckdraw?: { skeleton: string; atlas: string } } };
type WuwaDetail = Record<string, unknown>;
type WuwaStat = { key: string; label: string; icon: typeof Heart; aliases: string[]; percent?: boolean };

const source = "https://static.nanoka.cc";
const languages: Record<string, string> = { en: "en", th: "en", zh: "zh", ja: "ja", ko: "ko" };
const statusRows: WuwaStat[] = [
    { key: "hp", label: "HP", icon: Heart, aliases: ["hp", "life", "maxHp", "max_hp", "Health"] },
    { key: "atk", label: "ATK", icon: Swords, aliases: ["atk", "attack", "Attack"] },
    { key: "def", label: "DEF", icon: Shield, aliases: ["def", "defence", "defense", "Defense"] },
    { key: "energyRegen", label: "Energy Regen", icon: CircleGauge, aliases: ["energyRegen", "energy_regen", "energyRecharge", "energy_recharge"], percent: true },
    { key: "critRate", label: "Crit. Rate", icon: Sparkles, aliases: ["critRate", "crit_rate", "criticalRate"], percent: true },
    { key: "critDmg", label: "Crit. DMG", icon: Zap, aliases: ["critDmg", "crit_dmg", "criticalDamage"], percent: true },
];
const menuItems = [
    { id: "overview", icon: "/wuwa/SP_FuncIconRole.webp", category: "character" as WuwaCategory },
    { id: "weapon", icon: "/wuwa/SP_FuncIconSynthesis.webp", category: "weapon" as WuwaCategory },
    { id: "skill", icon: "/wuwa/SP_FuncIconSkill.webp", category: "character" as WuwaCategory },
    { id: "chain", icon: "/wuwa/SP_FuncIconChain.webp", category: "character" as WuwaCategory },
    { id: "echo", icon: "/wuwa/SP_FuncIconExplore.webp", category: "echo" as WuwaCategory },
    { id: "monster", icon: "/wuwa/SP_FuncIconMonster.webp", category: "monster" as WuwaCategory },
    { id: "gallery", icon: "", category: "character" as WuwaCategory },
];

function textValue(value: unknown): string {
    if (typeof value === "string" || typeof value === "number") return String(value);
    return "";
}
function displayName(record: Record<string, unknown>) {
    return textValue(record.en) || textValue(record.name) || textValue(record.zh) || textValue(record.id) || "Unknown";
}
function rarity(record: Record<string, unknown>) {
    const raw = textValue(record.rarity || record.quality || record.rank);
    const match = raw.match(/[345]/);
    return match ? Number(match[0]) : 0;
}
function imageUrl(icon?: string) {
    if (!icon) return "";
    if (/^\/Game\/Aki\/UI\/UIResources\//i.test(icon)) return gameAssetUrl(icon);
    if (/^(https?:)?\/\//i.test(icon) || icon.startsWith("/wuwa/")) return icon;
    if (icon.startsWith("/")) return icon;
    return `${source}/assets/ww/${icon}`;
}
function gameAssetUrl(path?: string) {
    if (!path) return "";
    const clean = path.replace(/^\/Game\/Aki\/UI\/UIResources\//i, "UIResources/").replace(/^\/Game\/Aki\/UI\//i, "");
    if (!clean.startsWith("UIResources/")) return imageUrl(path);
    if (/\.(webp|png|jpe?g|avif)$/i.test(clean)) return `/wuwa/assets/${clean.split("/").map(encodeURIComponent).join("/")}`;
    const fileStart = clean.lastIndexOf("/") + 1;
    const dotIndex = clean.indexOf(".", fileStart);
    const asset = dotIndex >= 0 ? clean.slice(0, dotIndex) : clean;
    return `/wuwa/assets/${asset.split("/").map(encodeURIComponent).join("/")}.webp`;
}
function remoteGameAssetUrl(path?: string) {
    if (!path) return "";
    const clean = path.replace(/^\/Game\/Aki\/UI\/UIResources\//i, "UIResources/").replace(/^\/Game\/Aki\/UI\//i, "");
    if (!clean.startsWith("UIResources/")) return "";
    const fileStart = clean.lastIndexOf("/") + 1;
    const dotIndex = clean.indexOf(".", fileStart);
    const asset = dotIndex >= 0 ? clean.slice(0, dotIndex) : clean;
    return `${source}/assets/ww/${asset}.webp`;
}
function findArtwork(record: Record<string, unknown> | null | undefined): string {
    if (!record) return "";
    const keys = ["splash", "artwork", "portrait", "profile", "image", "icon"];
    for (const key of keys) {
        const value = record[key];
        if (typeof value === "string" && (/^(https?:)?\/\//i.test(value) || value.startsWith("/") || /\.(webp|png|jpe?g)$/i.test(value))) return imageUrl(value);
    }
    for (const value of Object.values(record)) {
        if (value && typeof value === "object" && !Array.isArray(value)) {
            const nested = findArtwork(value as Record<string, unknown>);
            if (nested) return nested;
        }
    }
    return "";
}
function characterIcon(item: WuwaEntry): string {
    const iconPath = item._local?.gallery?.find((path) => /IconRoleHead256/i.test(path));
    return iconPath || (item.icon ? imageUrl(item.icon) : "") || item._local?.icon || findArtwork(item);
}
function cleanMarkup(value: string) {
    return value.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\\n/g, "\n").trim();
}
function flattenTextValues(value: unknown): string[] {
    if (typeof value === "string" || typeof value === "number") return [String(value)];
    if (Array.isArray(value)) return value.flatMap((item) => flattenTextValues(item));
    if (value && typeof value === "object") return Object.values(value).flatMap((item) => flattenTextValues(item));
    return [];
}
function paramSets(value: unknown): string[][] {
    if (!Array.isArray(value)) return [];
    if (value.every((item) => typeof item === "string" || typeof item === "number")) return [flattenTextValues(value)];
    return value.map((item) => flattenTextValues(item)).filter((set) => set.length > 0);
}
function replaceParamPlaceholders(name: string, sets: string[][], level: number) {
    return name.replace(/\{(\d+)\}/g, (_match, rawIndex: string) => {
        const set = sets[Number(rawIndex)];
        if (!set?.length) return "";
        return set[Math.min(Math.max(level - 1, 0), set.length - 1)];
    });
}
function displayElement(value?: string) {
    const elements: Record<string, string> = { "1": "Glacio", "2": "Fusion", "3": "Electro", "4": "Aero", "5": "Spectro", "6": "Havoc" };
    return elements[value || ""] || value || "";
}
function elementIcon(value?: string) {
    const elements: Record<string, string> = { "1": "glacio", "2": "fusion", "3": "electro", "4": "aero", "5": "spectro", "6": "havoc" };
    const element = elements[value || ""];
    return element ? `/wuwa/assets/elements/element-${element}.webp` : "";
}
function statValue(detail: WuwaDetail | null, stat: WuwaStat, level = 90) {
    if (!detail) return "—";
    const levelStats = detail.stats && typeof detail.stats === "object" ? detail.stats as Record<string, unknown> : {};
    for (const phase of Object.values(levelStats)) {
        if (!phase || typeof phase !== "object") continue;
        const levelRow = (phase as Record<string, unknown>)[String(level)];
        if (levelRow && typeof levelRow === "object") {
            const record = levelRow as Record<string, unknown>;
            for (const alias of stat.aliases) if (typeof record[alias] === "number") return String(Math.round(record[alias] as number));
        }
    }
    for (const group of [detail.stats, detail.stat, detail.attributes, detail]) {
        if (!group || typeof group !== "object") continue;
        const record = group as Record<string, unknown>;
        for (const alias of stat.aliases) {
            const value = record[alias];
            if (typeof value === "number" || typeof value === "string") return `${value}${stat.percent && !String(value).includes("%") ? "%" : ""}`;
        }
    }
    const standardBase: Record<string, string> = { energyRegen: "100%", critRate: "5%", critDmg: "150%" };
    return standardBase[stat.key] || "—";
}

export default function WuwaToolsPage() {
    const [category, setCategory] = useState<WuwaCategory>("character");
    const [activeMenu, setActiveMenu] = useState("overview");
    const [version, setVersion] = useState("");
    const [items, setItems] = useState<WuwaEntry[]>([]);
    const [selectedId, setSelectedId] = useState("");
    const [detail, setDetail] = useState<WuwaDetail | null>(null);
    const [search, setSearch] = useState("");
    const [searchOpen, setSearchOpen] = useState(false);
    const [addItemOpen, setAddItemOpen] = useState(false);
    const [addKind, setAddKind] = useState<"normal" | "weapon" | "echo">("normal");
    const [addItemSearch, setAddItemSearch] = useState("");
    const [addItemId, setAddItemId] = useState("");
    const [addCount, setAddCount] = useState("1");
    const [addCatalog, setAddCatalog] = useState<WuwaEntry[]>([]);
    const [commandCopied, setCommandCopied] = useState(false);
    const [commandPanelOpen, setCommandPanelOpen] = useState(false);
    const [selectedCopyType, setSelectedCopyType] = useState<"id" | "command" | null>(null);
    const [level, setLevel] = useState(90);
    const [energy, setEnergy] = useState(100);
    const [selectedChainId, setSelectedChainId] = useState("");
    const [selectedGallerySrc, setSelectedGallerySrc] = useState("");
    const [galleryView, setGalleryView] = useState<"gallery" | "live2d" | "luckdraw">("gallery");
    const [luckdrawStill, setLuckdrawStill] = useState<{ id: string; src: string } | null>(null);
    const [unavailableGallerySrcs, setUnavailableGallerySrcs] = useState<string[]>([]);
    const [characterMenuOpen, setCharacterMenuOpen] = useState(false);
    const [characterElementFilter, setCharacterElementFilter] = useState("all");
    const [characterFilterOpen, setCharacterFilterOpen] = useState(false);
    const [characterSearch, setCharacterSearch] = useState("");
    const [weaponMenuOpen, setWeaponMenuOpen] = useState(false);
    const [weaponTypeFilter, setWeaponTypeFilter] = useState("all");
    const [weaponFilterOpen, setWeaponFilterOpen] = useState(false);
    const [weaponSearch, setWeaponSearch] = useState("");
    const [weaponCatalog, setWeaponCatalog] = useState<WuwaEntry[]>([]);
    const [selectedWeaponId, setSelectedWeaponId] = useState("");
    const [monsterDetail, setMonsterDetail] = useState<WuwaDetail | null>(null);
    const [monsterElementFilter, setMonsterElementFilter] = useState("all");
    const [monsterRankFilter, setMonsterRankFilter] = useState("all");
    const [monsterFilterOpen, setMonsterFilterOpen] = useState(false);
    const [monsterMenuOpen, setMonsterMenuOpen] = useState(false);
    const [monsterSearch, setMonsterSearch] = useState("");
    const [echoMenuOpen, setEchoMenuOpen] = useState(false);
    const [echoCostFilter, setEchoCostFilter] = useState("all");
    const [echoFilterOpen, setEchoFilterOpen] = useState(false);
    const [echoSearch, setEchoSearch] = useState("");
    const [echoDetailsOpen, setEchoDetailsOpen] = useState(false);
    const [echoSkillLevel, setEchoSkillLevel] = useState(5);
    const [echoCatalog, setEchoCatalog] = useState<WuwaEntry[]>([]);
    const [selectedEchoId, setSelectedEchoId] = useState("");
    const [editedStats, setEditedStats] = useState<Record<string, string>>({});
    const [activeDialog, setActiveDialog] = useState<"level" | "stats" | "energy" | "command" | null>(null);
    const [draftStat, setDraftStat] = useState("");
    const [activeStatKey, setActiveStatKey] = useState(statusRows[0].key);
    const [selectedSkillId, setSelectedSkillId] = useState("");
    const [skillLevels, setSkillLevels] = useState<Record<string, number>>({});
    const [skillTab, setSkillTab] = useState<"info" | "details">("info");
    const [skillView, setSkillView] = useState<"combat" | "forte">("combat");
    const [skillMenuOpen, setSkillMenuOpen] = useState(false);
    const [pendingCommand, setPendingCommand] = useState("");
    const [retry, setRetry] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const lang = languages[(navigator.language || "en").slice(0, 2)] || "en";

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true); setError(""); setDetail(null); setSelectedId("");
        void (async () => {
            try {
                let liveVersion = "";
                let raw: Record<string, Record<string, unknown>>;
                try {
                    const localManifest = await fetch("/wuwa/data/manifest.json", { signal: controller.signal }).then((r) => { if (!r.ok) throw new Error("local manifest"); return r.json(); });
                    liveVersion = localManifest.version;
                    raw = await fetch(`/wuwa/data/${category}.json`, { signal: controller.signal }).then((r) => { if (!r.ok) throw new Error("local catalog"); return r.json(); });
                } catch (localError) {
                    if (controller.signal.aborted) return;
                    if (localError instanceof Error && localError.message === "local catalog") throw new Error("catalog");
                    const upstream = await fetch(`${source}/manifest.json`, { signal: controller.signal }).then((r) => { if (!r.ok) throw new Error("manifest"); return r.json(); });
                    liveVersion = upstream.ww.live;
                    raw = await fetch(`${source}/ww/${liveVersion}/${category}.json`, { signal: controller.signal }).then((r) => { if (!r.ok) throw new Error("catalog"); return r.json(); });
                }
                const next = Object.entries(raw as Record<string, Record<string, unknown>>).map(([id, entry]) => ({ ...entry, id, name: displayName({ ...entry, id }), icon: textValue(entry.icon), rank: textValue(entry.rank || entry.rarity), element: textValue(entry.element || entry.damageType), type: textValue(entry.type || entry.weaponType) }));
                setVersion(liveVersion);
                setItems(next);
                setSelectedId(category === "weapon" && selectedWeaponId ? selectedWeaponId : category === "echo" && selectedEchoId ? selectedEchoId : next[0]?.id || "");
            } catch (e) {
                if (!controller.signal.aborted) setError(e instanceof Error && e.message === "catalog" ? "Nanoka catalog could not be loaded." : "Nanoka data is unavailable. Check the connection and retry.");
            } finally { if (!controller.signal.aborted) setLoading(false); }
        })();
        return () => controller.abort();
    }, [category, retry, selectedWeaponId, selectedEchoId]);

    const filtered = useMemo(() => items.filter((item) => `${item.name} ${item.id} ${item.element} ${item.type}`.toLowerCase().includes(search.toLowerCase())), [items, search]);
    const monsterMenuItems = useMemo(() => filtered.filter((item) =>
        `${item.name} ${item.id}`.toLowerCase().includes(monsterSearch.trim().toLowerCase())
        && (monsterElementFilter === "all" || item.element === monsterElementFilter)
        && (monsterRankFilter === "all" || item.rank === monsterRankFilter)
    ), [filtered, monsterElementFilter, monsterRankFilter, monsterSearch]);
    const hasMonsterFilters = monsterElementFilter !== "all" || monsterRankFilter !== "all" || Boolean(monsterSearch.trim());
    const selected = items.find((item) => item.id === selectedId) ?? filtered[0];
    useEffect(() => {
        if (!selected) { setDetail(null); return; }
        const controller = new AbortController(); setDetail(null);
        void fetch(`/wuwa/data/${category}/${lang}/${selected.id}.json`, { signal: controller.signal }).then(async (response) => {
            if (response.ok) return response.json();
            const remote = await fetch(`${source}/ww/${version}/${lang}/${category}/${selected.id}.json`, { signal: controller.signal });
            return remote.ok ? remote.json() : null;
        }).then(async (data) => {
            if (controller.signal.aborted) return;
            setDetail(data);
            setMonsterDetail(null);
            if (category === "monster" && data && typeof data === "object") {
                setMonsterDetail(data);
                return;
            }
            if (category === "echo" && data && typeof data.monster_info === "number") {
                const localMonster = await fetch(`/wuwa/data/monster/${lang}/${data.monster_info}.json`, { signal: controller.signal });
                if (localMonster.ok) {
                    const monster = await localMonster.json();
                    if (!controller.signal.aborted) setMonsterDetail(monster);
                    return;
                }
            }
        }).catch(() => {});
        return () => controller.abort();
    }, [category, lang, selected?.id, version]);

    useEffect(() => {
        setSelectedChainId("");
        setSelectedGallerySrc("");
        setUnavailableGallerySrcs([]);
    }, [selected?.id]);
    useEffect(() => {
        setSelectedCopyType(null);
        setCommandPanelOpen(false);
        setEchoDetailsOpen(false);
    }, [category, selected?.id]);

    useEffect(() => {
        if (!addItemOpen || addKind === "normal") { setAddCatalog([]); return; }
        const controller = new AbortController();
        void fetch(`/wuwa/data/${addKind}.json`, { signal: controller.signal }).then((response) => response.ok ? response.json() : {}).then((raw: Record<string, Record<string, unknown>>) => {
            if (controller.signal.aborted) return;
            setAddCatalog(Object.entries(raw).map(([id, entry]) => ({ ...entry, id, name: displayName({ ...entry, id }), icon: textValue(entry.icon), rank: textValue(entry.rank || entry.rarity), element: textValue(entry.element), type: textValue(entry.type || entry.weaponType) })));
        }).catch(() => setAddCatalog([]));
        return () => controller.abort();
    }, [addItemOpen, addKind]);

    useEffect(() => {
        const controller = new AbortController();
        void fetch("/wuwa/data/weapon.json", { signal: controller.signal }).then((response) => response.ok ? response.json() : {}).then((raw: Record<string, Record<string, unknown>>) => {
            if (controller.signal.aborted) return;
            setWeaponCatalog(Object.entries(raw).map(([id, entry]) => ({
                ...entry,
                id,
                name: textValue(entry.en) || textValue(entry.name) || id,
                icon: textValue(entry.icon),
                rank: textValue(entry.rank),
                type: textValue(entry.type),
                _local: entry._local as WuwaEntry["_local"],
            })));
        }).catch(() => setWeaponCatalog([]));
        return () => controller.abort();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        void fetch("/wuwa/data/echo.json", { signal: controller.signal }).then((response) => response.ok ? response.json() : {}).then((raw: Record<string, Record<string, unknown>>) => {
            if (controller.signal.aborted) return;
            setEchoCatalog(Object.entries(raw).map(([id, entry]) => ({
                ...entry,
                id,
                name: textValue(entry.en) || textValue(entry.name) || id,
                icon: textValue(entry.icon),
                rank: textValue(entry.rank),
                type: textValue(entry.type),
                _local: entry._local as WuwaEntry["_local"],
            })));
        }).catch(() => setEchoCatalog([]));
        return () => controller.abort();
    }, []);

    const currentName = textValue(detail?.name) || selected?.name || "Select an entry";
    const currentArtwork = selected?._local?.icon || findArtwork(detail) || findArtwork(selected) || selected?.icon;
    const currentIconIsLuckdraw = Boolean(selected && selected.id === luckdrawStill?.id);
    const currentIcon = currentIconIsLuckdraw ? luckdrawStill?.src : currentArtwork;
    const handleLuckdrawStill = useCallback((src: string) => {
        if (selected) setLuckdrawStill({ id: selected.id, src });
    }, [selected]);
    const characterGalleryItems = useMemo(() => {
        if (category !== "character") return [];
        const gallery: Array<{ label: string; src: string }> = [];
        const addImage = (value: unknown, label: string) => {
            const path = textValue(value);
            if (!path) return;
            const src = path.startsWith("/wuwa/assets/") || /^https?:\/\//i.test(path) ? path : gameAssetUrl(path);
            if (src && !gallery.some((item) => item.src === src)) gallery.push({ label, src });
        };
        addImage(detail?.background, "Gallery artwork");
        addImage(detail?.background_stand, textValue(detail?.live2d) ? "Live2D pose" : "Standing pose");
        const skins = detail?.skin && typeof detail.skin === "object" ? Object.values(detail.skin as Record<string, unknown>) : [];
        skins.forEach((value) => {
            if (!value || typeof value !== "object") return;
            const skin = value as Record<string, unknown>;
            const skinName = textValue(skin.title_name) || textValue(skin.name) || "Outfit";
            addImage(skin.background, `${skinName} · Artwork`);
            addImage(skin.portrait, `${skinName} · Outfit portrait`);
        });
        selected?._local?.gallery?.filter((path) => /(IconRolePile|IconRoleHead256|PixActivity|RoleHalfBody)/i.test(path)).forEach((path) => {
            const label = /IconRoleHead256/i.test(path) ? "Icon"
                : /PixActivity/i.test(path) ? "Character portrait"
                    : /RoleHalfBody/i.test(path) ? "Standing pose"
                        : "Gallery artwork";
            addImage(path, label);
        });
        return gallery;
    }, [category, detail, selected]);
    const availableGalleryItems = characterGalleryItems.filter((item) => !unavailableGallerySrcs.includes(item.src));
    const visibleGalleryItems = galleryView === "live2d"
        ? (() => {
            const poseImages = availableGalleryItems.filter((item) => /live2d|standing pose/i.test(item.label));
            if (poseImages.length) return poseImages;
            const fallback = availableGalleryItems.find((item) => /gallery artwork/i.test(item.label));
            return fallback ? [{ ...fallback, label: "Static character pose" }] : [];
        })()
        : galleryView === "gallery" ? availableGalleryItems : [];
    const selectedGalleryImage = galleryView === "luckdraw" ? undefined : visibleGalleryItems.find((item) => item.src === selectedGallerySrc) || visibleGalleryItems[0];
    const skillNodes = useMemo(() => {
        const raw = detail?.skill_trees;
        if (!raw || typeof raw !== "object") return [];
        return Object.entries(raw as Record<string, Record<string, unknown>>).map(([id, node]) => {
            const skill = node.skill && typeof node.skill === "object" ? node.skill as Record<string, unknown> : node;
            const levels = skill.level && typeof skill.level === "object" ? skill.level as Record<string, Record<string, unknown>> : {};
            const details = Object.entries(levels).map(([key, row]) => {
                const sets = paramSets(row.param);
                return { key, name: textValue(row.name) || `Detail ${key}`, sets, values: sets.flat().filter(Boolean) };
            }).filter((row) => row.sets.length > 0);
            const sourceIcon = textValue(skill.icon) || textValue(node.icon);
            return { id, nodeType: Number(node.node_type) || 0, coordinate: Number(node.coordinate) || 0, name: textValue(skill.name) || textValue(node.name) || `Skill ${id}`, desc: cleanMarkup(textValue(skill.desc) || textValue(skill.simple_desc) || textValue(node.desc)), icon: gameAssetUrl(sourceIcon), sourceIcon, type: textValue(skill.type) || textValue(node.type) || "Skill", params: flattenTextValues(skill.param).filter(Boolean), details };
        });
    }, [detail]);
    const combatSkills = useMemo(() => skillNodes.filter((skill) => skill.nodeType !== 4), [skillNodes]);
    const visibleSkills = skillView === "combat" ? combatSkills : skillNodes;
    const focusedSkill = visibleSkills.find((skill) => skill.id === selectedSkillId) || visibleSkills.find((skill) => skill.desc) || visibleSkills[0];
    const resonanceChains = useMemo(() => {
        const raw = detail?.chains;
        if (!raw || typeof raw !== "object") return [];
        return Object.entries(raw as Record<string, Record<string, unknown>>).map(([id, chain]) => {
            const sourceIcon = textValue(chain.icon);
            const params = flattenTextValues(chain.param).filter(Boolean);
            const desc = cleanMarkup(textValue(chain.desc)).replace(/\{(\d+)\}/g, (_match, rawIndex: string) => params[Number(rawIndex)] || "");
            return { id, name: textValue(chain.name) || `Resonance Chain ${id}`, desc, icon: gameAssetUrl(sourceIcon), sourceIcon };
        }).sort((a, b) => Number(a.id) - Number(b.id));
    }, [detail]);
    const selectedChain = resonanceChains.find((chain) => chain.id === selectedChainId);
    const selectedChainRank = selectedChain ? resonanceChains.findIndex((chain) => chain.id === selectedChain.id) + 1 : 0;
    const romanNumerals = ["I", "II", "III", "IV", "V", "VI"];
    const chainPositions = [
        { left: "70%", top: "15%" },
        { left: "65%", top: "35%" },
        { left: "55%", top: "55%" },
        { left: "35%", top: "75%" },
        { left: "5%", top: "85%" },
        { left: "-25%", top: "90%" },
    ];
    const addMatches = addCatalog.filter((item) => `${item.name} ${item.id}`.toLowerCase().includes(addItemSearch.toLowerCase())).slice(0, 30);
    const characterMenuItems = filtered.filter((item) =>
        `${item.name} ${item.id}`.toLowerCase().includes(characterSearch.trim().toLowerCase())
        && (characterElementFilter === "all" || item.element === characterElementFilter)
    );
    const hasCharacterFilters = characterElementFilter !== "all" || Boolean(characterSearch.trim());
    const weaponTypes = [
        { id: "1", name: "Broadblade", icon: "/wuwa/assets/UIResources/Common/Atlas/SkillIcon/SkillIconNor/SP_IconNorSword.webp" },
        { id: "2", name: "Sword", icon: "/wuwa/assets/UIResources/Common/Atlas/SkillIcon/SkillIconNor/SP_IconNorKnife.webp" },
        { id: "3", name: "Pistols", icon: "/wuwa/assets/UIResources/Common/Atlas/SkillIcon/SkillIconNor/SP_IconNorGun.webp" },
        { id: "4", name: "Gauntlets", icon: "/wuwa/assets/UIResources/Common/Atlas/SkillIcon/SkillIconNor/SP_IconNorFist.webp" },
        { id: "5", name: "Rectifier", icon: "/wuwa/assets/UIResources/Common/Atlas/SkillIcon/SkillIconNor/SP_IconNorMagic.webp" },
    ];
    const weaponMenuItems = weaponCatalog.filter((item) =>
        `${item.name} ${item.id}`.toLowerCase().includes(weaponSearch.trim().toLowerCase())
        && (weaponTypeFilter === "all" || item.type === weaponTypeFilter)
    );
    const hasWeaponFilters = weaponTypeFilter !== "all" || Boolean(weaponSearch.trim());
    const weaponDisplayItem = weaponCatalog.find((item) => item.id === (selectedWeaponId || selectedId));
    const weaponDisplayIcon = weaponDisplayItem?._local?.icon || (weaponDisplayItem?.icon ? imageUrl(weaponDisplayItem.icon) : "") || (selected?._local?.icon || findArtwork(detail) || findArtwork(selected) || selected?.icon);
    const echoCost = (item: WuwaEntry) => {
        const intensity = Number(textValue(item.intensity));
        if (intensity <= 0) return 1;
        if (intensity === 1) return 3;
        return 4;
    };
    const echoMenuItems = echoCatalog.filter((item) =>
        `${item.name} ${item.id}`.toLowerCase().includes(echoSearch.trim().toLowerCase())
        && (echoCostFilter === "all" || echoCost(item) === Number(echoCostFilter))
    );
    const hasEchoFilters = echoCostFilter !== "all" || Boolean(echoSearch.trim());
    const echoDisplayItem = echoCatalog.find((item) => item.id === (selectedEchoId || selectedId));
    const echoDisplayIcon = echoDisplayItem?._local?.icon || (echoDisplayItem?.icon ? imageUrl(echoDisplayItem.icon) : "") || (selected?._local?.icon || findArtwork(detail) || findArtwork(selected) || selected?.icon);
    const weaponDetailStats = useMemo(() => {
        if (category !== "weapon" || !detail?.stats || typeof detail.stats !== "object") return [];
        for (const phase of Object.values(detail.stats as Record<string, Record<string, unknown>>)) {
            const levelRow = phase?.[String(Math.min(level, 90))];
            if (Array.isArray(levelRow)) return levelRow as Array<{ name?: string; value?: number; is_ratio?: boolean; is_percent?: boolean }>;
        }
        return [];
    }, [category, detail, level]);
    const weaponEffect = useMemo(() => {
        if (category !== "weapon") return "";
        const effect = textValue(detail?.effect);
        const params = Array.isArray(detail?.param) ? detail.param as unknown[][] : [];
        return effect.replace(/\{(\d+)\}/g, (_match, rawIndex: string) => {
            const set = params[Number(rawIndex)];
            return Array.isArray(set) ? String(set[Math.min(0, set.length - 1)] ?? "") : "";
        });
    }, [category, detail]);
    const echoSkillData = detail?.skill && typeof detail.skill === "object" ? detail.skill as Record<string, unknown> : {};
    const echoSkillParamSets = Array.isArray(echoSkillData.param) ? echoSkillData.param : [];
    const echoSkillParams = flattenTextValues(echoSkillParamSets[Math.min(echoSkillLevel - 1, Math.max(0, echoSkillParamSets.length - 1))]);
    const echoSkillDesc = cleanMarkup(textValue(echoSkillData.desc)).replace(/\{(\d+)\}/g, (_match, rawIndex: string) => echoSkillParams[Number(rawIndex)] || "");
    const echoEffectGroups = detail?.group && typeof detail.group === "object"
        ? Object.values(detail.group as Record<string, unknown>).map((value, index) => {
            const group = value && typeof value === "object" ? value as Record<string, unknown> : {};
            const sets = group.set && typeof group.set === "object" ? group.set as Record<string, unknown> : {};
            const bonuses = Object.entries(sets).map(([pieceCount, rawBonus]) => {
                const bonus = rawBonus && typeof rawBonus === "object" ? rawBonus as Record<string, unknown> : {};
                const params = flattenTextValues(bonus.param);
                return {
                    pieceCount,
                    description: cleanMarkup(textValue(bonus.desc)).replace(/\{(\d+)\}/g, (_match, rawIndex: string) => params[Number(rawIndex)] || ""),
                };
            }).filter((bonus) => bonus.description);
            return { id: textValue(group.id) || String(index), name: textValue(group.name), bonuses };
        }).filter((group) => group.bonuses.length > 0)
        : [];
    const echoDamageRows = echoSkillData.damage && typeof echoSkillData.damage === "object"
        ? Object.entries(echoSkillData.damage as Record<string, unknown>).map(([id, value]) => ({
            id,
            data: value && typeof value === "object" ? value as Record<string, unknown> : {},
        }))
        : [];
    const monsterStats = monsterDetail?.stats && typeof monsterDetail.stats === "object"
        ? (() => {
            const statsByLevel = monsterDetail.stats as Record<string, Record<string, unknown>>;
            return statsByLevel["120"] || statsByLevel["90"] || statsByLevel[String(Object.keys(statsByLevel).sort((a, b) => Number(b) - Number(a))[0])];
        })()
        : null;
    const monsterBaseStats = monsterDetail?.base_stats && typeof monsterDetail.base_stats === "object" ? monsterDetail.base_stats as Record<string, unknown> : {};
    const monsterResistanceRows = [
        { label: "Physical", value: monsterBaseStats.damage_resistance_phys },
        { label: "Glacio", value: monsterBaseStats.damage_resistance_element1 },
        { label: "Fusion", value: monsterBaseStats.damage_resistance_element2 },
        { label: "Electro", value: monsterBaseStats.damage_resistance_element3 },
        { label: "Aero", value: monsterBaseStats.damage_resistance_element4 },
        { label: "Spectro", value: monsterBaseStats.damage_resistance_element5 },
        { label: "Havoc", value: monsterBaseStats.damage_resistance_element6 },
    ];
    const monsterStatsPanel = monsterDetail && <aside className="absolute right-0 top-[13vh] z-20 max-h-[74vh] w-[min(28vw,320px)] overflow-y-auto rounded-r-xl border-l-2 border-[#e8dc9f] bg-[#06101bcc] p-4 shadow-xl backdrop-blur-[2px] overscroll-contain">
        <div className="text-sm font-bold">Base Stats</div>
        {monsterStats && <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
            {[["Life", "life"], ["ATK", "atk"], ["DEF", "def"]].map(([label, key]) => <div key={key} className="rounded border border-white/10 bg-black/20 p-2"><div className="text-white/60">{label}</div><div className="mt-1 font-semibold tabular-nums">{typeof monsterStats[key] === "number" ? monsterStats[key].toLocaleString(undefined, { maximumFractionDigits: 0 }) : "—"}</div></div>)}
        </div>}
        {textValue(monsterDetail.desc) && <div className="mt-4"><div className="text-sm font-bold">Description</div><p className="mt-2 whitespace-pre-line text-xs leading-5 text-slate-100/80">{cleanMarkup(textValue(monsterDetail.desc))}</p></div>}
        <div className="mt-4 text-sm font-bold">Elemental DMG RES</div>
        <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            {monsterResistanceRows.map((row) => <div key={row.label} className="flex justify-between gap-3"><span className="text-white/70">{row.label}</span><span className="font-semibold tabular-nums">{typeof row.value === "number" ? `${(row.value / 100).toFixed(1).replace(".0", "")}%` : "—"}</span></div>)}
        </div>
    </aside>;
    const command = addKind === "normal" ? `/give ${addItemId || "<item_id>"} ${addCount || "1"}` : `/${addKind} ${addItemId || `<${addKind}_id>`}`;
    const selectedCommand = selected
        ? category === "character" ? `/preset role ${selected.id}`
            : category === "weapon" ? `/weapon ${selected.id}`
                : category === "echo" ? `/echo ${selected.id}`
                    : `/spawn ${selected.id}`
        : "";
    const chooseAddItem = (item: WuwaEntry) => { setAddItemId(item.id); setAddItemSearch(item.name); };
    const copyCommand = (value: string) => { setPendingCommand(value); void navigator.clipboard.writeText(value).then(() => { setCommandCopied(true); setTimeout(() => setCommandCopied(false), 1800); }); };
    const copySelectedValue = (type: "id" | "command", value: string) => {
        void navigator.clipboard.writeText(value).then(() => {
            setSelectedCopyType(type);
            setTimeout(() => setSelectedCopyType(null), 1800);
        });
    };
    const openStatEditor = (key: string) => { setActiveStatKey(key); setDraftStat(editedStats[key] ?? statValue(detail, statusRows.find((row) => row.key === key) || statusRows[0], level)); setActiveDialog("stats"); };
    const applyLevel = (value: number) => { setLevel(Math.max(1, Math.min(90, value))); };
    const displayedStat = (stat: WuwaStat) => editedStats[stat.key] || statValue(detail, stat, level);

    return <main className="fixed inset-0 z-0 ml-[76px] overflow-hidden bg-[#101b2a] text-white">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_53%_78%,rgba(171,218,226,.85),transparent_33%),radial-gradient(ellipse_at_52%_35%,rgba(46,91,139,.55),transparent_47%),linear-gradient(180deg,#101521,#17253a_52%,#90b7c5)]" />
        <div className="absolute inset-0 opacity-35 [background-image:radial-gradient(1px_1px_at_18%_21%,white_98%,transparent),radial-gradient(1px_1px_at_72%_17%,white_98%,transparent),radial-gradient(1px_1px_at_83%_39%,white_98%,transparent),radial-gradient(1px_1px_at_45%_31%,white_98%,transparent)]" />
        <div className="absolute right-[118px] top-4 z-20 rounded-full border border-white/15 bg-black/30 px-3 py-1 text-[10px] font-semibold tracking-wider text-white/60 sm:right-[138px]">WUWA · {version || "4.0"}</div>
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(3,8,15,.38),transparent_27%,transparent_80%,rgba(3,8,15,.28)),linear-gradient(0deg,rgba(3,8,15,.18),transparent_48%,rgba(3,8,15,.18))]" />
        <nav aria-label="Character sections" className="absolute inset-y-0 left-0 z-20 flex w-[68px] flex-col items-center gap-3 border-r border-white/10 bg-[#07101acc] px-2 py-5 backdrop-blur-md sm:w-[78px] sm:gap-4">
            {menuItems.map((item) => <button key={item.id} title={item.id} aria-label={item.id} aria-pressed={activeMenu === item.id} onClick={() => { setActiveMenu(item.id); setCategory(item.category); setSearch(""); setSearchOpen(false); if (item.id === "skill") { setSkillMenuOpen(false); setSelectedSkillId(""); } }} className={`grid size-11 shrink-0 place-items-center rounded-full border transition sm:size-12 ${activeMenu === item.id ? "border-[#e6d68d] bg-[#e6d68d]/15 shadow-[0_0_20px_rgba(230,214,141,.2)]" : "border-transparent opacity-65 hover:border-white/20 hover:opacity-100"}`}>
                {item.id === "gallery" ? <Images size={21}/> : <img src={item.icon} alt="" className="size-8 object-contain" />}
            </button>)}
            <button title="Search" aria-label="Search" onClick={() => setSearchOpen((open) => !open)} className="mt-auto grid size-10 place-items-center rounded-full border border-white/10 bg-white/5 text-white/70 hover:text-white"><Search size={19}/></button>
        </nav>
        {searchOpen && <div className="absolute left-[82px] top-5 z-30 flex w-64 items-center gap-2 rounded-lg border border-white/20 bg-[#07101a]/90 px-3 py-2 shadow-xl backdrop-blur sm:left-[94px]"><Search size={15}/><input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="" className="min-w-0 flex-1 bg-transparent text-sm outline-none"/><button aria-label="Close search" onClick={() => { setSearchOpen(false); setSearch(""); }}><X size={15}/></button></div>}
        <div className={`absolute inset-y-0 left-[68px] z-10 sm:left-[78px] ${category === "monster" ? "right-[168px] sm:right-[212px]" : "right-[92px] sm:right-[112px]"}`}>
            {selected && <>
                {category === "echo" && echoDisplayIcon && <img src={echoDisplayIcon} alt={echoDisplayItem?.name || currentName} className={`pointer-events-none absolute top-1/2 z-[1] -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-[0_18px_50px_rgba(0,0,0,.35)] ${echoDetailsOpen ? "left-[32%] max-h-[72vh] max-w-[38%]" : "left-[53%] max-h-[88vh] max-w-[58%]"}`} onError={(event) => { event.currentTarget.style.display = "none"; }}/>}
                {category === "weapon" && weaponDisplayIcon && <img src={weaponDisplayIcon} alt={weaponDisplayItem?.name || currentName} className="pointer-events-none absolute left-[56%] top-1/2 z-0 max-h-[96vh] max-w-[74%] -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-[0_18px_50px_rgba(0,0,0,.35)]" onError={(event) => { event.currentTarget.style.display = "none"; }}/>}
                {category === "echo" ? <section className="absolute inset-0 z-10 py-[13vh]">
                    <div className="w-[min(34vw,370px)] shrink-0 self-start rounded-r-xl border-l-2 border-[#e8dc9f] bg-[#06101bc9] p-5 shadow-xl backdrop-blur-[2px]">
                        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{String(textValue(detail?.name) || echoDisplayItem?.name || currentName)}</h1>
                        <div className="mt-3 h-[3px] bg-gradient-to-r from-[#f5e9b3] to-white/20" />
                        <div className="mt-3 flex items-center justify-between text-sm"><span className="font-semibold text-white/70">Echo Cost</span><span className="rounded-full border border-[#f2df9b]/50 px-2.5 py-1 font-bold text-[#f2df9b]">{echoDisplayItem ? echoCost(echoDisplayItem) : "—"}</span></div>
                        {echoDisplayItem && <div className="mt-3 border-t border-white/10 pt-3 font-mono text-[10px] text-white/55">ID {echoDisplayItem.id}</div>}
                    </div>
                    {echoDetailsOpen && <aside aria-label="Echo details" className="absolute right-0 top-[6vh] z-20 max-h-[88vh] w-[min(38vw,460px)] overflow-y-auto rounded-l-xl border-l-2 border-[#e8dc9f] bg-[#06101be8] p-4 shadow-xl backdrop-blur-md overscroll-contain">
                        <header className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
                            <h2 className="text-sm font-bold text-white/85">Echo Details</h2>
                            <button aria-label="Close Echo details" onClick={() => setEchoDetailsOpen(false)} className="grid size-7 place-items-center rounded-full border border-white/15 text-white/65 hover:text-white"><X size={15}/></button>
                        </header>
                        {echoSkillDesc && <section>
                            <div className="flex items-center justify-between"><h2 className="text-sm font-bold text-[#f2df9b]">Echo Skill</h2><span className="text-xs font-semibold text-white/65">{echoSkillLevel}★</span></div>
                            <input aria-label="Echo skill level" type="range" min="1" max="5" value={echoSkillLevel} onChange={(event) => setEchoSkillLevel(Number(event.target.value))} className="mt-2 h-1.5 w-full cursor-pointer accent-[#c49bff]"/>
                            <div className="mt-1 flex justify-between text-[9px] text-white/45"><span>1★</span><span>2★</span><span>3★</span><span>4★</span><span>5★</span></div>
                            <p className="mt-3 whitespace-pre-line text-xs leading-5 text-slate-100/85">{echoSkillDesc}</p>
                        </section>}
                        {echoEffectGroups.length > 0 && <section className="mt-5 border-t border-white/10 pt-4">
                            <h2 className="mb-3 text-[10px] font-semibold uppercase tracking-[.18em] text-[#c49bff]">Effects</h2>
                            {echoEffectGroups.map((group) => <div key={group.id} className="mb-3 last:mb-0">
                                <div className="mb-2 text-xs font-bold text-white/85">{group.name}</div>
                                <div className="space-y-2">{group.bonuses.map((bonus) => <div key={bonus.pieceCount} className="grid grid-cols-[40px_1fr] gap-2 text-[10px] leading-4">
                                    <span className="font-semibold text-[#c49bff]">{bonus.pieceCount}-Pc</span>
                                    <span className="text-slate-100/80">{bonus.description}</span>
                                </div>)}</div>
                            </div>)}
                        </section>}
                        {echoDamageRows.length > 0 && <section className="mt-5 border-t border-white/10 pt-4">
                            <h2 className="mb-3 text-sm font-bold">Damage Data</h2>
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[520px] border-collapse text-left text-[9px]">
                                    <thead><tr className="border-b border-white/15 text-white/60"><th className="px-1.5 py-2">#</th><th className="px-1.5 py-2">Element</th><th className="px-1.5 py-2">Property</th><th className="px-1.5 py-2">Rate</th><th className="px-1.5 py-2">Energy</th><th className="px-1.5 py-2">Element Power</th><th className="px-1.5 py-2">Hardness</th><th className="px-1.5 py-2">Tough</th></tr></thead>
                                    <tbody>{echoDamageRows.map((row, index) => {
                                        const rateLv = row.data.rate_lv;
                                        const rate = Array.isArray(rateLv) ? rateLv[Math.min(echoSkillLevel - 1, rateLv.length - 1)] : rateLv;
                                        const element = Number(row.data.element);
                                        const formatScaled = (value: unknown, scale: number) => {
                                            const number = Number(value);
                                            return Number.isFinite(number) ? Number((number / scale).toFixed(4)).toString() : "—";
                                        };
                                        return <tr key={row.id} className="border-b border-white/5 text-white/80">
                                            <td className="px-1.5 py-2">{index + 1}</td>
                                            <td className="px-1.5 py-2">{element === 0 ? "Physical" : displayElement(String(element))}</td>
                                            <td className="px-1.5 py-2">{textValue(row.data.related_property) || "—"}</td>
                                            <td className="px-1.5 py-2">{formatScaled(rate, 100)}%</td>
                                            <td className="px-1.5 py-2">{formatScaled(row.data.energy, 100)}</td>
                                            <td className="px-1.5 py-2">{textValue(row.data.element_power) || "0"}</td>
                                            <td className="px-1.5 py-2">{formatScaled(row.data.hardness_lv, 10000)}</td>
                                            <td className="px-1.5 py-2">{formatScaled(row.data.tough_lv, 10000)}</td>
                                        </tr>;
                                    })}</tbody>
                                </table>
                            </div>
                        </section>}
                        {!echoSkillDesc && echoEffectGroups.length === 0 && echoDamageRows.length === 0 && <p className="text-xs text-white/55">No Echo skill or effect data available.</p>}
                    </aside>}
                </section> : category === "weapon" ? <section className="absolute left-5 top-[15%] z-10 w-[min(34vw,370px)] rounded-r-xl border-l-2 border-[#e8dc9f] bg-[#06101bc9] p-4 shadow-xl backdrop-blur-[2px] sm:left-8 sm:p-6">
                    <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{textValue(detail?.name) || currentName}</h1>
                    <div className="mt-3 h-[3px] bg-gradient-to-r from-[#f5e9b3] to-white/20" />
                    <div className="mt-3 flex items-center justify-between"><div className="flex items-baseline gap-1 text-lg font-semibold"><span>Lv. {level}</span><span className="text-white/45">/ 90</span></div><button onClick={() => setActiveDialog("level")} className="rounded-full border border-[#f2df9b]/40 px-2.5 py-1 text-[11px] font-semibold text-[#f2df9b]">ปรับ Lv.</button></div>
                    {rarity(selected) > 0 && <div className="my-2 text-xl tracking-[-.08em] text-[#f5e9b3]">{"★".repeat(Math.min(rarity(selected), 5))}</div>}
                    <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
                        {weaponDetailStats.map((stat, index) => {
                            const displayValue = typeof stat.value === "number"
                                ? stat.is_percent
                                    ? Number((stat.value / 100).toFixed(1)).toString()
                                    : stat.is_ratio
                                        ? Number((stat.value * 100).toFixed(1)).toString()
                                    : Math.round(stat.value).toString()
                                : "";
                            const showPercent = stat.is_percent || stat.is_ratio;
                            return <div key={`${stat.name}-${index}`} className="flex items-center justify-between text-sm"><span className="font-semibold text-white/70">{stat.name}</span><span className="font-semibold tabular-nums">{displayValue ? `${displayValue}${showPercent ? "%" : ""}` : "—"}</span></div>;
                        })}
                    </div>
                    <div className="mt-4 border-t border-white/10 pt-3">
                        <div className="text-sm font-bold text-[#f2df9b]">{textValue(detail?.effect_name) || "Weapon Effect"}</div>
                        <p className="mt-2 whitespace-pre-line text-xs leading-5 text-slate-100/85">{cleanMarkup(weaponEffect) || textValue(detail?.desc)}</p>
                    </div>
                </section> : activeMenu === "chain" ? <section className="absolute inset-0 overflow-hidden">
                    <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(3,8,15,.38),transparent_38%,rgba(3,8,15,.12))]" />
                    {currentIcon && <img src={currentIcon} alt={currentName} className="pointer-events-none absolute left-[54%] top-[52%] z-[1] max-h-[94vh] max-w-[70%] -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-[0_18px_50px_rgba(0,0,0,.42)]" onError={(event) => { event.currentTarget.style.display = "none"; }} />}
                    {selectedChain && <aside className="absolute left-4 top-[13%] z-30 max-h-[78vh] w-[min(34vw,390px)] overflow-y-auto rounded-r-xl border-l-2 border-[#e8dc9f] bg-[#07101add] p-5 shadow-2xl backdrop-blur-md overscroll-contain">
                        <button aria-label="Close chain details" onClick={() => setSelectedChainId("")} className="absolute right-3 top-3 grid size-8 place-items-center rounded-full border border-white/15 text-white/70 hover:text-white"><X size={16}/></button>
                        <div className="text-2xl font-semibold text-white/90">{romanNumerals[Math.max(0, resonanceChains.findIndex((chain) => chain.id === selectedChain.id))] || selectedChain.id}</div>
                        <h1 className="mt-2 pr-8 text-xl font-bold">{selectedChain.name}</h1>
                        <p className="mt-5 whitespace-pre-line text-sm leading-6 text-slate-100/85">{selectedChain.desc}</p>
                    </aside>}
                            <div className="absolute right-[2%] top-[10%] z-10 h-[78%] w-[38%]">
                        {resonanceChains.map((chain, index) => {
                            const position = chainPositions[index];
                            if (!position) return null;
                            return <button key={chain.id} aria-label={chain.name} title={chain.name} onClick={() => setSelectedChainId(chain.id)} style={{ left: position.left, top: position.top }} className={`absolute z-20 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 bg-[#eef3f1]/95 shadow-[0_0_18px_rgba(255,255,255,.28)] transition ${selectedChainId === chain.id ? "border-[#f2df9b] ring-4 ring-[#ead98b]/25" : "border-white/80 hover:border-[#f2df9b]"}`}>
                                <img src={chain.icon || "/wuwa/SP_FuncIconChain.webp"} alt="" className="size-9 object-contain" style={{ filter: "brightness(0) saturate(100%)" }} onError={(event) => { const remote = remoteGameAssetUrl(chain.sourceIcon); if (remote && event.currentTarget.src !== remote) event.currentTarget.src = remote; else event.currentTarget.src = "/wuwa/SP_FuncIconChain.webp"; }}/>
                                <span className="absolute top-[58px] rounded bg-[#12212bba] px-1.5 text-[10px] font-bold text-white">{romanNumerals[index] || chain.id}</span>
                            </button>;
                        })}
                    </div>
                    {!resonanceChains.length && <p className="absolute inset-0 grid place-items-center text-sm text-white/55">No Resonance Chain data for this Resonator.</p>}
                </section> : activeMenu === "gallery" ? <section className="absolute inset-0 z-10 flex min-h-0 gap-4 p-4 sm:gap-6 sm:p-6">
                    <div className="flex min-w-0 flex-1 flex-col items-center justify-center">
                        <div className="mb-3 w-full truncate text-center text-lg font-bold text-white/85">{currentName}</div>
                        {galleryView === "luckdraw" ? selected?._local?.luckdraw
                            ? <LuckdrawPreview key={selected.id} model={selected._local.luckdraw} name={currentName}/>
                            : <p className="text-center text-sm text-white/50">No Luckdraw Spine model is available for this character.</p>
                            : selectedGalleryImage ? <>
                            <img src={selectedGalleryImage.src} alt={selectedGalleryImage.label} className="max-h-[76vh] max-w-full object-contain drop-shadow-[0_18px_50px_rgba(0,0,0,.4)]" onError={() => setUnavailableGallerySrcs((previous) => previous.includes(selectedGalleryImage.src) ? previous : [...previous, selectedGalleryImage.src])}/>
                            <div className="mt-2 text-xs font-semibold text-white/60">{selectedGalleryImage.label}</div>
                        </> : <p className="text-center text-sm text-white/50">No character artwork is available locally.</p>}
                    </div>
                    <aside className="flex w-[min(28vw,300px)] shrink-0 flex-col overflow-y-auto rounded-xl border border-white/15 bg-[#06101bd9] p-3 shadow-xl backdrop-blur-md">
                        <div className="mb-3 grid grid-cols-3 gap-1 rounded-lg bg-black/25 p-1">
                            {([{ id: "gallery", label: "Gallery" }, { id: "live2d", label: "Live2D" }, { id: "luckdraw", label: "Luckdraw" }] as const).map((tab) => <button key={tab.id} aria-pressed={galleryView === tab.id} onClick={() => setGalleryView(tab.id)} className={`rounded-md px-1 py-2 text-[9px] font-semibold transition ${galleryView === tab.id ? "bg-[#f2df9b]/20 text-[#f8edb7]" : "text-white/55 hover:text-white"}`}>{tab.label}</button>)}
                        </div>
                        <p className="mb-3 text-[10px] leading-4 text-white/45">{galleryView === "live2d" ? "Static poses only; animation data is not included." : galleryView === "luckdraw" ? "Rendered from the character's local Spine model." : "Artwork, outfits, and character icons."}</p>
                        {galleryView === "luckdraw" ? selected?._local?.luckdraw
                            ? <div className="rounded-lg border border-white/10 bg-black/20 p-3 text-xs text-white/65">Luckdraw model ready</div>
                            : <p className="rounded-lg border border-white/10 bg-black/20 p-3 text-xs text-white/50">No Luckdraw model is available in the local data.</p>
                            : visibleGalleryItems.length ? <div className="grid grid-cols-2 gap-2">
                            {visibleGalleryItems.map((image) => <button key={image.src} aria-label={image.label} aria-pressed={selectedGalleryImage?.src === image.src} onClick={() => setSelectedGallerySrc(image.src)} className={`overflow-hidden rounded-lg border bg-black/25 text-left transition ${selectedGalleryImage?.src === image.src ? "border-[#f2df9b] shadow-[0_0_12px_rgba(242,223,155,.25)]" : "border-white/10 hover:border-white/40"}`}>
                                <span className="grid aspect-square place-items-center p-1"><img src={image.src} alt="" loading="lazy" className="max-h-full max-w-full object-contain" onError={() => setUnavailableGallerySrcs((previous) => previous.includes(image.src) ? previous : [...previous, image.src])}/></span>
                                <span className="block truncate border-t border-white/10 px-2 py-1.5 text-[9px] text-white/65">{image.label}</span>
                            </button>)}
                        </div> : <p className="rounded-lg border border-white/10 bg-black/20 p-3 text-xs text-white/50">No images are available for this section in the local character data.</p>}
                    </aside>
                </section> : category === "monster" ? <section className="absolute inset-0 z-10 overflow-hidden">
                    {currentIcon && <img src={currentIcon} alt={currentName} className="pointer-events-none absolute left-[52%] top-[52%] z-[1] max-h-[86vh] max-w-[58%] -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-[0_18px_50px_rgba(0,0,0,.42)]" onError={(event) => { event.currentTarget.style.display = "none"; }}/>}
                    <div className="absolute left-4 top-[13vh] z-10 w-[min(27vw,290px)] rounded-r-xl border-l-2 border-[#e8dc9f] bg-[#06101bcc] p-4 shadow-xl backdrop-blur-[2px]">
                        <h1 className="text-xl font-bold">{currentName}</h1>
                        <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 text-xs">
                            <span className="font-mono text-[#f2df9b]">ID {selected.id}</span>
                            {selected.rank && <span className="text-white/65">Rank {selected.rank}</span>}
                        </div>
                        {selected.element && <div className="mt-2 text-xs text-white/65">{selected.element === "0" ? "No Element" : displayElement(selected.element)}</div>}
                    </div>
                    {monsterStatsPanel}
                </section> : activeMenu !== "skill" ? <section className="absolute left-5 top-[5%] z-10 w-[min(34vw,370px)] rounded-r-xl border-l-2 border-[#e8dc9f] bg-[#06101bc9] p-4 shadow-xl backdrop-blur-[2px] sm:left-8 sm:p-6">
                    {selected.element && <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-200">{elementIcon(selected.element) && <img src={elementIcon(selected.element)} alt="" className="size-7 object-contain"/>}{displayElement(selected.element)}</div>}
                    <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{currentName}</h1>
                    <div className="mt-3 h-[3px] bg-gradient-to-r from-[#f5e9b3] to-white/20" />
                    <div className="mt-3 flex items-center justify-between"><div className="flex items-baseline gap-1 text-lg font-semibold"><span>Lv. {level}</span><span className="text-white/45">/ 90</span></div><div className="flex items-center gap-1"><button aria-label="Decrease level" onClick={() => applyLevel(level - 1)} className="grid size-7 place-items-center rounded-full border border-white/15 bg-black/30 hover:border-[#f2df9b]"><Minus size={14}/></button><button aria-label="Increase level" onClick={() => applyLevel(level + 1)} className="grid size-7 place-items-center rounded-full border border-white/15 bg-black/30 hover:border-[#f2df9b]"><Plus size={14}/></button><button onClick={() => setActiveDialog("level")} className="ml-1 rounded-full border border-[#f2df9b]/40 px-2.5 py-1 text-[11px] font-semibold text-[#f2df9b]">ปรับ Lv.</button></div></div>
                    {rarity(selected) > 0 && <div className="my-2 text-xl tracking-[-.08em] text-[#f5e9b3]">{"★".repeat(Math.min(rarity(selected), 5))}</div>}
                    <div className="mt-3 space-y-2.5 border-t border-white/10 pt-3">{statusRows.map((stat) => { const Icon = stat.icon; return <button key={stat.key} onClick={() => openStatEditor(stat.key)} className="grid w-full grid-cols-[26px_1fr_auto] items-center gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-white/10"><Icon size={20} strokeWidth={2.4} className="text-slate-100/90"/><span className="font-semibold text-white/75">{stat.label}</span><span className="min-w-12 text-right font-semibold tabular-nums">{displayedStat(stat)}</span></button>; })}</div>
                    <div className="mt-3 border-t border-white/10 pt-3">
                        <div className="mb-1 flex items-center justify-between text-xs font-semibold"><span className="flex items-center gap-2 text-white/75"><Zap size={15} className="text-[#e6d68d]"/>Resonance Energy <span className="text-[9px] font-normal text-white/40">Preview</span></span><span>{energy}%</span></div>
                        <input aria-label="Resonance Energy preview" type="range" min="0" max="100" value={energy} onChange={(event) => setEnergy(Number(event.target.value))} className="h-1.5 w-full cursor-pointer accent-[#e6d68d]"/>
                        <p className="mt-2 text-[9px] leading-4 text-white/40">ตัวเลื่อนเป็น Preview เท่านั้น ใช้เมนูลอย Commands เพื่อดูและคัดลอก /energy</p>
                    </div>
                </section> : <section className="absolute inset-0 overflow-hidden">
                    {skillMenuOpen && <div className="absolute inset-y-0 left-0 z-10 w-[min(32vw,385px)] overflow-y-auto border-r border-white/10 bg-[#07111bd9] px-5 pb-8 pt-[13vh] shadow-[20px_0_70px_rgba(0,0,0,.22)] backdrop-blur-sm sm:px-7">
                        <button aria-label="Close skill menu" onClick={() => { setSkillMenuOpen(false); setSelectedSkillId(""); }} className="absolute right-3 top-3 grid size-8 place-items-center rounded-full border border-white/15 bg-black/25 text-white/70 hover:text-white"><X size={16}/></button>
                        <div className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-black/25 p-1">
                            <button onClick={() => setSkillView("combat")} className={`rounded-full px-3 py-2 text-xs font-bold ${skillView === "combat" ? "bg-[#e6d68d] text-[#15202a]" : "text-white/60"}`}>Combat Skills</button>
                            <button onClick={() => setSkillView("forte")} className={`rounded-full px-3 py-2 text-xs font-bold ${skillView === "forte" ? "bg-[#e6d68d] text-[#15202a]" : "text-white/60"}`}>Forte Circuit</button>
                        </div>
                        <div className="mb-4 flex items-center gap-3">{focusedSkill?.icon && <img src={focusedSkill.icon} alt="" className="size-12 rounded-full border border-white/20 bg-black/30 object-contain p-1" onError={(event) => { const remote = remoteGameAssetUrl(focusedSkill.sourceIcon); if (remote && event.currentTarget.src !== remote) event.currentTarget.src = remote; else event.currentTarget.src = "/wuwa/SP_FuncIconSkill.webp"; }}/>}<div className="min-w-0"><div className="text-xs font-semibold uppercase tracking-[.18em] text-[#f2df9b]">{focusedSkill?.type || "Forte Circuit"}</div><h2 className="truncate text-lg font-bold">{focusedSkill?.name || currentName}</h2></div></div>
                        <div className="mb-4 rounded-md border border-[#d8c688]/25 bg-[#978657]/20 px-3 py-2 text-center text-xs font-semibold text-[#f0e4b5]">{currentName} · {skillView === "combat" ? "Combat Skills" : "Resonance Skill Tree"}</div>
                        <div className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-black/25 p-1"><button onClick={() => setSkillTab("info")} className={`rounded-full px-3 py-2 text-xs font-bold ${skillTab === "info" ? "bg-[#e5f0ef] text-[#15202a]" : "text-white/60"}`}>ข้อมูลสกิล</button><button onClick={() => setSkillTab("details")} className={`rounded-full px-3 py-2 text-xs font-bold ${skillTab === "details" ? "bg-[#e5f0ef] text-[#15202a]" : "text-white/60"}`}>รายละเอียดสกิล</button></div>
                        {skillTab === "info" ? <><div className="max-h-[32vh] overflow-y-auto whitespace-pre-line text-sm leading-6 text-slate-100/85">{focusedSkill?.desc || "ไม่มีคำอธิบายสกิล"}</div>{focusedSkill?.params.length ? <div className="mt-4 flex flex-wrap gap-2">{focusedSkill.params.map((param, index) => <span key={`${param}-${index}`} className="rounded border border-white/10 bg-white/5 px-2 py-1 text-xs text-[#f2df9b]">{param}</span>)}</div> : null}</> : <div className="max-h-[38vh] overflow-y-auto">{focusedSkill?.details.length ? focusedSkill.details.map((row) => { const level = skillLevels[focusedSkill.id] || 1; const inlineName = replaceParamPlaceholders(row.name, row.sets, level); const hasPlaceholders = /\{\d+\}/.test(row.name); const fallbackValue = row.values[Math.min(level - 1, row.values.length - 1)] || row.values[0]; return <div key={row.key} className="mb-2 rounded bg-white/[.06] px-3 py-2 text-xs"><div className={hasPlaceholders ? "font-semibold leading-5 text-slate-100" : "grid grid-cols-[1fr_auto] gap-3"}><span className={hasPlaceholders ? "" : "font-semibold text-[#f2df9b]"}>{inlineName}</span>{!hasPlaceholders && <span className="text-right font-bold tabular-nums text-slate-100">{fallbackValue}</span>}</div></div>; }) : <p className="text-sm text-white/50">ไม่มีค่ารายละเอียดของสกิลนี้</p>}</div>}
                        <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4"><span className="text-sm font-semibold">Skill Level</span><div className="flex items-center gap-2"><button aria-label="Decrease skill level" onClick={() => setSkillLevels((previous) => ({ ...previous, [focusedSkill?.id || "default"]: Math.max(1, (previous[focusedSkill?.id || "default"] || 1) - 1) }))} className="grid size-8 place-items-center rounded-full border border-white/20"><Minus size={14}/></button><span className="min-w-12 text-center text-lg font-bold">{skillLevels[focusedSkill?.id || "default"] || 1}<span className="text-white/40">/10</span></span><button aria-label="Increase skill level" onClick={() => setSkillLevels((previous) => ({ ...previous, [focusedSkill?.id || "default"]: Math.min(10, (previous[focusedSkill?.id || "default"] || 1) + 1) }))} className="grid size-8 place-items-center rounded-full border border-white/20"><Plus size={14}/></button></div></div>
                    </div>}
                    <div className={`absolute inset-y-0 right-0 overflow-hidden bg-[radial-gradient(ellipse_at_50%_93%,rgba(176,224,230,.8),transparent_38%),radial-gradient(ellipse_at_50%_46%,rgba(41,64,91,.45),transparent_58%)] ${skillMenuOpen ? "left-[min(32vw,385px)]" : "left-0"}`}>
                        {skillView === "combat" ? <div className="absolute inset-0 overflow-y-auto px-8 pb-10 pt-[10vh]"><div className="mb-5 text-xs font-semibold uppercase tracking-[.25em] text-white/45">Combat Skills</div><div className="grid grid-cols-2 gap-3">{combatSkills.map((skill) => <button key={skill.id} onClick={() => { if (skillMenuOpen && selectedSkillId === skill.id) { setSkillMenuOpen(false); setSelectedSkillId(""); } else { setSelectedSkillId(skill.id); setSkillTab("info"); setSkillMenuOpen(true); } }} className={`grid min-h-28 grid-cols-[58px_1fr] gap-3 rounded-lg border p-3 text-left transition ${focusedSkill?.id === skill.id ? "border-[#f2df9b] bg-[#f2df9b]/10" : "border-white/10 bg-[#07111b]/70 hover:border-white/30"}`}><img src={skill.icon || "/wuwa/SP_FuncIconSkill.webp"} alt="" className="size-14 object-contain" onError={(event) => { const remote = remoteGameAssetUrl(skill.sourceIcon); if (remote && event.currentTarget.src !== remote) event.currentTarget.src = remote; else event.currentTarget.src = "/wuwa/SP_FuncIconSkill.webp"; }}/><div className="min-w-0"><div className="font-bold text-slate-100">{skill.name}</div><div className="mt-1 line-clamp-4 text-xs leading-5 text-white/65">{skill.desc || skill.type}</div></div></button>)}</div>{!combatSkills.length && <p className="text-sm text-white/50">No combat skill data for this Resonator.</p>}</div> : <>
                            <div className="absolute left-1/2 top-[8%] -translate-x-1/2 text-xs font-semibold uppercase tracking-[.25em] text-white/45">Forte Circuit</div>
                            <svg className="absolute inset-0 size-full" viewBox="0 0 1000 900" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="rgba(224,235,235,.7)" strokeWidth="2"><path d="M190 210V610M390 140V510M500 100V560M610 140V510M810 210V610"/><path d="M190 610L390 510L500 560L610 510L810 610"/><path d="M390 510L500 380L610 510M500 380V250M190 210L390 140M610 140L810 210"/></g><g fill="none" stroke="rgba(216,198,136,.2)" strokeWidth="14"><path d="M80 760Q500 520 920 760"/><path d="M130 820Q500 590 870 820"/></g></svg>
                            {skillNodes.map((skill, index) => {
                                let positions: { x: number; y: number } | undefined;
                                if (skill.nodeType === 4) {
                                    const statNodes = skillNodes.filter((node) => node.nodeType === 4);
                                    const statIndex = statNodes.findIndex((node) => node.id === skill.id);
                                    const statPositions = [{ x: 14, y: 40 }, { x: 31, y: 30 }, { x: 69, y: 30 }, { x: 86, y: 40 }, { x: 14, y: 60 }, { x: 31, y: 50 }, { x: 69, y: 50 }, { x: 86, y: 60 }];
                                    positions = statPositions[statIndex];
                                } else if (skill.nodeType === 2) {
                                    positions = [{ x: 14, y: 80 }, { x: 31, y: 70 }, { x: 69, y: 70 }, { x: 86, y: 80 }][skill.coordinate - 1];
                                } else if (skill.nodeType === 1) {
                                    positions = { x: 50, y: 65 };
                                } else if (skill.nodeType === 3) {
                                    const branchPositions: Record<string, { x: number; y: number }> = { "4": { x: 50, y: 40 }, "5": { x: 50, y: 20 }, "8": { x: 40, y: 90 }, "17": { x: 60, y: 90 } };
                                    positions = branchPositions[skill.id];
                                }
                                if (!positions) positions = { x: 60, y: 90 };
                                const active = (selectedSkillId || focusedSkill?.id) === skill.id;
                                return <button key={skill.id} onClick={() => { if (skillMenuOpen && selectedSkillId === skill.id) { setSkillMenuOpen(false); setSelectedSkillId(""); } else { setSelectedSkillId(skill.id); setSkillTab("info"); setSkillMenuOpen(true); } }} style={{ left: `${positions.x}%`, top: `${positions.y}%` }} className="group absolute z-10 grid size-[58px] -translate-x-1/2 -translate-y-1/2 place-items-center">
                                    <span className={`grid size-12 place-items-center border-2 shadow-[0_0_18px_rgba(255,255,255,.24)] transition sm:size-[58px] ${skill.nodeType === 4 ? "rounded-full" : "rotate-45 rounded-md"} ${active ? "border-[#f4df91] bg-[#f5efcf] text-[#111923] ring-4 ring-[#ead98b]/25" : "border-white/75 bg-[#eef3f1] text-[#111923] hover:border-[#f2df9b]"}`}>
                                        <img src={skill.icon || "/wuwa/SP_FuncIconSkill.webp"} alt="" className={`size-7 object-contain ${skill.nodeType === 4 ? "" : "-rotate-45"}`} style={{ filter: "brightness(0)" }} onError={(event) => { const remote = remoteGameAssetUrl(skill.sourceIcon); if (remote && event.currentTarget.src !== remote) event.currentTarget.src = remote; else event.currentTarget.src = "/wuwa/SP_FuncIconSkill.webp"; }}/>
                                    </span>
                                    <span className="absolute left-1/2 top-[64px] max-w-28 -translate-x-1/2 rounded bg-[#12212ba8] px-1.5 text-center text-[10px] font-semibold leading-tight text-white sm:text-xs">{skill.name}</span>
                                    <span className="absolute left-1/2 top-[88px] -translate-x-1/2 text-[10px] font-bold whitespace-nowrap text-white/80">Lv.{skillLevels[skill.id] || 1}/10</span>
                                </button>;
                            })}
                            {!skillNodes.length && <p className="absolute inset-0 grid place-items-center text-sm text-white/55">No skill tree data for this Resonator.</p>}
                        </>}
                    </div>
                </section>}
                {category === "character" && activeMenu !== "gallery" && selected?._local?.luckdraw && <LuckdrawSnapshot key={selected.id} model={selected._local.luckdraw} name={currentName} onReady={handleLuckdrawStill}/>}
                {category !== "weapon" && category !== "echo" && activeMenu !== "skill" && activeMenu !== "chain" && !(activeMenu === "gallery" && galleryView === "luckdraw") && currentIcon && <img src={currentIcon} alt="" className={`pointer-events-none absolute top-1/2 z-0 -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-[0_18px_50px_rgba(0,0,0,.35)] ${currentIconIsLuckdraw ? "left-[70%] max-h-[256vh] max-w-[256%]" : "left-[56%] max-h-[96vh] max-w-[74%]"}`} onError={(event) => { event.currentTarget.style.display = "none"; }} />}
            </>}
            {loading && <div className="absolute inset-0 grid place-items-center text-white/50" />}
            {error && <button onClick={() => { setVersion(""); setRetry((value) => value + 1); }} className="absolute bottom-6 left-6 rounded border border-white/20 bg-black/50 px-4 py-2 text-xs">↻</button>}
        </div>
        <aside className={`absolute inset-y-0 right-0 z-20 flex flex-col overflow-y-auto border-l border-white/10 bg-[#07101a45] backdrop-blur-[2px] ${category === "monster" ? "w-[160px] items-stretch gap-1 px-2 py-4 sm:w-[204px]" : "w-[92px] items-center gap-2 px-2 py-[14vh] sm:w-[112px] sm:gap-3"} ${characterMenuOpen ? "hidden" : ""}`}>
            {category === "monster" && !loading && !error && <div className="flex items-center justify-between border-b border-white/10 px-1 pb-2 text-[10px] font-semibold uppercase tracking-wider text-white/65"><span>Monster IDs</span><span>{monsterMenuItems.length}/{items.length}</span></div>}
            {!loading && !error && (category === "monster" ? monsterMenuItems : filtered).map((item, index) => {
                const icon = category === "character" ? characterIcon(item) : item._local?.icon || findArtwork(item);
                return <button key={item.id} aria-label={category === "monster" ? `${item.name} (${item.id})` : item.name} title={category === "monster" ? `${item.name} (${item.id})` : item.name} aria-pressed={selected?.id === item.id} onClick={() => setSelectedId(item.id)} className={category === "monster"
                ? `grid w-full shrink-0 grid-cols-[36px_minmax(0,1fr)] items-center gap-2 rounded-lg border px-1.5 py-1 text-left transition ${selected?.id === item.id ? "border-[#f2df9b] bg-[#f2df9b]/10 shadow-[0_0_16px_rgba(231,213,145,.18)]" : "border-white/10 bg-black/10 opacity-80 hover:border-white/50 hover:opacity-100"}`
                : `relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-full border-2 transition sm:size-16 ${selected?.id === item.id ? "border-[#f2df9b] shadow-[0_0_0_3px_rgba(231,213,145,.16),0_0_22px_rgba(231,213,145,.3)]" : "border-white/20 opacity-75 hover:border-white/70 hover:opacity-100"}`}>
                {category === "monster" ? <>
                    <span className="grid size-9 place-items-center overflow-hidden rounded-full bg-black/25">
                {icon && <img src={icon} alt="" loading="lazy" className="size-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} />}
                {!icon && <span className="text-xs font-semibold text-white/80">{item.name.slice(0, 2)}</span>}
                    </span>
                    <span className="min-w-0"><span className="block truncate text-[11px] font-semibold leading-4 text-white">{item.name}</span><span className="block font-mono text-[10px] leading-4 text-[#f2df9b]">ID {item.id}</span></span>
                </> : <>
            {icon && <img src={icon} alt="" loading="lazy" className="size-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} />}
            {!icon && <span className="text-xs font-semibold text-white/80">{item.name.slice(0, 2)}</span>}
                    <span className="absolute -left-1 top-1/2 -translate-y-1/2 text-[8px] text-white/40">{String(index + 1).padStart(2, "0")}</span>
                </>}
            </button>;
            })}
        </aside>
        <button aria-label={commandPanelOpen ? "Close command menu" : "Open command menu"} aria-expanded={commandPanelOpen} aria-controls="wuwa-command-menu" title="Tethys commands" onClick={() => setCommandPanelOpen((open) => !open)} className={`absolute bottom-5 left-5 z-40 flex h-11 items-center gap-2 rounded-full border px-4 text-xs font-semibold shadow-lg backdrop-blur transition ${commandPanelOpen ? "border-[#f2df9b] bg-[#f2df9b]/25 text-[#f8edb7]" : "border-white/30 bg-[#07101a]/90 text-white/80 hover:border-[#f2df9b] hover:text-white"}`}><Terminal size={17}/><span>Commands</span></button>
        {commandPanelOpen && <section id="wuwa-command-menu" aria-label="Floating Tethys command menu" className="absolute bottom-20 left-4 z-40 max-h-[70vh] w-[min(380px,90vw)] overflow-y-auto rounded-xl border border-white/20 bg-[#07101af2] p-4 shadow-2xl backdrop-blur-md">
            <header className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold"><Terminal size={16} className="text-[#f2df9b]"/>Tethys Commands</h2>
                <button aria-label="Close command menu" onClick={() => setCommandPanelOpen(false)} className="grid size-7 place-items-center rounded-full border border-white/15 text-white/65 hover:text-white"><X size={15}/></button>
            </header>
            <div className="space-y-2">
                {selected && selectedCommand && !loading && !error && <div className="rounded-lg border border-white/10 bg-black/25 p-3">
                    <div className="truncate text-xs font-semibold text-white/80">{selected.name} · ID {selected.id}</div>
                    <code className="mt-1 block break-all text-sm font-bold text-[#f2df9b]">{selectedCommand}</code>
                    {category === "character" && <div className="mt-1 text-[10px] text-white/45">Requires a configured role preset</div>}
                    <div className="mt-2 flex gap-2">
                        <button aria-label="Copy selected ID" onClick={() => copySelectedValue("id", selected.id)} className="flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[10px] font-semibold text-white/75 hover:border-[#f2df9b] hover:text-white">{selectedCopyType === "id" ? <Check size={12}/> : <Copy size={12}/>}Copy ID</button>
                        <button aria-label="Copy selected command" onClick={() => copySelectedValue("command", selectedCommand)} className="flex items-center gap-1 rounded-md border border-[#f2df9b]/40 bg-[#f2df9b]/10 px-2 py-1 text-[10px] font-semibold text-[#f2df9b] hover:bg-[#f2df9b]/20">{selectedCopyType === "command" ? <Check size={12}/> : <Copy size={12}/>}Copy command</button>
                    </div>
                </div>}
                {category === "character" && <div className="rounded-lg border border-white/10 bg-black/25 p-3">
                    <div className="text-xs font-semibold text-white/80">Fill Resonance Energy + Concerto</div>
                    <code className="mt-1 block text-sm font-bold text-[#f2df9b]">/energy</code>
                    <div className="mt-1 text-[10px] text-white/45">Applies to the active Resonator in-game</div>
                    <button aria-label="Copy energy command" onClick={() => copySelectedValue("command", "/energy")} className="mt-2 flex items-center gap-1 rounded-md border border-[#f2df9b]/40 bg-[#f2df9b]/10 px-2 py-1 text-[10px] font-semibold text-[#f2df9b] hover:bg-[#f2df9b]/20">{selectedCopyType === "command" ? <Check size={12}/> : <Copy size={12}/>}Copy command</button>
                </div>}
                {category === "character" && activeMenu === "chain" && (selectedChain
                    ? <div className="rounded-lg border border-white/10 bg-black/25 p-3">
                        <div className="text-xs font-semibold text-white/80">Set Resonance Chain S{selectedChainRank}</div>
                        <code className="mt-1 block text-sm font-bold text-[#f2df9b]">/rc {selectedChainRank}</code>
                        <div className="mt-1 text-[10px] text-white/45">Applies to the active Resonator in-game</div>
                        <button aria-label={`Copy Resonance Chain S${selectedChainRank} command`} onClick={() => copySelectedValue("command", `/rc ${selectedChainRank}`)} className="mt-2 flex items-center gap-1 rounded-md border border-[#f2df9b]/40 bg-[#f2df9b]/10 px-2 py-1 text-[10px] font-semibold text-[#f2df9b] hover:bg-[#f2df9b]/20">{selectedCopyType === "command" ? <Check size={12}/> : <Copy size={12}/>}Copy command</button>
                    </div>
                    : <p className="rounded-lg border border-white/10 bg-black/25 p-3 text-xs text-white/50">Select a Resonance Chain node to see its command.</p>)}
                {!selected && category !== "character" && <p className="rounded-lg border border-white/10 bg-black/25 p-3 text-xs text-white/50">Select an item to see its ID and command.</p>}
            </div>
        </section>}
        {characterMenuOpen && <section className="absolute inset-0 z-[45] bg-[#07101acc] backdrop-blur-sm" aria-label="Character menu">
            <div className="absolute bottom-4 left-4 top-4 w-[min(38vw,430px)] overflow-hidden rounded-xl border-2 border-white/25 bg-[#07101aee] px-5 pb-24 pt-5 shadow-2xl">
                <div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-semibold">ตัวละคร <span className="ml-2 text-sm font-medium text-white/45">{characterMenuItems.length}/{items.length}</span></h2><button aria-label="Close character menu" onClick={() => { setCharacterMenuOpen(false); setCharacterFilterOpen(false); }} className="grid size-9 place-items-center rounded-full border border-white/15 text-white/70 hover:text-white"><X size={18}/></button></div>
                <label className="relative mb-3 block">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40"/>
                    <input aria-label="Search characters" value={characterSearch} onChange={(event) => setCharacterSearch(event.target.value)} placeholder="ค้นหาชื่อหรือ ID ตัวละคร" className="w-full rounded-lg border border-white/15 bg-black/25 py-2 pl-9 pr-9 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#f2df9b]/60"/>
                    {characterSearch && <button aria-label="Clear character search" onClick={() => setCharacterSearch("")} className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"><X size={13}/></button>}
                </label>
                <div className="absolute inset-x-5 bottom-24 top-28 overflow-y-auto pr-1">
                    <div className="grid grid-cols-3 gap-3">
                    {!loading && !error && characterMenuItems.map((item) => {
                        const icon = characterIcon(item);
                        return <button key={item.id} aria-label={item.name} title={item.name} aria-pressed={selected?.id === item.id} onClick={() => { setSelectedId(item.id); setCharacterMenuOpen(false); }} className={`relative aspect-square overflow-hidden rounded-lg border-2 bg-black/25 transition ${selected?.id === item.id ? "border-[#f2df9b] shadow-[0_0_16px_rgba(242,223,155,.35)]" : "border-white/15 hover:border-white/60"}`}>
                        {icon && <img src={icon} alt="" className="size-full object-contain p-1" onError={(event) => { event.currentTarget.style.display = "none"; }} />}
                        {item.element && elementIcon(item.element) && <img src={elementIcon(item.element)} alt="" className="absolute left-1 top-1 size-9 object-contain drop-shadow-[0_1px_3px_rgba(0,0,0,.9)]"/>}
                        <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/90 px-1 py-1 text-center text-[10px] font-semibold">{item.name}</span>
                    </button>;
                    })}
                    </div>
                    {!characterMenuItems.length && <p className="py-8 text-center text-sm text-white/50">ไม่พบตัวละคร ลองเปลี่ยนคำค้นหาหรือตัวกรอง</p>}
                </div>
                {characterFilterOpen && <div className="absolute bottom-20 left-5 z-10 w-[270px] max-w-[calc(100%-40px)] space-y-3 rounded-xl border border-white/20 bg-[#07101af2] p-3 shadow-2xl backdrop-blur-md">
                    <div className="flex items-center justify-between"><div className="text-[10px] font-semibold uppercase tracking-wider text-white/60">Element</div><button aria-label="Clear character filters" onClick={() => { setCharacterElementFilter("all"); setCharacterSearch(""); }} disabled={!hasCharacterFilters} className="text-[10px] font-semibold text-[#f2df9b] hover:text-white disabled:cursor-default disabled:text-white/30">Reset</button></div>
                    <div className="flex flex-wrap gap-1.5">
                        <button aria-label="All elements" title="All elements" onClick={() => setCharacterElementFilter("all")} className={`grid size-9 place-items-center rounded-full border text-[10px] font-bold ${characterElementFilter === "all" ? "border-[#f2df9b] bg-[#f2df9b]/20 text-[#f8edb7]" : "border-white/15 bg-black/25 text-white/65"}`}>ALL</button>
                        {["1", "2", "3", "4", "5", "6"].map((element) => <button key={element} aria-label={displayElement(element)} title={displayElement(element)} onClick={() => setCharacterElementFilter(element)} className={`grid size-9 place-items-center rounded-full border bg-black/25 transition ${characterElementFilter === element ? "border-[#f2df9b] shadow-[0_0_12px_rgba(242,223,155,.35)]" : "border-white/15 opacity-70 hover:opacity-100"}`}><img src={elementIcon(element)} alt="" className="size-7 object-contain"/></button>)}
                    </div>
                </div>}
                <button aria-label="Filter characters" title="Filter characters" onClick={() => setCharacterFilterOpen((open) => !open)} className={`absolute bottom-5 left-5 grid size-11 place-items-center rounded-full border shadow-lg backdrop-blur transition ${characterFilterOpen || hasCharacterFilters ? "border-[#f2df9b] bg-[#f2df9b]/25 text-[#f8edb7]" : "border-white/30 bg-[#07101a]/85 text-white/80"}`}><Filter size={20}/>{hasCharacterFilters && <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-[#f2df9b] text-[9px] font-bold text-[#17202a]">{Number(characterElementFilter !== "all") + Number(Boolean(characterSearch.trim()))}</span>}</button>
            </div>
        </section>}
        {weaponMenuOpen && <section className="absolute inset-0 z-[45] bg-[#07101acc] backdrop-blur-sm" aria-label="Weapon menu">
            <div className="absolute bottom-4 left-4 top-4 w-[min(38vw,430px)] overflow-hidden rounded-xl border-2 border-white/25 bg-[#07101aee] px-5 pb-24 pt-5 shadow-2xl">
                <div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-semibold">อาวุธ <span className="ml-2 text-sm font-medium text-white/45">{weaponMenuItems.length}/{weaponCatalog.length}</span></h2><button aria-label="Close weapon menu" onClick={() => { setWeaponMenuOpen(false); setWeaponFilterOpen(false); }} className="grid size-9 place-items-center rounded-full border border-white/15 text-white/70 hover:text-white"><X size={18}/></button></div>
                <label className="relative mb-3 block">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40"/>
                    <input aria-label="Search weapons" value={weaponSearch} onChange={(event) => setWeaponSearch(event.target.value)} placeholder="Search weapon name or ID" className="w-full rounded-lg border border-white/15 bg-black/25 py-2 pl-9 pr-9 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#f2df9b]/60"/>
                    {weaponSearch && <button aria-label="Clear weapon search" onClick={() => setWeaponSearch("")} className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"><X size={13}/></button>}
                </label>
                <div className="absolute inset-x-5 bottom-24 top-28 overflow-y-auto pr-1">
                    <div className="grid grid-cols-3 gap-3">
                        {weaponMenuItems.map((item) => <button key={item.id} aria-label={item.name} title={item.name} onClick={() => { setSelectedWeaponId(item.id); setCategory("weapon"); setSelectedId(item.id); setWeaponMenuOpen(false); }} className="relative aspect-square overflow-hidden rounded-lg border-2 border-white/15 bg-black/25 transition hover:border-[#f2df9b]">
                            <img src={item._local?.icon || imageUrl(item.icon)} alt="" className="size-full object-contain" onError={(event) => { event.currentTarget.style.display = "none"; }}/>
                            <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/90 px-1 py-1 text-center text-[10px] font-semibold">{item.name}</span>
                        </button>)}
                    </div>
                    {!weaponMenuItems.length && <p className="py-8 text-center text-sm text-white/50">No weapons match. Try another name, ID, or filter.</p>}
                </div>
                {weaponFilterOpen && <div className="absolute bottom-20 left-5 z-10 w-[270px] max-w-[calc(100%-40px)] space-y-3 rounded-xl border border-white/20 bg-[#07101af2] p-3 shadow-2xl backdrop-blur-md">
                    <div className="flex items-center justify-between"><div className="text-[10px] font-semibold uppercase tracking-wider text-white/60">Weapon Type</div><button aria-label="Clear weapon filters" onClick={() => { setWeaponTypeFilter("all"); setWeaponSearch(""); }} disabled={!hasWeaponFilters} className="text-[10px] font-semibold text-[#f2df9b] hover:text-white disabled:cursor-default disabled:text-white/30">Reset</button></div>
                    <div className="flex flex-wrap gap-1.5">
                        <button aria-label="All weapon types" title="All weapon types" onClick={() => setWeaponTypeFilter("all")} className={`grid size-9 shrink-0 place-items-center rounded-full border text-[10px] font-bold ${weaponTypeFilter === "all" ? "border-[#f2df9b] bg-[#f2df9b]/20 text-[#f8edb7]" : "border-white/15 bg-black/25 text-white/65"}`}>ALL</button>
                        {weaponTypes.map((type) => <button key={type.id} aria-label={type.name} title={type.name} onClick={() => setWeaponTypeFilter(type.id)} className={`grid size-9 shrink-0 place-items-center rounded-full border bg-black/25 transition ${weaponTypeFilter === type.id ? "border-[#f2df9b] shadow-[0_0_12px_rgba(242,223,155,.35)]" : "border-white/15 opacity-70 hover:opacity-100"}`}><img src={type.icon} alt="" className="size-7 object-contain"/></button>)}
                    </div>
                </div>}
                <button aria-label="Filter weapons" title="Filter weapons" onClick={() => setWeaponFilterOpen((open) => !open)} className={`absolute bottom-5 left-5 grid size-11 place-items-center rounded-full border shadow-lg backdrop-blur transition ${weaponFilterOpen || hasWeaponFilters ? "border-[#f2df9b] bg-[#f2df9b]/25 text-[#f8edb7]" : "border-white/30 bg-[#07101a]/85 text-white/80"}`}><Filter size={20}/>{hasWeaponFilters && <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-[#f2df9b] text-[9px] font-bold text-[#17202a]">{Number(weaponTypeFilter !== "all") + Number(Boolean(weaponSearch.trim()))}</span>}</button>
            </div>
        </section>}
        {echoMenuOpen && <section className="absolute inset-0 z-[45] bg-[#07101acc] backdrop-blur-sm" aria-label="Echo menu">
            <div className="absolute bottom-4 left-4 top-4 w-[min(38vw,430px)] overflow-hidden rounded-xl border-2 border-white/25 bg-[#07101aee] px-5 pb-24 pt-5 shadow-2xl">
                <div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-semibold">Echo <span className="ml-2 text-sm font-medium text-white/45">{echoMenuItems.length}/{echoCatalog.length}</span></h2><button aria-label="Close echo menu" onClick={() => { setEchoMenuOpen(false); setEchoFilterOpen(false); }} className="grid size-9 place-items-center rounded-full border border-white/15 text-white/70 hover:text-white"><X size={18}/></button></div>
                <label className="relative mb-3 block">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40"/>
                    <input aria-label="Search Echoes" value={echoSearch} onChange={(event) => setEchoSearch(event.target.value)} placeholder="Search Echo name or ID" className="w-full rounded-lg border border-white/15 bg-black/25 py-2 pl-9 pr-9 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#f2df9b]/60"/>
                    {echoSearch && <button aria-label="Clear Echo search" onClick={() => setEchoSearch("")} className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"><X size={13}/></button>}
                </label>
                <div className="absolute inset-x-5 bottom-24 top-28 overflow-y-auto pr-1">
                    <div className="grid grid-cols-3 gap-3">
                        {echoMenuItems.map((item) => <button key={item.id} aria-label={item.name} title={item.name} onClick={() => { setSelectedEchoId(item.id); setCategory("echo"); setSelectedId(item.id); setEchoMenuOpen(false); }} className="relative aspect-square overflow-hidden rounded-lg border-2 border-white/15 bg-black/25 transition hover:border-[#f2df9b]">
                            <img src={item._local?.icon || imageUrl(item.icon)} alt="" className="size-full object-contain" onError={(event) => { event.currentTarget.style.display = "none"; }}/>
                            <span className="absolute left-1 top-1 grid size-6 place-items-center rounded-full border border-white/30 bg-black/70 text-[10px] font-bold text-[#f8edb7]">{echoCost(item)}</span>
                            <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/90 px-1 py-1 text-center text-[10px] font-semibold">{item.name}</span>
                        </button>)}
                    </div>
                    {!echoMenuItems.length && <p className="py-8 text-center text-sm text-white/50">No Echoes match. Try another name, ID, or filter.</p>}
                </div>
                {echoFilterOpen && <div className="absolute bottom-20 left-5 z-10 w-[270px] max-w-[calc(100%-40px)] space-y-3 rounded-xl border border-white/20 bg-[#07101af2] p-3 shadow-2xl backdrop-blur-md">
                    <div className="flex items-center justify-between"><div className="text-[10px] font-semibold uppercase tracking-wider text-white/60">Echo Cost</div><button aria-label="Clear Echo filters" onClick={() => { setEchoCostFilter("all"); setEchoSearch(""); }} disabled={!hasEchoFilters} className="text-[10px] font-semibold text-[#f2df9b] hover:text-white disabled:cursor-default disabled:text-white/30">Reset</button></div>
                    <div className="flex gap-1.5">
                        {["all", "1", "3", "4"].map((cost) => <button key={cost} aria-label={cost === "all" ? "All Echo costs" : `Cost ${cost}`} title={cost === "all" ? "All" : `Cost ${cost}`} onClick={() => setEchoCostFilter(cost)} className={`grid size-9 shrink-0 place-items-center rounded-full border text-[10px] font-bold ${echoCostFilter === cost ? "border-[#f2df9b] bg-[#f2df9b]/20 text-[#f8edb7]" : "border-white/15 bg-black/25 text-white/65"}`}>{cost === "all" ? "ALL" : cost}</button>)}
                    </div>
                </div>}
                <button aria-label="Filter Echoes" title="Filter Echoes" onClick={() => setEchoFilterOpen((open) => !open)} className={`absolute bottom-5 left-5 grid size-11 place-items-center rounded-full border shadow-lg backdrop-blur transition ${echoFilterOpen || hasEchoFilters ? "border-[#f2df9b] bg-[#f2df9b]/25 text-[#f8edb7]" : "border-white/30 bg-[#07101a]/85 text-white/80"}`}><Filter size={20}/>{hasEchoFilters && <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-[#f2df9b] text-[9px] font-bold text-[#17202a]">{Number(echoCostFilter !== "all") + Number(Boolean(echoSearch.trim()))}</span>}</button>
            </div>
        </section>}
        {monsterMenuOpen && category === "monster" && <section className="absolute inset-0 z-[45] bg-[#07101acc] backdrop-blur-sm" aria-label="Monster menu">
            <div className="absolute bottom-4 left-4 top-4 w-[min(38vw,430px)] overflow-hidden rounded-xl border-2 border-white/25 bg-[#07101aee] px-5 pb-24 pt-5 shadow-2xl">
                <div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-semibold">Monster <span className="ml-2 text-sm font-medium text-white/45">{monsterMenuItems.length}/{items.length}</span></h2><button aria-label="Close monster menu" onClick={() => { setMonsterMenuOpen(false); setMonsterFilterOpen(false); }} className="grid size-9 place-items-center rounded-full border border-white/15 text-white/70 hover:text-white"><X size={18}/></button></div>
                <label className="relative mb-3 block">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40"/>
                    <input aria-label="Search monsters" value={monsterSearch} onChange={(event) => setMonsterSearch(event.target.value)} placeholder="Search monster name or ID" className="w-full rounded-lg border border-white/15 bg-black/25 py-2 pl-9 pr-9 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#f2df9b]/60"/>
                    {monsterSearch && <button aria-label="Clear monster search" onClick={() => setMonsterSearch("")} className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"><X size={13}/></button>}
                </label>
                <div className="absolute inset-x-5 bottom-24 top-28 overflow-y-auto pr-1">
                    <div className="grid grid-cols-3 gap-3">
                        {monsterMenuItems.map((item) => <button key={item.id} aria-label={`${item.name} (${item.id})`} title={`${item.name} (${item.id})`} aria-pressed={selected?.id === item.id} onClick={() => { setSelectedId(item.id); setMonsterMenuOpen(false); setMonsterFilterOpen(false); }} className={`relative aspect-square overflow-hidden rounded-lg border-2 bg-black/25 transition ${selected?.id === item.id ? "border-[#f2df9b] shadow-[0_0_16px_rgba(242,223,155,.35)]" : "border-white/15 hover:border-white/60"}`}>
                            <img src={item._local?.icon || findArtwork(item) || imageUrl(item.icon)} alt="" loading="lazy" className="size-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }}/>
                            <span className="absolute left-1 top-1 rounded border border-white/25 bg-black/70 px-1.5 py-0.5 text-[9px] font-bold text-[#f8edb7]">R{item.rank || "?"}</span>
                            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 px-1.5 pb-1 pt-4 text-left">
                                <span className="block truncate text-[10px] font-semibold">{item.name}</span>
                                <span className="block font-mono text-[8px] text-[#f2df9b]">ID {item.id}</span>
                            </span>
                        </button>)}
                    </div>
                    {!monsterMenuItems.length && <p className="py-8 text-center text-sm text-white/50">No monsters match. Try another name, ID, or filter.</p>}
                </div>
                {monsterFilterOpen && <div className="absolute bottom-20 left-5 z-10 w-[270px] max-w-[calc(100%-40px)] space-y-3 rounded-xl border border-white/20 bg-[#07101af2] p-3 shadow-2xl backdrop-blur-md">
                    <div className="flex items-center justify-between">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-white/60">Filters</div>
                        <button aria-label="Clear monster filters" onClick={() => { setMonsterElementFilter("all"); setMonsterRankFilter("all"); setMonsterSearch(""); }} disabled={!hasMonsterFilters} className="text-[10px] font-semibold text-[#f2df9b] hover:text-white disabled:cursor-default disabled:text-white/30">Reset</button>
                    </div>
                    <div>
                        <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-white/60">Element</div>
                        <div className="flex flex-wrap gap-1.5">
                            <button aria-label="All monster elements" title="All elements" onClick={() => setMonsterElementFilter("all")} className={`grid size-9 place-items-center rounded-full border text-[10px] font-bold ${monsterElementFilter === "all" ? "border-[#f2df9b] bg-[#f2df9b]/20 text-[#f8edb7]" : "border-white/15 bg-black/25 text-white/65"}`}>ALL</button>
                            {["0", "1", "2", "3", "4", "5", "6"].map((element) => {
                                const label = element === "0" ? "No Element" : displayElement(element);
                                return <button key={element} aria-label={label} title={label} onClick={() => setMonsterElementFilter(element)} className={`grid size-9 place-items-center rounded-full border bg-black/25 transition ${monsterElementFilter === element ? "border-[#f2df9b] shadow-[0_0_12px_rgba(242,223,155,.35)]" : "border-white/15 opacity-70 hover:opacity-100"}`}>
                                    {elementIcon(element) ? <img src={elementIcon(element)} alt="" className="size-7 object-contain"/> : <span className="text-[8px] font-bold">NONE</span>}
                                </button>;
                            })}
                        </div>
                    </div>
                    <div>
                        <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-white/60">Rank</div>
                        <div className="flex gap-1.5">
                            {["all", "1", "2", "3", "4"].map((rank) => <button key={rank} aria-label={rank === "all" ? "All monster ranks" : `Rank ${rank}`} title={rank === "all" ? "All ranks" : `Rank ${rank}`} onClick={() => setMonsterRankFilter(rank)} className={`grid size-9 shrink-0 place-items-center rounded-full border text-[10px] font-bold ${monsterRankFilter === rank ? "border-[#f2df9b] bg-[#f2df9b]/20 text-[#f8edb7]" : "border-white/15 bg-black/25 text-white/65"}`}>{rank === "all" ? "ALL" : `${rank}★`}</button>)}
                        </div>
                    </div>
                </div>}
                <button aria-label="Filter monsters" title="Filter monsters" onClick={() => setMonsterFilterOpen((open) => !open)} className={`absolute bottom-5 left-5 grid size-11 place-items-center rounded-full border shadow-lg backdrop-blur transition ${monsterFilterOpen || hasMonsterFilters ? "border-[#f2df9b] bg-[#f2df9b]/25 text-[#f8edb7]" : "border-white/30 bg-[#07101a]/85 text-white/80"}`}><Filter size={20}/>{hasMonsterFilters && <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-[#f2df9b] text-[9px] font-bold text-[#17202a]">{Number(monsterElementFilter !== "all") + Number(monsterRankFilter !== "all") + Number(Boolean(monsterSearch.trim()))}</span>}</button>
            </div>
        </section>}
        <div className={`absolute bottom-8 z-30 flex items-center gap-3 sm:gap-5 ${category === "monster" ? "right-[172px] sm:right-[222px]" : "right-[122px] sm:right-[142px]"}`}>
            <button aria-label="Add item" title="Add item" onClick={() => { setAddItemOpen(true); setAddItemId(""); setAddItemSearch(""); setCommandCopied(false); }} className="grid size-12 place-items-center rounded-full border border-[#f2df9b]/70 bg-[#8a7742]/55 text-[#fff5c8] shadow-[0_2px_14px_rgba(0,0,0,.35)] backdrop-blur transition hover:bg-[#d7c47b]/35 sm:size-14"><PackagePlus size={23}/></button>
            {category === "character" && <>
                {[{ label: "Skills", icon: Waypoints, target: "skill" }, { label: "Resonance Chain", icon: BadgeInfo, target: "chain" }].map(({ label, icon: Icon, target }) => <button key={label} aria-label={label} title={label} onClick={() => { setActiveMenu(target); setCategory("character"); setCharacterMenuOpen(false); if (target === "skill") { setSkillMenuOpen(false); setSelectedSkillId(""); } }} className="grid size-12 place-items-center rounded-full border border-white/50 bg-[#1b2836]/65 text-white shadow-[0_2px_14px_rgba(0,0,0,.35)] backdrop-blur transition hover:border-[#f2df9b] hover:bg-[#d7c47b]/25 sm:size-14"><Icon size={23}/></button>)}
                <button aria-label="Character menu" title="Characters" onClick={() => { setCharacterMenuOpen((open) => !open); setWeaponMenuOpen(false); setEchoMenuOpen(false); setMonsterMenuOpen(false); }} className={`grid size-12 place-items-center rounded-lg border text-white shadow-[0_2px_14px_rgba(0,0,0,.35)] backdrop-blur transition sm:size-14 ${characterMenuOpen ? "border-[#f2df9b] bg-[#d7c47b]/35" : "border-white/50 bg-[#1b2836]/65 hover:border-[#f2df9b] hover:bg-[#d7c47b]/25"}`}><LayoutGrid size={23}/></button>
            </>}
            {category === "weapon" && <button aria-label="Weapon menu" title="Weapons" onClick={() => { setWeaponMenuOpen((open) => !open); setCharacterMenuOpen(false); setEchoMenuOpen(false); setMonsterMenuOpen(false); }} className={`grid size-12 place-items-center rounded-lg border text-white shadow-[0_2px_14px_rgba(0,0,0,.35)] backdrop-blur transition sm:size-14 ${weaponMenuOpen ? "border-[#f2df9b] bg-[#d7c47b]/35" : "border-white/50 bg-[#1b2836]/65 hover:border-[#f2df9b] hover:bg-[#d7c47b]/25"}`}><Swords size={23}/></button>}
            {category === "echo" && <button aria-label={echoDetailsOpen ? "Close Echo details" : "Open Echo details"} aria-expanded={echoDetailsOpen} title="Echo details" onClick={() => setEchoDetailsOpen((open) => !open)} className={`grid size-12 place-items-center rounded-lg border text-white shadow-[0_2px_14px_rgba(0,0,0,.35)] backdrop-blur transition sm:size-14 ${echoDetailsOpen ? "border-[#f2df9b] bg-[#d7c47b]/35" : "border-white/50 bg-[#1b2836]/65 hover:border-[#f2df9b] hover:bg-[#d7c47b]/25"}`}><BadgeInfo size={23}/></button>}
            {category === "echo" && <button aria-label="Echo menu" title="Echoes" onClick={() => { setEchoMenuOpen((open) => !open); setCharacterMenuOpen(false); setWeaponMenuOpen(false); setMonsterMenuOpen(false); }} className={`grid size-12 place-items-center rounded-lg border text-white shadow-[0_2px_14px_rgba(0,0,0,.35)] backdrop-blur transition sm:size-14 ${echoMenuOpen ? "border-[#f2df9b] bg-[#d7c47b]/35" : "border-white/50 bg-[#1b2836]/65 hover:border-[#f2df9b] hover:bg-[#d7c47b]/25"}`}><img src="/wuwa/SP_FuncIconExplore.webp" alt="" className="size-8 object-contain"/></button>}
            {category === "monster" && <button aria-label="Monster menu" title="Monsters" onClick={() => { setMonsterMenuOpen((open) => !open); setCharacterMenuOpen(false); setWeaponMenuOpen(false); setEchoMenuOpen(false); }} className={`grid size-12 place-items-center rounded-lg border text-white shadow-[0_2px_14px_rgba(0,0,0,.35)] backdrop-blur transition sm:size-14 ${monsterMenuOpen ? "border-[#f2df9b] bg-[#d7c47b]/35" : "border-white/50 bg-[#1b2836]/65 hover:border-[#f2df9b] hover:bg-[#d7c47b]/25"}`}><img src="/wuwa/SP_FuncIconMonster.webp" alt="" className="size-8 object-contain"/></button>}
        </div>
        {activeDialog && <div className="absolute inset-0 z-50 grid place-items-center bg-[#03070dbb] p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setActiveDialog(null); }}><section role="dialog" aria-modal="true" className="w-full max-w-lg rounded-2xl border border-white/20 bg-[#0a1420]/95 p-5 shadow-2xl sm:p-7"><header className="mb-5 flex items-center justify-between"><h2 className="text-xl font-semibold">{activeDialog === "stats" ? "แก้ไขค่าสเตตัส" : activeDialog === "level" ? "ปรับเลเวล Resonator" : "คำสั่งเซิร์ฟเวอร์"}</h2><button aria-label="Close" onClick={() => setActiveDialog(null)}><X size={19}/></button></header>
            {activeDialog === "stats" ? <><div className="grid grid-cols-2 gap-2">{statusRows.map((stat) => <button key={stat.key} onClick={() => { setActiveStatKey(stat.key); setDraftStat(editedStats[stat.key] ?? statValue(detail, stat, level)); }} className={`rounded-lg border px-3 py-2 text-left text-sm ${activeStatKey === stat.key ? "border-[#e6d68d] bg-[#e6d68d]/15" : "border-white/10 bg-black/20"}`}>{stat.label}</button>)}</div><label className="mt-4 block text-sm text-white/70">ค่าที่ต้องการ<input value={draftStat} onChange={(event) => setDraftStat(event.target.value)} placeholder="เช่น 12000 หรือ 45.4%" className="mt-2 w-full rounded-lg border border-white/15 bg-black/25 px-3 py-3 text-white outline-none focus:border-[#e6d68d]"/></label><p className="mt-2 text-xs text-white/50">ค่านี้เป็น preview ใน launcher จนกว่าจะเชื่อมต่อ private server</p><button onClick={() => { setEditedStats((previous) => ({ ...previous, [activeStatKey]: draftStat })); setActiveDialog(null); }} className="mt-5 w-full rounded-xl bg-[#f0e5b7] px-4 py-3 font-semibold text-[#17202a]">บันทึกค่าแสดงผล</button></> : activeDialog === "level" ? <><div className="flex items-center justify-between rounded-xl bg-black/25 p-4"><button onClick={() => setLevel((value) => Math.max(1, value - 1))} className="grid size-11 place-items-center rounded-full border border-white/15"><Minus/></button><label className="text-center text-xs text-white/50">RESONATOR LEVEL<input type="number" min="1" max="90" value={level} onChange={(event) => setLevel(Math.max(1, Math.min(90, Number(event.target.value))))} className="mt-1 block w-24 bg-transparent text-center text-3xl font-bold text-white outline-none"/></label><button onClick={() => setLevel((value) => Math.min(90, value + 1))} className="grid size-11 place-items-center rounded-full border border-white/15"><Plus/></button></div><input aria-label="Level" type="range" min="1" max="90" value={level} onChange={(event) => setLevel(Number(event.target.value))} className="mt-4 w-full accent-[#e6d68d]"/><button onClick={() => { copyCommand(`/level ${level}`); setActiveDialog("command"); }} className="mt-5 w-full rounded-xl bg-[#f0e5b7] px-4 py-3 font-semibold text-[#17202a]">ใช้ Lv.{level} · คัดลอกคำสั่ง</button></> : <><p className="text-sm text-white/60">ส่งคำสั่งใน Private Chat ของ Tethys เพื่อปรับข้อมูลบนเซิร์ฟเวอร์</p><code className="mt-4 block rounded-lg bg-black/40 p-3 text-[#f2df9b]">{pendingCommand}</code><button onClick={() => copyCommand(pendingCommand)} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#f0e5b7] px-4 py-3 font-semibold text-[#17202a]">{commandCopied ? <Check size={18}/> : <Copy size={18}/>}คัดลอกคำสั่ง</button></>}</section></div>}
        {addItemOpen && <div className="absolute inset-0 z-50 grid place-items-center bg-[#03070dbb] p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setAddItemOpen(false); }}>
            <section role="dialog" aria-modal="true" aria-label="Add item command" className="w-full max-w-xl rounded-2xl border border-white/20 bg-[#0a1420]/95 p-5 shadow-[0_24px_90px_rgba(0,0,0,.65)] sm:p-7">
                <header className="mb-5 flex items-center justify-between"><div className="flex items-center gap-3"><PackagePlus className="text-[#f2df9b]"/><h2 className="text-xl font-semibold">Add to game</h2></div><button aria-label="Close" onClick={() => setAddItemOpen(false)} className="rounded-full p-2 text-white/60 hover:bg-white/10 hover:text-white"><X size={19}/></button></header>
                <div className="mb-5 grid grid-cols-3 gap-2 rounded-xl bg-black/25 p-1">{([{ id: "normal", label: "Item" }, { id: "weapon", label: "Weapon" }, { id: "echo", label: "Echo" }] as const).map(({ id, label }) => <button key={id} onClick={() => { setAddKind(id); setAddItemId(""); setAddItemSearch(""); setCommandCopied(false); }} className={`rounded-lg px-3 py-2.5 text-sm font-semibold transition ${addKind === id ? "bg-[#e6d68d] text-[#141714]" : "text-white/65 hover:bg-white/10 hover:text-white"}`}>{label}</button>)}</div>
                {addKind === "normal" ? <label className="mb-4 block text-xs font-semibold uppercase tracking-[.14em] text-white/55">Item ID<input inputMode="numeric" value={addItemId} onChange={(event) => setAddItemId(event.target.value.replace(/\D/g, ""))} placeholder="8" className="mt-2 w-full rounded-lg border border-white/15 bg-black/25 px-3 py-3 text-base tracking-normal text-white outline-none focus:border-[#e6d68d]/70"/></label> : <label className="relative mb-4 block text-xs font-semibold uppercase tracking-[.14em] text-white/55">{addKind} ID or name<input value={addItemSearch} onChange={(event) => { setAddItemSearch(event.target.value); setAddItemId(/^\d+$/.test(event.target.value) ? event.target.value : ""); }} placeholder="Search by name or ID" className="mt-2 w-full rounded-lg border border-white/15 bg-black/25 px-3 py-3 text-base tracking-normal text-white outline-none focus:border-[#e6d68d]/70"/>{addItemSearch && !addItemId && <div className="absolute inset-x-0 top-full z-10 mt-1 max-h-60 overflow-y-auto rounded-lg border border-white/15 bg-[#101d2b] shadow-xl">{addMatches.map((item) => <button key={item.id} onClick={() => chooseAddItem(item)} className="flex w-full items-center gap-3 border-b border-white/5 px-3 py-2 text-left hover:bg-white/10"><img src={item._local?.icon || findArtwork(item)} alt="" className="size-9 rounded object-cover"/><span className="min-w-0 flex-1 truncate text-sm text-white">{item.name}</span><span className="text-xs text-white/45">{item.id}</span></button>)}{addMatches.length === 0 && <p className="px-3 py-3 text-sm text-white/45">No matches</p>}</div>}</label>}
                {addKind === "normal" && <label className="mb-5 block text-xs font-semibold uppercase tracking-[.14em] text-white/55">Count<input inputMode="numeric" min="1" value={addCount} onChange={(event) => setAddCount(event.target.value.replace(/\D/g, "").slice(0, 9))} className="mt-2 w-full rounded-lg border border-white/15 bg-black/25 px-3 py-3 text-base tracking-normal text-white outline-none focus:border-[#e6d68d]/70"/></label>}
                <div className="rounded-xl border border-white/10 bg-black/30 p-3"><div className="mb-1 text-[10px] font-semibold uppercase tracking-[.18em] text-white/40">Tethys command</div><code className="select-all break-all text-sm font-semibold text-[#e9dfb4]">{command}</code></div>
                <p className="mt-3 text-xs leading-5 text-white/45">Copy this command and send it to the Tethys GM chat in-game.</p>
                <button disabled={!addItemId || (addKind === "normal" && (!Number(addCount) || Number(addCount) < 1))} onClick={() => { void navigator.clipboard.writeText(command).then(() => { setCommandCopied(true); setTimeout(() => setCommandCopied(false), 1800); }); }} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#f0e5b7] px-4 py-3 font-semibold text-[#17202a] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-35">{commandCopied ? <Check size={18}/> : <Copy size={18}/ >}{commandCopied ? "Copied" : "Copy command"}</button>
            </section>
        </div>}
        {!selected && !loading && !error && <div className="absolute inset-0 z-10 grid place-items-center text-white/60" />}
    </main>;
}
