import { Navigate, createFileRoute } from "@tanstack/react-router";
import { launcherGames } from "@/helper/games";
import ZenlessSystemPage from "@/pages/zenlessSystem";

export const Route = createFileRoute("/game-systems/$gameId")({
    component: GameSystemPage,
});

function GameSystemPage() {
    const { gameId } = Route.useParams();
    const game = launcherGames.find((item) => item.id.toLowerCase() === gameId);

    if (game?.id === "Zenless") return <ZenlessSystemPage />;
    if (game?.id === "StarRail") return <Navigate to="/hkrpg-systems" />;

    return (
        <main className="fixed inset-0 z-0 ml-[76px] grid place-items-center overflow-hidden bg-[#080913] px-8 py-20 text-white">
            {game ? (
                <section className="relative z-10 flex max-w-xl items-center gap-5">
                    <img src={game.icon} alt="" className="size-20 rounded-xl border border-cyan-200/30 object-cover shadow-[0_0_24px_rgba(83,246,255,0.12)]" />
                    <div>
                        <p className="arcade-kicker">{game.name} · GAME SYSTEMS</p>
                        <h1 className="mt-2 text-2xl font-bold">{game.name}</h1>
                        <p className="mt-2 text-sm text-white/55">This game&apos;s systems will be added here later. Coming soon!</p>
                    </div>
                </section>
            ) : (
                <section className="relative z-10 text-center">
                    <h1 className="text-xl font-bold">Game not found</h1>
                    <p className="mt-2 text-sm text-white/55">Choose a game from the Game Systems menu.</p>
                </section>
            )}
        </main>
    );
}
