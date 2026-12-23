import { useEffect } from "react";

type LuckdrawModel = { skeleton: string; atlas: string };

const snapshotCache = new Map<string, string>();

export default function LuckdrawSnapshot({
    model,
    name,
    onReady,
}: {
    model: LuckdrawModel;
    name: string;
    onReady: (src: string) => void;
}) {
    useEffect(() => {
        let cancelled = false;
        let app: import("pixi.js").Application | undefined;
        let assets: typeof import("pixi.js").Assets | undefined;
        let assetsLoaded = false;
        let assetsReleased = false;

        const releaseAssets = async () => {
            if (!assets || !assetsLoaded || assetsReleased) return;
            assetsReleased = true;
            await Promise.all([assets.unload(model.skeleton), assets.unload(model.atlas)]);
        };

        const initialize = async () => {
            const cacheKey = `${model.skeleton}|${model.atlas}`;
            const cached = snapshotCache.get(cacheKey);
            if (cached) {
                onReady(cached);
                return;
            }

            const [{ Application, Assets }, { Spine }] = await Promise.all([
                import("pixi.js"),
                import("@pixi-spine/all-4.1"),
            ]);
            if (cancelled) return;

            assets = Assets;
            app = new Application({
                antialias: true,
                autoDensity: true,
                backgroundAlpha: 0,
                preserveDrawingBuffer: true,
                height: 1024,
                resolution: 1,
                width: 1024,
            });
            const asset = await Assets.load<{ spineData: import("@pixi-spine/runtime-4.1").SkeletonData }>(model.skeleton);
            await Assets.load(model.atlas);
            assetsLoaded = true;
            if (cancelled) {
                await releaseAssets();
                return;
            }

            const spine = new Spine(asset.spineData);
            const idleAnimation = spine.skeleton.data.animations[0];
            if (idleAnimation) spine.state.setAnimation(0, idleAnimation.name, true);
            app.stage.addChild(spine);

            const bounds = spine.getLocalBounds();
            if (bounds.width <= 0 || bounds.height <= 0) throw new Error(`The ${name} Luckdraw model has no renderable bounds.`);
            const scale = Math.min(960 / bounds.width, 960 / bounds.height);
            spine.scale.set(scale);
            spine.position.set(512 - (bounds.x + bounds.width / 2) * scale, 512 - (bounds.y + bounds.height / 2) * scale);

            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
            if (cancelled) return;
            app.ticker.stop();
            app.renderer.render(app.stage);
            const src = app.view.toDataURL?.("image/png");
            if (!src) throw new Error(`Could not export a PNG for ${name}'s Luckdraw model.`);

            snapshotCache.set(cacheKey, src);
            if (snapshotCache.size > 8) {
                const oldest = snapshotCache.keys().next();
                if (!oldest.done) snapshotCache.delete(oldest.value);
            }
            onReady(src);
        };

        void initialize().catch((reason: unknown) => {
            if (!cancelled) console.error(`Could not create a static Luckdraw image for ${name}`, reason);
        });

        return () => {
            cancelled = true;
            app?.destroy(true, { children: true, texture: false, baseTexture: false });
            void releaseAssets().catch((reason: unknown) => console.error("Could not unload Luckdraw snapshot assets", reason));
        };
    }, [model.atlas, model.skeleton, name, onReady]);

    return null;
}
