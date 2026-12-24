import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { resolveHsrImageSource } from "../helper/getHsrImageUrl";

type NextImageProps = Omit<ComponentPropsWithoutRef<"img">, "src"> & {
    src: string;
    fill?: boolean;
    priority?: boolean;
    unoptimized?: boolean;
    quality?: number;
    placeholder?: "blur" | "empty";
    blurDataURL?: string;
    sizes?: string;
};

const NextImage = forwardRef<HTMLImageElement, NextImageProps>(function NextImage({
    src,
    fill,
    priority,
    unoptimized: _unoptimized,
    quality: _quality,
    placeholder: _placeholder,
    blurDataURL: _blurDataURL,
    onError,
    sizes,
    className,
    loading,
    ...props
}, ref) {
    const imageSource = resolveHsrImageSource(src);
    const resolvedSrc = imageSource.src.startsWith("/") && !imageSource.src.startsWith("//") && !imageSource.src.startsWith("/hsr/")
        ? `/hsr${imageSource.src}`
        : imageSource.src;
    const resolvedClassName = [className, fill ? "absolute inset-0 h-full w-full" : ""].filter(Boolean).join(" ");

    return (
        <img
            {...props}
            ref={ref}
            src={resolvedSrc}
            onError={(event) => {
                const srcBeforeHandler = event.currentTarget.src;
                onError?.(event);
                const fallback = resolveHsrImageSource(event.currentTarget.src).fallback ?? imageSource.fallback;
                if (
                    !fallback
                    || event.defaultPrevented
                    || event.currentTarget.src !== srcBeforeHandler
                    || event.currentTarget.dataset.hsrFallbackApplied === "true"
                ) return;
                event.currentTarget.dataset.hsrFallbackApplied = "true";
                event.currentTarget.src = fallback;
            }}
            sizes={sizes}
            loading={priority ? "eager" : loading}
            className={resolvedClassName}
        />
    );
});

export default NextImage;
