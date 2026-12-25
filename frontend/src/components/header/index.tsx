import { Link } from "@tanstack/react-router";
import useModalStore from "@/stores/modalStore";
import { Gamepad2, Minus, Settings, X } from "lucide-react";
import { AppService } from "@bindings/SilverWolf999-launcher/internal/app-service";
import { motion } from "motion/react";

export default function Header() {
    const { setIsOpenSettingModal } = useModalStore();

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
            <div className="fixed left-0 top-0 z-[70] flex h-full w-[76px] flex-col items-center border-r-2 border-cyan-300/40 bg-[#090b15]/95 py-5 shadow-[4px_0_0_rgba(250,77,255,0.12),0_0_28px_rgba(0,0,0,0.65)] backdrop-blur-xl">
                <Link to="/games" className="flex flex-col items-center gap-1 transition-transform hover:-translate-y-0.5">
                    <img src="/appicon.png" alt="Logo" className="z-[70] h-12 w-12 border-2 border-fuchsia-300/70 bg-black object-cover [image-rendering:pixelated]" />
                    <h1 className="text-center text-[8px] font-black leading-tight tracking-[0.08em] text-cyan-200 drop-shadow-[2px_2px_0_rgba(250,77,255,0.65)]">SILVER<br />WOLF 999</h1>
                </Link>

                <nav aria-label="เมนูหลัก" className="mt-8 flex flex-col items-center gap-3 text-white">
                    <Link
                        to="/games"
                        title="เลือกเกม"
                        aria-label="เลือกเกม"
                        aria-current="page"
                        className="grid size-11 place-items-center border border-cyan-200 bg-cyan-300/15 text-cyan-100 shadow-[2px_2px_0_rgba(250,77,255,0.45)]"
                    >
                        <Gamepad2 size={22} />
                    </Link>
                </nav>
            </div>

            <div className="fixed right-0 top-0 z-[70] flex items-center gap-1 border-b-2 border-l-2 border-cyan-300/40 bg-[#090b15] px-2 py-1.5 shadow-[-3px_3px_0_rgba(250,77,255,0.12)] backdrop-blur-xl">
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
        </>
    );
}
