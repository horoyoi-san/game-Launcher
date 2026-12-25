import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import GameSelectionPage from "@/pages/gameSelection";

export const Route = createFileRoute("/games")({
    component: GamesRoutePage,
});

function GamesRoutePage() {
    const pathname = useRouterState({ select: (state) => state.location.pathname });

    return pathname.replace(/\/+$/, "") === "/games" ? <GameSelectionPage /> : <Outlet />;
}
