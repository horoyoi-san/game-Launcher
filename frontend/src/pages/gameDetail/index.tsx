import { useEffect } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft, Gamepad2 } from "lucide-react";
import { launcherGames } from "@/helper/games";
import useGameSelectionStore from "@/stores/gameSelectionStore";
import HkrpgWorkspace from "@/features/hkrpg/HkrpgWorkspace";

export default function GameDetailPage() {
    const { gameId } = useParams({ from: "/games/$gameId" });
    const game = launcherGames.find((item) => item.id.toLowerCase() === gameId.toLowerCase());
    const setSelectedGameId = useGameSelectionStore((state) => state.setSelectedGameId);

    useEffect(() => {
        if (game) setSelectedGameId(game.id);
    }, [game, setSelectedGameId]);

    if (!game) return null;

    return (
        <main className="fixed inset-0 z-0 overflow-hidden bg-[#080913] text-white">
            <div className="absolute inset-y-0 left-[76px] right-0 flex flex-col bg-[#080913] pt-[52px]">
                <header className="flex h-14 shrink-0 items-center gap-4 border-b border-cyan-200/20 bg-[#090b15]/95 px-5 sm:px-8">
                    <Link
                        to="/games"
                        aria-label="กลับไปหน้าเลือกเกม"
                        className="grid size-9 shrink-0 place-items-center border border-white/20 text-white/70 transition hover:border-cyan-200/60 hover:text-cyan-100"
                    >
                        <ArrowLeft size={18} />
                    </Link>
                    <img src={game.icon} alt="" className="size-8 rounded-sm object-cover" />
                    <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{game.name}</p>
                        <p className="text-[10px] uppercase tracking-[0.18em] text-white/45">Game workspace</p>
                    </div>
                </header>

                <section className="min-h-0 flex-1">
                    {game.id === "StarRail" ? (
                        <HkrpgWorkspace />
                    ) : (
                        <div className="flex h-full items-center justify-center p-6">
                            <div className="arcade-frame max-w-lg p-8 text-center">
                                <Gamepad2 size={30} className="mx-auto text-cyan-200" />
                                <h1 className="mt-4 text-xl font-bold">{game.name}</h1>
                                <p className="mt-3 text-sm leading-relaxed text-white/60">
                                    หน้าระบบของเกมนี้แยกจากเกมอื่น และยังไม่มีเครื่องมือเชื่อมต่อ
                                </p>
                            </div>
                        </div>
                    )}
                </section>
            </div>
        </main>
    );
}
