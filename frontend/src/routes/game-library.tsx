import { createFileRoute } from "@tanstack/react-router";
import GameSelectionPage from "@/pages/gameSelection";

export const Route = createFileRoute("/game-library")({
    component: () => <GameSelectionPage mode="library" />,
});
