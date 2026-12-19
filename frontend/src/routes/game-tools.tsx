import { Outlet, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/game-tools")({
    component: () => <Outlet />,
});
