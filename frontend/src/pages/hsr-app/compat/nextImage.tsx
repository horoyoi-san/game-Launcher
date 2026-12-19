import { forwardRef, type ComponentPropsWithoutRef } from "react";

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
    sizes,
    className,
    loading,
    ...props
}, ref) {
    const resolvedSrc = src.startsWith("/") && !src.startsWith("//") ? `/hsr${src}` : src;
    const resolvedClassName = [className, fill ? "absolute inset-0 h-full w-full" : ""].filter(Boolean).join(" ");

    return (
        <img
            {...props}
            ref={ref}
            src={resolvedSrc}
            sizes={sizes}
            loading={priority ? "eager" : loading}
            className={resolvedClassName}
        />
    );
});

export default NextImage;
