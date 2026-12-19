import { Link, useRouterState } from "@tanstack/react-router";
import useModalStore from "@/stores/modalStore";
import { BookOpen, Gamepad2, GitCompareArrows, Grid2X2, Home, Images, Minus, Network, Settings, X } from "lucide-react";
import { AppService } from "@bindings/SilverWolf999-launcher/internal/app-service";
import { motion } from "motion/react";
import usePanelStore from "@/stores/panelStore";
import { launcherGames } from "@/helper/games";
import useGameSelectionStore from "@/stores/gameSelectionStore";

export default function Header() {
    const { setIsOpenSettingModal } = useModalStore();
    const { setActiveUrl, setShowPanel, setIsMinimized } = usePanelStore();
    const pathname = useRouterState({ select: (state) => state.location.pathname });
    const selectedLibraryGameId = useGameSelectionStore((state) => state.selectedLibraryGameId);
    const selectedToolsGameId = useGameSelectionStore((state) => state.selectedToolsGameId);
    const selectedSystemsGameId = useGameSelectionStore((state) => state.selectedSystemsGameId);
    const isGameToolsPage = pathname.startsWith("/game-tools");
    const isGameSystemsPage = pathname.startsWith("/game-systems");
    const isUpdateToolsPage = ["/update-tools", "/diff", "/legacy-diff"].includes(pathname);
    const routeGame = launcherGames.find((game) => game.route === pathname);
    const libraryGame = routeGame ?? launcherGames.find((game) => game.id === selectedLibraryGameId);
    const isLibraryGamePage = pathname === "/games" || routeGame !== undefined;
    const activeGameId = isGameToolsPage && pathname !== "/game-tools"
        ? pathname.slice("/game-tools/".length)
        : isGameToolsPage
            ? selectedToolsGameId
            : isGameSystemsPage && pathname !== "/game-systems"
                ? pathname.slice("/game-systems/".length)
                : isGameSystemsPage
                    ? selectedSystemsGameId
                    : "";
    const activeGame = launcherGames.find((game) => game.id.toLowerCase() === activeGameId.toLowerCase());
    if (pathname === "/hkrpg-systems" || pathname.toLowerCase().startsWith("/game-systems/zenless")) return null;

    const controlButtons = [
        {
            icon: <Settings className="w-7 h-7 text-white" />,
            action: () => setIsOpenSettingModal(true),
            tip: "Settings",
            hover: { rotate: 20, color: "#e343e9" },
        },
        {
            icon: <Minus className="w-7 h-7 text-white" />,
            action: () => AppService.MinimizeApp(),
            tip: "Minimize",
            hover: { rotate: 20, color: "#e343e9" },
        },
        {
            icon: <X className="w-7 h-7 text-white" />,
            action: () => AppService.CloseApp(),
            tip: "Close",
            hover: { color: "#e343e9", rotate: -10 },
        },
    ];

    return (
        <>
            {/* Sidebar ด้านซ้าย */}
            <div className="fixed left-0 top-0 z-[70] flex h-full w-[76px] flex-col items-center justify-between border-r-2 border-cyan-300/40 bg-[#090b15]/95 py-5 shadow-[4px_0_0_rgba(250,77,255,0.12),0_0_28px_rgba(0,0,0,0.65)] backdrop-blur-xl">
                <div className="flex flex-col items-center gap-2">
                    <Link to="/" className="flex flex-col items-center gap-1 transition-transform hover:-translate-y-0.5">
                        <img src="/appicon.png" alt="Logo" className="z-[70] h-12 w-12 border-2 border-fuchsia-300/70 bg-black object-cover [image-rendering:pixelated]" />
                        <h1 className="text-center text-[8px] font-black leading-tight tracking-[0.08em] text-cyan-200 drop-shadow-[2px_2px_0_rgba(250,77,255,0.65)]">SILVER<br />WOLF 999</h1>
                    </Link>
                </div>

                <div className="mt-8 flex flex-col items-center gap-3 text-white">
                    <Link to="/" title="Home" aria-label="Home" className={`grid size-11 place-items-center border transition-colors ${pathname === "/" ? "border-cyan-200 bg-cyan-300/15 text-cyan-100 shadow-[2px_2px_0_rgba(250,77,255,0.45)]" : "border-transparent text-white/65 hover:border-white/20 hover:bg-white/5 hover:text-cyan-200"}`}><Home size={22} /></Link>

                    <Link
                        to="/games"
                        title="Game library"
                        aria-label="Game library"
                        className={`grid size-11 place-items-center border transition-colors ${isLibraryGamePage ? "border-cyan-200 bg-cyan-300/15 text-cyan-100 shadow-[2px_2px_0_rgba(250,77,255,0.45)]" : "border-transparent text-white/65 hover:border-white/20 hover:bg-white/5 hover:text-cyan-200"}`}
                    >
                        {isLibraryGamePage && libraryGame ? (
                            <img src={libraryGame.icon} alt="" className="size-7 rounded-sm object-cover" />
                        ) : (
                            <Grid2X2 size={24} />
                        )}
                    </Link>
                    <Link
                        to="/game-tools"
                        title="Game tools"
                        aria-label="Game tools"
                        className={`grid size-11 place-items-center border transition-colors ${pathname.startsWith("/game-tools") ? "border-cyan-200 bg-cyan-300/15 text-cyan-100 shadow-[2px_2px_0_rgba(250,77,255,0.45)]" : "border-transparent text-white/65 hover:border-white/20 hover:bg-white/5 hover:text-cyan-200"}`}
                    >
                        {activeGame ? (
                            <img src={activeGame.icon} alt="" className="size-7 rounded-sm object-cover" />
                        ) : (
                            <Gamepad2 size={20} />
                        )}
                    </Link>
                    <Link
                        to="/game-systems"
                        title="Game systems"
                        aria-label="Game systems"
                        className={`grid size-11 place-items-center border transition-colors ${isGameSystemsPage ? "border-cyan-200 bg-cyan-300/15 text-cyan-100 shadow-[2px_2px_0_rgba(250,77,255,0.45)]" : "border-transparent text-white/65 hover:border-white/20 hover:bg-white/5 hover:text-cyan-200"}`}
                    >
                        {isGameSystemsPage && activeGame ? (
                            <img src={activeGame.icon} alt="" className="size-7 rounded-sm object-cover" />
                        ) : (
                            <Network size={20} />
                        )}
                    </Link>
                    <Link to="/update-tools" title="Game update tools" aria-label="Game update tools" className={`grid size-11 place-items-center border transition-colors ${isUpdateToolsPage ? "border-cyan-200 bg-cyan-300/15 text-cyan-100 shadow-[2px_2px_0_rgba(250,77,255,0.45)]" : "border-transparent text-white/65 hover:border-white/20 hover:bg-white/5 hover:text-cyan-200"}`}>
                        <GitCompareArrows size={20} />
                    </Link>
                    <button
                        onClick={() => {
                            setActiveUrl("https://nanoka.cc");
                            setShowPanel(true);
                            setIsMinimized(false);
                        }}
                        title="Nanoka"
                        aria-label="Nanoka"
                        className="grid size-11 place-items-center border border-transparent transition hover:border-white/20 hover:bg-white/5 hover:text-cyan-200"
                    >
                        <img
                            src="https://nanoka.cc/logo.svg"
                            alt="bg"
                            className="h-6 w-6 border border-fuchsia-200/30 object-cover"
                        />
                    </button>

                    <Link
                        to="/backgrounds"
                        title="Background gallery"
                        aria-label="Background gallery"
                        className={`grid size-11 place-items-center border transition-colors ${pathname === "/backgrounds" ? "border-cyan-200 bg-cyan-300/15 text-cyan-100 shadow-[2px_2px_0_rgba(250,77,255,0.45)]" : "border-transparent text-white/65 hover:border-white/20 hover:bg-white/5 hover:text-cyan-200"}`}
                    >
                        <Images size={20} />
                    </Link>

                    <Link to="/howto" title="How to" aria-label="How to" className={`grid size-11 place-items-center border transition-colors ${pathname === "/howto" ? "border-cyan-200 bg-cyan-300/15 text-cyan-100 shadow-[2px_2px_0_rgba(250,77,255,0.45)]" : "border-transparent text-white/65 hover:border-white/20 hover:bg-white/5 hover:text-cyan-200"}`}><BookOpen size={20} /></Link>
                </div>
            </div>

            {/* ปุ่มควบคุมด้านขวาบน */}
            {!isGameToolsPage && (
                <div className={`fixed right-0 top-0 z-[70] flex items-center gap-1 border-b-2 border-l-2 border-cyan-300/40 px-2 py-1.5 shadow-[-3px_3px_0_rgba(250,77,255,0.12)] backdrop-blur-xl ${pathname === "/games" ? "bg-[#090b15]" : "bg-[#090b15]/90"}`}>
                    {controlButtons.map((btn, i) => (
                        <motion.button
                            key={i}
                            whileHover={btn.hover}
                            transition={{ type: "spring" }}
                            onClick={btn.action}
                            className="grid size-9 place-items-center border border-transparent bg-transparent transition hover:border-fuchsia-300/50 hover:bg-fuchsia-300/10"
                            title={btn.tip}
                        >
                            {btn.icon}
                        </motion.button>
                    ))}
                </div>
            )}
        </>
    );
}
