/** Bind vertical mouse-wheel gestures to horizontal scrolling without moving the page. */
export function bindHorizontalWheelScroll(element: HTMLElement) {
    const handleWheel = (event: WheelEvent) => {
        if (element.scrollWidth <= element.clientWidth) return;

        const delta = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
        if (delta === 0) return;

        element.scrollLeft += delta;
        event.preventDefault();
    };

    element.addEventListener("wheel", handleWheel, { passive: false });
    return () => element.removeEventListener("wheel", handleWheel);
}
