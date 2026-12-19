import { createFileRoute } from "@tanstack/react-router";
import GameSelectionPage from "@/pages/gameSelection";

export const Route = createFileRoute("/game-systems/")({
    component: () => <GameSelectionPage mode="systems" />,
});
