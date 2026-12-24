const cdnRoot = process.env.CDN_URL?.replace(/\/+$/, "");
const fallbackByCdnUrl = new Map<string, string>();

export type HsrImageSource = {
    src: string;
    fallback?: string;
};

function getLocalAssetPath(imagePath: string): string | undefined {
    const localPathIndex = imagePath.indexOf("/hsr/assets/");
    return localPathIndex >= 0 ? imagePath.slice(localPathIndex) : undefined;
}

function getCdnPathForLocalAsset(localPath: string): string | undefined {
    const avatar = localPath.match(/^\/hsr\/assets\/avatars\/(\d+)\/(.+)$/);
    if (avatar) {
        const [, id, asset] = avatar;
        if (asset === "drawcard.webp") return `spriteoutput/avatardrawcard/${id}.webp`;
        if (asset === "cutin.webp") return `spriteoutput/avatarcutinfigures/${id}.webp`;
        if (asset === "gacharesult.webp") return `spriteoutput/avatardrawcardresult/${id}.webp`;
        if (asset === "round.webp") return `spriteoutput/avatarroundicon/avatar/${id}.webp`;
        if (asset === "head.webp") return `spriteoutput/avataricon/avatar/${id}.webp`;
        if (asset === "mini.webp") return `spriteoutput/avatarminiicon/${id}.webp`;
        if (asset === "team.webp") return `spriteoutput/avatariconteam/${id}.webp`;
        if (asset === "action.webp") return `spriteoutput/avatariconteam/${id}b.webp`;
        if (asset === "shop.webp") return `spriteoutput/avatarshopicon/avatar/${id}.webp`;

        const rank = asset.match(/^ranks\/(\d+)\.webp$/);
        if (rank) return `ui/ui3d/rank/_dependencies/textures/${id}/${id}_rank_${rank[1]}.webp`;

        const icon = asset.match(/^icons\/([^/]+)$/);
        if (icon) {
            const skillIcon = icon[1].match(/^skillicon_(\d+)_/i);
            return skillIcon
                ? `spriteoutput/skillicons/avatar/${skillIcon[1]}/${icon[1]}`
                : `spriteoutput/ui/avatar/icon/${icon[1]}`;
        }
    }

    const lightcone = localPath.match(/^\/hsr\/assets\/lightcones\/(\d+)\/(figure|thumbnail)\.webp$/);
    if (lightcone) {
        const [, id, type] = lightcone;
        return type === "figure"
            ? `spriteoutput/lightconemaxfigures/${id}.webp`
            : `spriteoutput/lightconemediumicon/${id}.webp`;
    }

    const relic = localPath.match(/^\/hsr\/assets\/relics\/(\d+)\/(icon|figure)\.webp$/);
    if (relic) {
        const [, id, type] = relic;
        return type === "icon"
            ? `spriteoutput/itemicon/${id}.webp`
            : `spriteoutput/itemfigures/${id}.webp`;
    }

    const relicPart = localPath.match(/^\/hsr\/assets\/relics\/sets\/(\d+)\/parts\/([1-6])\.webp$/);
    if (relicPart) {
        const [, setId, slot] = relicPart;
        return `spriteoutput/relicfigures/iconrelic_${setId}_${slot}.webp`;
    }

    return undefined;
}

function getLocalFallbackForCdnAsset(imagePath: string): string | undefined {
    const relicPart = imagePath.match(/(?:^|\/)spriteoutput\/relicfigures\/iconrelic_(\d+)_([1-6])\.webp(?:[?#].*)?$/i);
    if (relicPart) {
        const [, setId, slot] = relicPart;
        return `/hsr/assets/relics/sets/${setId}/parts/${slot}.webp`;
    }

    return undefined;
}

function normalizeSkillIconPath(imagePath: string): string {
    return imagePath.replace(
        /(^|\/)spriteoutput\/skillicons\/avatar\/\d+\/skillicon_(\d+)(_[^/?#]+)(?=[?#]|$)/i,
        (match, prefix: string, rawIconId: string, suffix: string) => {
            const iconId = Number(rawIconId);
            if (iconId < 10000) return match;
            const normalizedId = String(iconId - 10000);
            return `${prefix}spriteoutput/skillicons/avatar/${normalizedId}/skillicon_${rawIconId}${suffix}`;
        },
    );
}

export function resolveHsrImageSource(imagePath: string): HsrImageSource {
    const normalizedImagePath = normalizeSkillIconPath(imagePath);
    const localPath = getLocalAssetPath(normalizedImagePath);
    if (localPath) {
        const cdnPath = cdnRoot && getCdnPathForLocalAsset(localPath);
        if (cdnPath) {
            const src = `${cdnRoot}/${cdnPath}`;
            fallbackByCdnUrl.set(src, localPath);
            return { src, fallback: localPath };
        }
    }

    if (/^(?:https?:)?\/\//i.test(normalizedImagePath)) {
        return {
            src: normalizedImagePath,
            fallback: fallbackByCdnUrl.get(normalizedImagePath) ?? getLocalFallbackForCdnAsset(normalizedImagePath),
        };
    }

    const isLocalRootPath = normalizedImagePath.startsWith("/")
        && !normalizedImagePath.startsWith("/spriteoutput/")
        && !normalizedImagePath.startsWith("/ui/");
    const cdnPath = normalizedImagePath.replace(/^\/+/, "");
    const src = cdnRoot && !isLocalRootPath ? `${cdnRoot}/${cdnPath}` : normalizedImagePath;

    return {
        src,
        fallback: fallbackByCdnUrl.get(normalizedImagePath)
            ?? fallbackByCdnUrl.get(src)
            ?? getLocalFallbackForCdnAsset(src),
    };
}

export function getHsrImageUrl(imagePath: string | null | undefined): string {
    if (!imagePath) return "";
    return resolveHsrImageSource(imagePath).src;
}
