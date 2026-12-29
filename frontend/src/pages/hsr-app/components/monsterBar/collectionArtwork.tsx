import { useState } from "react";
import { ImageOff } from "lucide-react";
import { resolveHsrImageSource } from "@hsr/helper/getHsrImageUrl";

export function nanokaImagePath(value?: string) {
    return value?.replace(/^SpriteOutput\//i, "spriteoutput/").replace(/\.png$/i, ".webp").toLowerCase();
}

function ArtworkImage({ src, className }: { src: string; className: string }) {
    const source = resolveHsrImageSource(src);
    const [attempt, setAttempt] = useState(0);
    if (attempt > 0 && (!source.fallback || attempt > 1)) {
        return <span className={`grid place-items-center bg-base-300 text-base-content/45 ${className}`}><ImageOff className="h-1/3 w-1/3" /></span>;
    }
    return <img src={attempt ? source.fallback : source.src} alt="" loading="lazy"
        className={className} onError={() => setAttempt(value => value + 1)} />;
}

export function CollectionArtwork({ src, className = "" }: { src?: string; className?: string }) {
    if (!src) return <span className={`grid place-items-center bg-base-300 text-base-content/45 ${className}`}><ImageOff className="h-1/3 w-1/3" /></span>;
    return <ArtworkImage key={src} src={src} className={className} />;
}
