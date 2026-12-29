import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { getAvatarListApi, getNanokaCollection } from "@hsr/lib/api";
import { getLocaleName, replaceByParam } from "@hsr/helper";
import type { OdysseyDetail, OdysseyEffect } from "../../types/nanokaCollection";
import type { AvatarDetail } from "@hsr/types";
import useLocaleStore from "@hsr/stores/localeStore";
import useDetailDataStore from "@hsr/stores/detailDataStore";
import useUserDataStore from "@hsr/stores/userDataStore";
import useConfigJsonStore from "@hsr/stores/configJsonStore";
import { deriveOdysseyConfig, emptyOdysseyConfig } from "@hsr/helper/odysseyConfig";
import type { OdysseyConfigStore } from "@hsr/types";
import { CollectionArtwork, nanokaImagePath } from "./collectionArtwork";
import MonsterCard from "./monsterCard";

const plain = (value: string | null | undefined, params?: number[]) =>
    replaceByParam(value ?? "", params).replace(/<[^>]*>/g, "");

function CharacterTile({ id, avatar, locale, level, selected, onSelect, disabled }: {
    id: number; avatar?: AvatarDetail; locale: string; level?: number;
    selected?: boolean; onSelect?: () => void; disabled?: boolean;
}) {
    const baseType = useDetailDataStore(state => state.baseType);
    const damageType = useDetailDataStore(state => state.damageType);
    const name = avatar ? getLocaleName(locale, avatar.Name) || String(id) : String(id);
    const content = <>
        <div className="relative">
            <CollectionArtwork src={avatar?.Image?.AvatarIconPath || avatar?.Image?.DefaultAvatarHeadIconPath}
                className="aspect-square w-full rounded-lg object-cover" />
            {level !== undefined && <span className="badge badge-warning badge-xs absolute bottom-1 right-1">Lv. {level}</span>}
        </div>
        <span className="block min-h-8 break-words text-xs font-semibold leading-tight" title={name}>{name}</span>
        <div className="flex h-5 items-center justify-center gap-1">
            {[baseType[avatar?.BaseType ?? ""]?.Icon, damageType[avatar?.DamageType ?? ""]?.Icon].filter(Boolean).map((icon, index) =>
                <CollectionArtwork key={index} src={icon} className="h-4 w-4 object-contain" />)}
        </div>
    </>;
    const style = `min-w-0 rounded-xl border p-1.5 text-center ${selected ? "border-warning bg-warning/15" : "border-base-content/15 bg-base-100/35"}`;
    return onSelect
        ? <button type="button" className={style} aria-pressed={!!selected} disabled={disabled} onClick={onSelect}>{content}</button>
        : <div className={style}>{content}</div>;
}

export default function OdysseyBar() {
    const t = useTranslations("DataPage");
    const locale = useLocaleStore(state => state.locale);
    const query = useQuery({
        queryKey: ["nanoka-collection", "odyssey"],
        queryFn: () => getNanokaCollection<OdysseyDetail>("odyssey"),
        staleTime: Infinity,
    });
    const avatars = useQuery({ queryKey: ["AvatarData"], queryFn: getAvatarListApi, staleTime: 1000 * 60 * 5 });
    const config = useUserDataStore(state => state.odyssey_config);
    const setConfig = useUserDataStore(state => state.setOdysseyConfig);
    const savedAvatars = useUserDataStore(state => state.avatars);
    const team = useConfigJsonStore(state => state.avatar_ids);
    const toggleAvatar = useConfigJsonStore(state => state.toggleAvatar);
    const clearTeam = useConfigJsonStore(state => state.clearTeam);
    const attacker = useConfigJsonStore(state => state.attacker_id);
    const setAttacker = useConfigJsonStore(state => state.setAttacker);
    const baseTypes = useDetailDataStore(state => state.baseType);
    const damageTypes = useDetailDataStore(state => state.damageType);
    const collection = query.data;
    const ids = Object.keys(collection?.index ?? {}).sort((a, b) => Number(b) - Number(a));
    const selectedId = ids.includes(String(config.event_id)) ? String(config.event_id) : ids[0];
    const language = locale === "zh" || locale === "ja" || locale === "ko" ? locale : "en";
    const localized = (id: string) => collection?.details[id]?.[language] ?? collection?.details[id]?.en;
    const detail = selectedId ? localized(selectedId) : undefined;
    const difficulty = detail?.difficulty?.find(row => row.id === config.difficulty_id) ?? detail?.difficulty?.[0];
    const stage = difficulty?.level?.find(row => row.id === config.level_id) ?? difficulty?.level?.[0];
    useEffect(() => {
        const source = selectedId ? collection?.details[selectedId]?.en : undefined;
        if (!source) return;
        const next = deriveOdysseyConfig(config, source);
        if (next !== config) setConfig(next);
    }, [collection, selectedId, config, setConfig]);
    const update = (patch: Partial<OdysseyConfigStore>) => {
        const next = { ...config, ...patch };
        const source = collection?.details[String(next.event_id)]?.en;
        if (source) setConfig(deriveOdysseyConfig(next, source));
    };
    const toggleTeam = (id: number) => { if (savedAvatars[String(id)]) toggleAvatar(id); };

    if (query.isPending) return <p className="py-4">{t("odyssey")}…</p>;
    if (query.isError || !detail) return (
        <div className="flex items-center gap-3 py-4">
            <span>{t("failedToLoadData", { type: t("odyssey") })}</span>
            <button type="button" className="btn btn-sm" onClick={() => query.refetch()} aria-label="Retry">↻</button>
        </div>
    );

    const effects = (title: string, rows: OdysseyEffect[] | undefined, kind: "fortune_ids" | "benediction_ids") => rows?.length ? (
        <section className="hsr-monster-surface space-y-3 rounded-2xl border border-base-content/15 p-4">
            <h2 className="text-lg font-semibold">{title}</h2>
            {[...new Set(rows.map(row => row.tag ?? ""))].map(tag => {
                const options = rows.filter(row => (row.tag ?? "") === tag);
                const selected = options.find(row => config[kind].includes(row.id));
                return <label key={tag} className="flex flex-col gap-1 text-sm">
                    <span className="font-semibold text-warning">{tag || title}</span>
                    <select className="select select-bordered w-full" value={selected?.id ?? 0} onChange={e => {
                        const remaining = config[kind].filter(id => !options.some(row => row.id === id));
                        const id = Number(e.target.value);
                        update({ [kind]: id ? [...remaining, id] : remaining });
                    }}>
                        <option value={0}>—</option>
                        {options.map(row => <option key={row.id} value={row.id}>{plain(row.name)} · Lv. {row.level ?? 1}</option>)}
                    </select>
                    {selected && <span className="text-base-content/75">{plain(selected.desc, selected.param)}</span>}
                </label>;
            })}
        </section>
    ) : null;

    const characterGroup = (title: string, rows: { id: number; level?: number }[], selectable: boolean) => rows.length > 0 && (
        <section className="hsr-monster-surface rounded-2xl border border-base-content/15 p-4">
            <h2 className="mb-3 text-lg font-semibold">{title} · {rows.length}</h2>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-7">
                {rows.map(({ id, level }) => <CharacterTile key={id} id={id} level={level} locale={locale}
                    avatar={avatars.data?.[String(id)]} selected={team.includes(id)}
                    onSelect={selectable ? () => toggleTeam(id) : undefined}
                    disabled={selectable && (!savedAvatars[String(id)] || team.length >= 4 && !team.includes(id))} />)}
            </div>
        </section>
    );

    return (
        <div className="space-y-4 py-4">
            <section className="hsr-monster-surface space-y-3 rounded-2xl border border-base-content/15 p-4">
                <select className="select select-bordered w-full" aria-label={t("odyssey")} value={selectedId ?? ""}
                    onChange={e => update({ ...emptyOdysseyConfig, event_id: Number(e.target.value) })}>
                    {ids.map(id => <option key={id} value={id}>{plain(localized(id)?.name) || id}</option>)}
                </select>
                <div className="flex items-center gap-3">
                    <CollectionArtwork src={nanokaImagePath(detail.icon)} className="h-16 w-16 rounded-xl object-contain" />
                    <div>
                        <h2 className="text-xl font-bold text-warning">{plain(detail.name)}</h2>
                        <p className="text-sm text-base-content/65">{detail.begin_time} – {detail.end_time}</p>
                    </div>
                </div>
                <div className="flex flex-wrap gap-4 text-sm">
                    {detail.ban_path?.length ? <div><strong>{t("bannedPaths")}</strong>
                        <div className="flex flex-wrap gap-2">{detail.ban_path.map(path => <span key={path} className="badge badge-outline gap-1">
                            <CollectionArtwork src={baseTypes[path]?.Icon} className="h-4 w-4 object-contain" />
                            {getLocaleName(locale, baseTypes[path]?.Text) || path}
                        </span>)}</div></div> : null}
                    {detail.ban_element?.length ? <div><strong>{t("bannedElements")}</strong>
                        <div className="flex flex-wrap gap-2">{detail.ban_element.map(element => <span key={element} className="badge badge-outline gap-1">
                            <CollectionArtwork src={damageTypes[element]?.Icon} className="h-4 w-4 object-contain" />
                            {getLocaleName(locale, damageTypes[element]?.Name) || element}
                        </span>)}</div></div> : null}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                    <label className="flex flex-col gap-1 text-sm">
                        {t("difficulty")}
                        <select className="select select-bordered w-full" value={difficulty?.id ?? ""}
                            onChange={e => update({ difficulty_id: Number(e.target.value), level_id: 0, stage_id: 0 })}>
                            {detail.difficulty?.map(row => <option key={row.id} value={row.id}>{plain(row.name)}</option>)}
                        </select>
                    </label>
                    <label className="flex flex-col gap-1 text-sm">
                        {t("stage")}
                        <select className="select select-bordered w-full" value={stage?.id ?? ""}
                            onChange={e => update({ level_id: Number(e.target.value), stage_id: 0 })}>
                            {difficulty?.level?.map(row => <option key={row.id} value={row.id}>{plain(row.name)}</option>)}
                        </select>
                    </label>
                </div>
                {(stage?.event_id_list?.length ?? 0) > 1 && <label className="flex flex-col gap-1 text-sm">
                    {t("stage")}
                    <select className="select select-bordered" value={config.stage_id} onChange={e => update({ stage_id: Number(e.target.value) })}>
                        {stage?.event_id_list?.map(row => <option key={row.stage_id} value={row.stage_id}>{row.stage_id}</option>)}
                    </select>
                </label>}
                <label className="flex flex-col gap-1 text-sm">
                    {t("cycleCount")}
                    <input className="input input-bordered" type="number" min={0} max={999} value={config.cycle_count}
                        onChange={e => update({ cycle_count: Math.min(999, Math.max(0, Math.floor(Number(e.target.value) || 0))) })} />
                </label>
                <p className="text-sm text-base-content/65">{t("odysseyExportHint")}</p>
                {!!stage?.buff?.length && <div className="space-y-1 text-sm">
                    {stage.buff.map(row => <p key={row.id}><strong className="text-warning">{plain(row.name)}</strong> · {plain(row.desc, row.param)}</p>)}
                </div>}
                {!!stage?.debuff?.length && <div className="space-y-1 text-sm">
                    {stage.debuff.map(row => <p key={row.id}><strong>{plain(row.name)}</strong> · {plain(row.desc, row.param)}</p>)}
                </div>}
            </section>
            <section className="hsr-monster-surface rounded-2xl border border-warning/25 p-4">
                <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold text-warning">{t("configJsonTeamLineup")} · {team.length}/4</h2>
                    <button type="button" className="btn btn-xs" onClick={clearTeam} disabled={!team.length}>{t("clear")}</button>
                </div>
                <p className="my-2 text-sm text-base-content/65">{t("odysseyTeamHint")}</p>
                {team.length > 0 && <div className="grid max-w-lg grid-cols-4 gap-2">
                    {team.map(id => <div key={id}>
                        <CharacterTile id={id} avatar={avatars.data?.[String(id)]} locale={locale} selected onSelect={() => toggleTeam(id)} />
                        <button type="button" className="btn btn-xs mt-1 w-full" onClick={() => setAttacker(id)}
                            aria-pressed={attacker === id}>{t("configJsonAttacker")}{attacker === id ? " ✓" : ""}</button>
                    </div>)}
                </div>}
            </section>
            {characterGroup(t("trialCharacters"), (detail.trial_avatar ?? []).map(id => ({ id })), true)}
            {characterGroup(t("exemptCharacters"), (detail.exempt_avatar ?? []).map(id => ({ id })), false)}
            {characterGroup(t("fortuneCharacters"), detail.fortune_avatar ?? [], true)}
            {characterGroup(t("selectedCharacters"), Object.keys(savedAvatars).map(id => ({ id: Number(id) })), true)}
            {stage?.event_id_list?.filter(event => event.stage_id === config.stage_id).map((event, index) => (
                <section key={index} className="hsr-monster-surface rounded-2xl border border-base-content/15 p-4">
                        <p className="font-semibold text-warning">{t("level")} {event.level}</p>
                        {event.monster_list?.map((wave, waveIndex) => {
                            const counts = Object.values(wave).reduce<Record<string, number>>((result, id) => {
                                if (id) result[id] = (result[id] ?? 0) + 1;
                                return result;
                            }, {});
                            return <div key={waveIndex} className="mt-3">
                                <h3 className="mb-2 font-semibold">{t("wave")} {waveIndex + 1}</h3>
                                <div className="flex flex-wrap gap-2">
                                    {Object.entries(counts).map(([id, count]) => <MonsterCard key={id} monsterId={id}
                                        count={count} level={event.level} eliteGroup={event.elite_group ?? 0}
                                        hardLevelGroup={event.hard_level_group ?? 0} locale={locale} />)}
                                </div>
                            </div>;
                        })}
                </section>
                ))}
            {effects(t("fortune"), detail.fortune, "fortune_ids")}
            {effects(t("benediction"), detail.benediction, "benediction_ids")}
            {[...(detail.reward ?? []), ...(detail.special_reward ?? [])].length > 0 && (
                <section className="hsr-monster-surface rounded-2xl border border-base-content/15 p-4">
                    <h2 className="mb-2 text-lg font-semibold">{t("rewards")}</h2>
                    {[...(detail.reward ?? []), ...(detail.special_reward ?? [])].map((reward, index) => (
                        <p key={index} className="text-sm">
                            {reward.star} ★ · {reward.hcoin}
                            <span className="mt-1 flex flex-wrap gap-2">
                                {reward.item_list?.map(item => <span key={item.id} className="flex items-center gap-1 rounded bg-base-100/50 p-1">
                                    <CollectionArtwork src={`spriteoutput/itemicon/${item.id}.webp`} className="h-8 w-8 object-contain" />
                                    {item.name} ×{item.count}
                                </span>)}
                            </span>
                        </p>
                    ))}
                </section>
            )}
        </div>
    );
}
