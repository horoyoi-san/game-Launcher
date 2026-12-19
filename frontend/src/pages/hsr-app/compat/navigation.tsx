import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

type HsrLocation = {
    pathname: string;
    search: string;
};

type HsrRouter = {
    push: (href: string, options?: { scroll?: boolean }) => void;
    replace: (href: string, options?: { scroll?: boolean }) => void;
    refresh: () => void;
    prefetch: (_href: string) => void;
    back: () => void;
};

type HsrNavigationValue = HsrLocation & {
    router: HsrRouter;
};

const HsrNavigationContext = createContext<HsrNavigationValue | null>(null);

export function HsrNavigationProvider({ children }: { children: ReactNode }) {
    const [location, setLocation] = useState<HsrLocation>({ pathname: "/", search: "" });
    const [previousLocations, setPreviousLocations] = useState<HsrLocation[]>([]);

    const navigate = useCallback((href: string, replace = false) => {
        const target = new URL(href, window.location.origin);
        const nextLocation = { pathname: target.pathname, search: target.search };
        if (replace) {
            setLocation(nextLocation);
        } else {
            setPreviousLocations((previous) => [...previous, location]);
            setLocation(nextLocation);
        }
    }, [location]);

    const back = useCallback(() => {
        const previous = previousLocations[previousLocations.length - 1];
        if (!previous) return;
        setPreviousLocations(previousLocations.slice(0, -1));
        setLocation(previous);
    }, [previousLocations]);

    const router = useMemo<HsrRouter>(() => ({
        push: (href) => navigate(href),
        replace: (href) => navigate(href, true),
        refresh: () => undefined,
        prefetch: () => undefined,
        back,
    }), [back, navigate]);

    const value = useMemo(() => ({ ...location, router }), [location, router]);

    return <HsrNavigationContext.Provider value={value}>{children}</HsrNavigationContext.Provider>;
}

function useHsrNavigation() {
    const navigation = useContext(HsrNavigationContext);
    if (!navigation) throw new Error("Honkai: Star Rail navigation must be used inside HsrNavigationProvider.");
    return navigation;
}

export function usePathname() {
    return useHsrNavigation().pathname;
}

export function useSearchParams() {
    return new URLSearchParams(useHsrNavigation().search);
}

export function useRouter() {
    return useHsrNavigation().router;
}
