import { useEffect, useRef, useState } from "react";

type LuckdrawModel = { skeleton: string; atlas: string };

export default function LuckdrawPreview({ model, name }: { model: LuckdrawModel; name: string }) {
    const hostRef = useRef<HTMLDivElement>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;
        let app: import("pixi.js").Application | undefined;
        let assets: typeof import("pixi.js").Assets | undefined;
        let spine: import("@pixi-spine/runtime-4.1").Spine | undefined;
        let resizeObserver: ResizeObserver | undefined;
        let assetsLoaded = false;
        let assetsReleased = false;
        let appDestroyed = false;

        const releaseAssets = async () => {
            if (!assets || !assetsLoaded || assetsReleased) return;
            assetsReleased = true;
            await Promise.all([
                assets.unload(model.skeleton),
                assets.unload(model.atlas),
            ]);
        };

        const initialize = async () => {
            const [{ Application, Assets }, { Spine }] = await Promise.all([
                import("pixi.js"),
                import("@pixi-spine/all-4.1"),
            ]);
            if (cancelled || !hostRef.current) return;

            assets = Assets;
            app = new Application({
                antialias: true,
                autoDensity: true,
                backgroundAlpha: 0,
                resolution: Math.min(window.devicePixelRatio || 1, 2),
                width: Math.max(hostRef.current.clientWidth, 1),
                height: Math.max(hostRef.current.clientHeight, 1),
            });
            if (cancelled || !hostRef.current) {
                app.destroy(true, true);
                app = undefined;
                return;
            }

            if (!(app.view instanceof HTMLCanvasElement)) throw new Error("The Pixi renderer did not create an HTML canvas.");
            hostRef.current.appendChild(app.view);
            const asset = await Assets.load<{ spineData: import("@pixi-spine/runtime-4.1").SkeletonData }>(model.skeleton);
            await Assets.load(model.atlas);
            assetsLoaded = true;
            if (cancelled) {
                await releaseAssets();
                return;
            }

            spine = new Spine(asset.spineData);
            const idleAnimation = spine.skeleton.data.animations[0];
            if (idleAnimation) spine.state.setAnimation(0, idleAnimation.name, true);
            app.stage.addChild(spine);

            const resize = () => {
                if (!app || !spine || !hostRef.current) return;
                const width = Math.max(hostRef.current.clientWidth, 1);
                const height = Math.max(hostRef.current.clientHeight, 1);
                app.renderer.resize(width, height);
                spine.scale.set(1);
                const bounds = spine.getLocalBounds();
                if (bounds.width <= 0 || bounds.height <= 0) return;
                const scale = Math.min((width - 32) / bounds.width, (height - 32) / bounds.height);
                spine.scale.set(scale);
                spine.position.set(
                    (width - bounds.width * scale) / 2 - bounds.x * scale,
                    (height - bounds.height * scale) / 2 - bounds.y * scale,
                );
            };
            resize();
            resizeObserver = new ResizeObserver(resize);
            resizeObserver.observe(hostRef.current);
            setLoading(false);
        };

        setLoading(true);
        setError("");
        void initialize().catch((reason: unknown) => {
            if (!cancelled) {
                setError(reason instanceof Error ? reason.message : String(reason));
                setLoading(false);
            }
        });

        return () => {
            cancelled = true;
            resizeObserver?.disconnect();
            if (app && !appDestroyed) {
                app.destroy(true, { children: true, texture: false, baseTexture: false });
                appDestroyed = true;
            }
            void releaseAssets().catch((reason: unknown) => console.error("Could not unload Luckdraw assets", reason));
        };
    }, [model.atlas, model.skeleton]);

    return <div ref={hostRef} role="img" aria-label={`${name} Luckdraw`} className="relative grid aspect-[1.12] max-h-[76vh] w-full place-items-center overflow-hidden bg-black/90">
        {loading && !error && <span className="absolute z-10 text-xs text-white/55">Loading Luckdraw…</span>}
        {error && <p role="alert" className="absolute inset-0 z-10 grid place-items-center p-4 text-center text-xs text-red-200">Could not render Luckdraw: {error}</p>}
    </div>;
}
