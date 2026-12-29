import type { OdysseyConfigStore, OdysseyDetail } from "@hsr/types";

export const emptyOdysseyConfig: OdysseyConfigStore = {
    event_id: 0, difficulty_id: 0, level_id: 0, stage_id: 0,
    fortune_ids: [], benediction_ids: [], blessings: [], monsters: [], cycle_count: 30,
};

// The Nanoka stage IDs and effect IDs are retained for compatible exports.
export function deriveOdysseyConfig(config: OdysseyConfigStore, detail: OdysseyDetail): OdysseyConfigStore {
    const difficulty = detail.difficulty?.find(row => row.id === config.difficulty_id) ?? detail.difficulty?.[0];
    const level = difficulty?.level?.find(row => row.id === config.level_id) ?? difficulty?.level?.[0];
    const event = level?.event_id_list?.find(row => row.stage_id === config.stage_id) ?? level?.event_id_list?.[0];
    const fortuneIds = [...new Set(config.fortune_ids)].filter(id => detail.fortune?.some(row => row.id === id));
    const benedictionIds = [...new Set(config.benediction_ids)].filter(id => detail.benediction?.some(row => row.id === id));
    const buffs = [...(level?.buff ?? []).map(row => row.id), ...fortuneIds, ...benedictionIds];
    const next: OdysseyConfigStore = {
        ...config, event_id: detail.id, difficulty_id: difficulty?.id ?? 0, level_id: level?.id ?? 0,
        stage_id: event?.stage_id ?? 0, fortune_ids: fortuneIds, benediction_ids: benedictionIds,
        blessings: [...new Set(buffs)].map(id => ({ id, level: 1 })),
        monsters: (event?.monster_list ?? []).map(wave => Object.values(wave)
            .filter(id => Number.isSafeInteger(id) && id > 0)
            .map(monster_id => ({ monster_id, level: event!.level, amount: 1 }))),
    };
    return JSON.stringify(next) === JSON.stringify(config) ? config : next;
}
