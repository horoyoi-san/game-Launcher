import { createFileRoute, redirect } from "@tanstack/react-router";
import GameDetailPage from "@/pages/gameDetail";
import { launcherGames } from "@/helper/games";

export const Route = createFileRoute("/games/$gameId")({
    beforeLoad: ({ params }) => {
        const gameExists = launcherGames.some((game) => game.id.toLowerCase() === params.gameId.toLowerCase());
        if (!gameExists) throw redirect({ to: "/games" });
    },
    component: GameDetailPage,
});
