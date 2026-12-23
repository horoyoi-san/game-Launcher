import { createFileRoute } from "@tanstack/react-router";
import GameHubPage from "@/pages/gameHub";

export const Route = createFileRoute("/games")({
    component: GameHubPage,
});
