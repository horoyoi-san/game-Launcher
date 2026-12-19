import { createFileRoute } from "@tanstack/react-router";
import GameSelectionPage from "@/pages/gameSelection";

export const Route = createFileRoute("/games")({
    component: () => <GameSelectionPage mode="library" />,
});
