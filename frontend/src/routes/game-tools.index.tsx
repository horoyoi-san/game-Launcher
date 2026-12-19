import { createFileRoute } from "@tanstack/react-router";
import GameSelectionPage from "@/pages/gameSelection";

export const Route = createFileRoute("/game-tools/")({
    component: () => <GameSelectionPage mode="tools" />,
});
