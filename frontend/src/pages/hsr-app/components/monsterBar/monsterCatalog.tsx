import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { getNanokaCollection } from "@hsr/lib/api";
import { getLocaleName, replaceByParam } from "@hsr/helper";
import useLocaleStore from "@hsr/stores/localeStore";
import useDetailDataStore from "@hsr/stores/detailDataStore";
import type { NanokaMonsterDetail } from "@hsr/types";
import { CollectionArtwork, nanokaImagePath } from "./collectionArtwork";

const plain = (value?: string | null) => replaceByParam(value ?? "").replace(/<[^>]*>/g, "");
const pageSize = 30;

export default function MonsterCatalog() {
    const t = useTranslations("DataPage");
    const locale = useLocaleStore(state => state.locale);
    const monsters = useDetailDataStore(state => state.mapMonster);
    const damageTypes = useDetailDataStore(state => state.damageType);
    const query = useQuery({
        queryKey: ["nanoka-collection", "monster"],
        queryFn: () => getNanokaCollection<NanokaMonsterDetail>("monster"),
        staleTime: Infinity,
    });
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(0);
    const [selected, setSelected] = useState("");
    const [variantId, setVariantId] = useState(0);
    const collection = query.data;
    const language = locale === "zh" || locale === "ja" || locale === "ko" ? locale : "en";
    const nameFor = (id: string) => getLocaleName(locale, monsters[id]?.Name)
        || plain(collection?.details[id]?.[language]?.name ?? collection?.details[id]?.en?.name) || id;
    const ids = useMemo(() => {
        const term = search.trim().toLowerCase();
        return Object.keys(collection?.index ?? {}).filter(id => {
            const name = getLocaleName(locale, monsters[id]?.Name);
            const english = collection?.details[id]?.en?.name ?? "";
            return !term || id.includes(term) || name.toLowerCase().includes(term) || english.toLowerCase().includes(term);
        });
    }, [collection, locale, monsters, search]);
    const active = ids.includes(selected) ? selected : ids[0];
    const detail = active ? collection?.details[active]?.[language] ?? collection?.details[active]?.en : undefined;
    const variant = detail?.child?.find(row => row.id === variantId) ?? detail?.child?.[0];
    const pageCount = Math.max(1, Math.ceil(ids.length / pageSize));
    const currentPage = Math.min(page, pageCount - 1);

    if (query.isPending) return <p className="py-4">{t("monsterCatalog")}…</p>;
    if (query.isError) return <button className="btn btn-sm" onClick={() => void query.refetch()}>{t("retryLoadingData")}</button>;
    const stats = detail ? [
        [t("hp"), detail.hp_base], ["ATK", detail.attack_base], ["DEF", detail.defence_base],
        [t("speed"), detail.speed_base], [t("toughness"), detail.stance_base],
    ] : [];
    return (
        <div className="space-y-4 py-4">
            <div className="flex flex-wrap items-center gap-2">
                <input className="input input-bordered min-w-0 flex-1" placeholder={t("search")} aria-label={t("search")}
                    value={search} onChange={e => { setSearch(e.target.value); setPage(0); setSelected(""); setVariantId(0); }} />
                <span className="badge badge-outline">{ids.length}</span>
            </div>
            <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,0.85fr)]">
                <section className="hsr-monster-surface min-w-0 rounded-2xl border border-base-content/15 p-3">
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                        {ids.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(id => {
                            const icon = collection?.index[id]?.icon;
                            return <button key={id} type="button" aria-pressed={id === active}
                                onClick={() => { setSelected(id); setVariantId(0); }}
                                className={`min-w-0 rounded-lg border p-1.5 ${id === active ? "border-warning bg-warning/15" : "border-base-content/15"}`}>
                                <CollectionArtwork src={nanokaImagePath(typeof icon === "string" ? icon : undefined)}
                                    className="aspect-square w-full rounded-md object-contain" />
                                <span className="block min-h-8 break-words text-xs leading-tight" title={nameFor(id)}>{nameFor(id)}</span>
                            </button>;
                        })}
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                        <button className="btn btn-xs" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>{t("previous")}</button>
                        <span className="text-xs">{currentPage + 1} / {pageCount}</span>
                        <button className="btn btn-xs" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>{t("next")}</button>
                    </div>
                </section>
                {detail && active && <section className="hsr-monster-surface min-w-0 space-y-3 rounded-2xl border border-warning/25 p-4">
                    <CollectionArtwork src={nanokaImagePath(detail.image_path)} className="h-44 w-full rounded-xl object-contain" />
                    <h2 className="text-xl font-bold text-warning">{nameFor(active)}</h2>
                    <p className="text-sm text-base-content/75">{plain(detail.desc)}</p>
                    {!!detail.child?.length && <label className="flex flex-col gap-1 text-sm">
                        {t("variants")}
                        <select className="select select-bordered" value={variant?.id ?? ""} onChange={e => setVariantId(Number(e.target.value))}>
                            {detail.child.map(row => <option key={row.id} value={row.id}>{row.id}</option>)}
                        </select>
                    </label>}
                    <div className="flex flex-wrap gap-2">
                        {variant?.stance_weak_list?.map(type => <span key={type} className="badge badge-outline gap-1">
                            <CollectionArtwork src={damageTypes[type]?.Icon} className="h-4 w-4 object-contain" />
                            {getLocaleName(locale, damageTypes[type]?.Name) || type}
                        </span>)}
                    </div>
                    <div>
                        <h3 className="mb-1 font-semibold">{t("baseStatistics")}</h3>
                        {stats.filter(([, value]) => value !== undefined).map(([label, value]) =>
                            <div key={String(label)} className="flex justify-between border-b border-base-content/10 py-1 text-sm">
                                <span>{label}</span><span>{value}</span>
                            </div>)}
                    </div>
                    {!!variant?.damage_type_resistance?.length && <div>
                        <h3 className="font-semibold">{t("resistances")}</h3>
                        <div className="flex flex-wrap gap-2">{variant.damage_type_resistance.map(row =>
                            <span key={row.damage_type} className="badge badge-outline">
                                {getLocaleName(locale, damageTypes[row.damage_type]?.Name) || row.damage_type} {Math.round(row.value * 100)}%
                            </span>)}</div>
                    </div>}
                    {!!variant?.skill_list?.length && <div className="space-y-2">
                        <h3 className="font-semibold">{t("collectionSkills")}</h3>
                        {variant.skill_list.map(skill => <details key={skill.id} className="rounded-lg border border-base-content/10 p-2">
                            <summary className="cursor-pointer text-sm font-semibold text-warning">{plain(skill.skill_name) || skill.id}</summary>
                            <p className="mt-1 text-sm">{plain(skill.skill_desc)}</p>
                        </details>)}
                    </div>}
                </section>}
            </div>
        </div>
    );
}
