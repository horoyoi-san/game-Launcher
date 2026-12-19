import { Link } from "@tanstack/react-router";
import { ArrowRight, FileArchive, GitCompareArrows } from "lucide-react";

const utilities = [
    {
        to: "/diff" as const,
        name: "ZIP / Ziff Patch Utility",
        title: "Apply game patch",
        description: "Choose a game installation and a patch archive to update local game files.",
        detail: "Supports .zip, .7z and .ziff patch files",
        icon: FileArchive,
        accent: "cyan",
    },
    {
        to: "/legacy-diff" as const,
        name: "Legacy Diff Utility",
        title: "Update Honkai: Star Rail",
        description: "Apply a local diff archive to your Star Rail installation with version checks.",
        detail: "Validates the game folder and diff archive",
        icon: GitCompareArrows,
        accent: "fuchsia",
    },
];

export default function UpdateToolsPage() {
    return (
        <main className="fixed inset-0 z-0 overflow-y-auto bg-[#080913] text-white">
            <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_72%_28%,rgba(28,92,122,0.2),transparent_42%),radial-gradient(ellipse_at_30%_80%,rgba(113,35,111,0.13),transparent_45%),linear-gradient(135deg,#080913,#10121d_55%,#090a13)]" />
            <div className="pointer-events-none fixed inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(140,180,210,0.12)_1px,transparent_1px),linear-gradient(90deg,rgba(140,180,210,0.12)_1px,transparent_1px)] [background-size:32px_32px]" />

            <div className="relative min-h-full pl-[76px]">
                <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-center px-5 pb-10 pt-24 sm:px-9 lg:px-12">
                    <header className="mb-8 sm:mb-10">
                        <div className="mb-4 inline-flex items-center gap-2 border border-cyan-300/40 bg-cyan-300/5 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-200 sm:text-xs">
                            <GitCompareArrows size={14} />
                            Silver Wolf System · Game Update Tools
                        </div>
                        <h1 className="max-w-3xl font-mono text-3xl font-black uppercase tracking-tight text-white sm:text-4xl lg:text-5xl">
                            Choose a utility
                        </h1>
                        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/60 sm:text-base">
                            Select the update method you want to use. Each utility has its own guided workflow.
                        </p>
                    </header>

                    <section aria-label="Available update utilities" className="grid gap-4 md:grid-cols-2 md:gap-5">
                        {utilities.map((utility, index) => {
                            const Icon = utility.icon;
                            const isCyan = utility.accent === "cyan";
                            const accentBorder = isCyan ? "border-cyan-300/35 hover:border-cyan-200/75" : "border-fuchsia-300/35 hover:border-fuchsia-200/75";
                            const accentText = isCyan ? "text-cyan-200" : "text-fuchsia-200";
                            const accentBg = isCyan ? "bg-cyan-300/10" : "bg-fuchsia-300/10";
                            const hoverGlow = isCyan ? "group-hover:shadow-[0_0_32px_rgba(34,211,238,0.12)]" : "group-hover:shadow-[0_0_32px_rgba(232,121,249,0.12)]";

                            return (
                                <Link
                                    key={utility.to}
                                    to={utility.to}
                                    className={`group relative flex min-h-64 flex-col overflow-hidden border-2 bg-[#0e121c]/90 p-5 transition duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-200 sm:min-h-72 sm:p-7 ${accentBorder} ${hoverGlow}`}
                                >
                                    <div className={`absolute -right-10 -top-10 size-40 rounded-full blur-3xl transition-opacity group-hover:opacity-70 ${accentBg}`} />
                                    <div className="relative flex items-start justify-between gap-4">
                                        <span className={`grid size-12 shrink-0 place-items-center border ${accentBorder} ${accentBg} ${accentText}`}>
                                            <Icon size={22} />
                                        </span>
                                        <span className="font-mono text-xs font-bold tracking-[0.16em] text-white/35">
                                            0{index + 1}
                                        </span>
                                    </div>

                                    <div className="relative mt-7">
                                        <p className={`font-mono text-[10px] font-bold uppercase tracking-[0.18em] ${accentText}`}>
                                            {utility.name}
                                        </p>
                                        <h2 className="mt-2 font-mono text-xl font-black uppercase leading-tight text-white sm:text-2xl">
                                            {utility.title}
                                        </h2>
                                        <p className="mt-3 max-w-lg text-sm leading-relaxed text-white/60">
                                            {utility.description}
                                        </p>
                                    </div>

                                    <div className="relative mt-auto flex items-center justify-between gap-3 border-t border-white/10 pt-5">
                                        <span className="text-xs text-white/45">{utility.detail}</span>
                                        <span className={`inline-flex shrink-0 items-center gap-2 font-mono text-xs font-bold uppercase tracking-wide ${accentText}`}>
                                            Open utility <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
                                        </span>
                                    </div>
                                </Link>
                            );
                        })}
                    </section>
                </div>
            </div>
        </main>
    );
}
