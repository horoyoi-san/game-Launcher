import { lazy, Suspense, type ComponentType } from "react";
import { ToastContainer } from "react-toastify";
import ActionBar from "@hsr/components/actionBar";
import AvatarBar from "@hsr/components/avatarBar";
import CharacterCatalogDrawer from "@hsr/components/characterCatalogDrawer";
import Footer from "@hsr/components/footer";
import Header from "@hsr/components/header";
import PageNavigationRegion from "@hsr/components/pageNavigation/region";
import QueryProviderWrapper from "@hsr/components/queryProvider";
import ClientDataFetcher from "@hsr/components/clientDataFetcher";
import { ClientThemeWrapper, ThemeProvider } from "@hsr/components/themeController";
import { HsrNavigationProvider, usePathname, useSearchParams } from "@hsr/compat/navigation";
import "./hsr-global.css";
import "./hsr-responsive.css";

const pages: Record<string, React.LazyExoticComponent<ComponentType>> = {
    "/": lazy(() => import("@hsr/app/page")),
    "/eidolons-info": lazy(() => import("@hsr/app/eidolons-info/page")),
    "/lightcone": lazy(() => import("@hsr/app/lightcone/page")),
    "/lightcone-picker": lazy(() => import("@hsr/app/lightcone-picker/page")),
    "/monster-setting": lazy(() => import("@hsr/app/monster-setting/page")),
    "/relic-maker": lazy(() => import("@hsr/app/relic-maker/page")),
    "/relic-picker": lazy(() => import("@hsr/app/relic-picker/page")),
    "/relics-info": lazy(() => import("@hsr/app/relics-info/page")),
    "/settings": lazy(() => import("@hsr/app/settings/page")),
    "/showcase-card": lazy(() => import("@hsr/app/showcase-card/page")),
    "/skills-info": lazy(() => import("@hsr/app/skills-info/page")),
};

function PageContent() {
    const pathname = usePathname();
    const search = useSearchParams().toString();
    const Page = pages[pathname] ?? pages["/"];

    return (
        <Suspense fallback={<div role="status" className="p-6 text-sm text-base-content/70">Loading Star Rail tools...</div>}>
            <Page key={`${pathname}?${search}`} />
        </Suspense>
    );
}

function HsrLayout() {
    return (
        <div className="hsr-app bg-ambient-mesh flex h-dvh w-full flex-col overflow-hidden text-base-content">
            <Header />
            <main className="flex min-h-0 w-full flex-1 overflow-hidden">
                <PageNavigationRegion />
                <section className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
                    <div className="detail-avatar-strip min-h-[160px] w-full shrink-0 bg-transparent">
                        <AvatarBar layout="strip" />
                    </div>
                    <ActionBar />
                    <div data-page-scroll className="flex min-h-0 flex-1 flex-col justify-between overflow-y-auto px-3 pb-16 pt-1 sm:px-4 sm:pb-3 lg:px-6 xl:px-10">
                        <div>
                            <PageContent />
                        </div>
                        <Footer />
                    </div>
                </section>
            </main>
            <CharacterCatalogDrawer />
            <ToastContainer
                position="top-right"
                autoClose={2500}
                hideProgressBar={false}
                newestOnTop
                closeOnClick
                rtl={false}
                pauseOnFocusLoss
                draggable
                pauseOnHover
                theme="colored"
            />
        </div>
    );
}

export default function HsrApp() {
    return (
        <main className="hsr-app-shell fixed inset-y-0 right-0 z-0 overflow-hidden bg-[#080e1f]">
            <HsrNavigationProvider>
                <QueryProviderWrapper>
                    <ThemeProvider>
                        <ClientThemeWrapper>
                            <ClientDataFetcher>
                                <HsrLayout />
                            </ClientDataFetcher>
                        </ClientThemeWrapper>
                    </ThemeProvider>
                </QueryProviderWrapper>
            </HsrNavigationProvider>
        </main>
    );
}
