import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

const FRAME_WIDTH = 1280;
const FRAME_HEIGHT = 720;

export default function EidolonFrame({ children }: { children: ReactNode }) {
    const viewport = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(1);

    useLayoutEffect(() => {
        const element = viewport.current;
        if (!element) return;
        const resize = () => setScale(Math.min(
            element.clientWidth / FRAME_WIDTH,
            element.clientHeight / FRAME_HEIGHT,
            1,
        ));
        resize();
        const observer = new ResizeObserver(resize);
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    return (
        <div ref={viewport} className="relative h-full min-h-0 w-full overflow-hidden">
            <div
                className="absolute left-1/2 top-1/2 origin-center"
                style={{
                    width: FRAME_WIDTH,
                    height: FRAME_HEIGHT,
                    transform: `translate(-50%, -50%) scale(${scale})`,
                }}
            >
                {children}
            </div>
        </div>
    );
}
