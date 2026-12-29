export type NanokaLanguage = "en" | "zh" | "ja" | "ko";
export type NanokaCollectionName = "maze" | "monster" | "odyssey" | "peak";

export interface NanokaCollection<T = unknown> {
    schemaVersion: number;
    sourceVersion: string;
    index: Record<string, Record<string, unknown>>;
    details: Record<string, Record<NanokaLanguage, T | null>>;
}

export interface OdysseyEffect {
    id: number;
    name: string | null;
    desc: string | null;
    param?: number[];
    tag?: string;
    level?: number;
}

export interface OdysseyStage {
    id: number;
    name: string | null;
    damage_type?: string[];
    buff?: OdysseyEffect[];
    debuff?: OdysseyEffect[];
    event_id_list?: {
        stage_id: number;
        level: number;
        hard_level_group?: number;
        elite_group?: number;
        monster_list?: (Record<string, number> | number[])[];
    }[];
}

export interface OdysseyDetail {
    id: number;
    name: string | null;
    begin_time: string;
    end_time: string;
    icon?: string;
    ban_path?: string[];
    ban_element?: string[];
    trial_avatar?: number[];
    exempt_avatar?: number[];
    fortune_avatar?: { id: number; level: number }[];
    fortune?: OdysseyEffect[];
    benediction?: OdysseyEffect[];
    difficulty?: { id: number; name: string | null; level?: OdysseyStage[] }[];
    reward?: { star: number; hcoin: number; item_list?: { id: number; name: string; count: number }[] }[];
    special_reward?: { star: number; hcoin: number; item_list?: { id: number; name: string; count: number }[] }[];
}

export interface NanokaMonsterVariant {
    id: number;
    elite_group?: number;
    hard_level_group?: number;
    stance_weak_list?: string[];
    damage_type_resistance?: { damage_type: string; value: number }[];
    skill_list?: { id: number; skill_name: string | null; skill_desc: string | null; damage_type?: string | null }[];
}

export interface NanokaMonsterDetail {
    id: number;
    name: string | null;
    desc: string | null;
    rank?: string;
    image_path?: string;
    hp_base?: number;
    attack_base?: number;
    defence_base?: number;
    speed_base?: number;
    stance_base?: number;
    child?: NanokaMonsterVariant[];
}
