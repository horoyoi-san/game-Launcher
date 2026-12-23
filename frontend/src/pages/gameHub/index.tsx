import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, BookOpen, Boxes, Gamepad2, Network, Sparkles, Wrench } from "lucide-react";
import { launcherGames } from "@/helper/games";

type Publisher = "hoyoverse" | "kuro";
type KuroCategory = "library" | "tools" | "systems";

const categories = [
    { id: "library", title: "Game Library", description: "เลือกเกมเพื่อจัดการ ดาวน์โหลด และเปิดเกม", icon: BookOpen, to: "/game-library" },
    { id: "tools", title: "Game Tools", description: "รวมเครื่องมือที่ใช้กับเกมของค่ายนี้", icon: Wrench, to: "/game-tools" },
    { id: "systems", title: "Game Systems", description: "ตั้งค่าและจัดการระบบเฉพาะของแต่ละเกม", icon: Network, to: "/game-systems" },
] as const;

const publishers: Record<Publisher, { name: string; label: string; logo: string; description: string }> = {
    hoyoverse: {
        name: "HoYoverse",
        label: "HOYOVERSE",
        logo: "/brands/hoyoverse.jpg",
        description: "รวมเกมและเครื่องมือจาก HoYoverse ไว้ในที่เดียว",
    },
    kuro: {
        name: "KURO GAMES",
        label: "KURO GAMES",
        logo: "/brands/kuro-games.jpg",
        description: "พื้นที่สำหรับเกมและเครื่องมือของ Kuro Games",
    },
};

export default function GameHubPage() {
    const [publisher, setPublisher] = useState<Publisher | null>(null);
    const [kuroCategory, setKuroCategory] = useState<KuroCategory | null>(null);
    const selectedPublisher = publisher ? publishers[publisher] : null;
    const selectedKuroLabel = kuroCategory ? categories.find((category) => category.id === kuroCategory)?.title : "";

    return (
        <main className="fixed inset-0 z-0 overflow-hidden bg-[#070913] text-white">
            <div className="absolute inset-y-0 left-[76px] right-0 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_72%_20%,rgba(55,126,210,0.2),transparent_42%),radial-gradient(ellipse_at_18%_88%,rgba(153,73,199,0.15),transparent_42%),linear-gradient(145deg,#101526,#080a14_55%,#120d20)]" />
                <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(130,174,228,0.12)_1px,transparent_1px),linear-gradient(90deg,rgba(130,174,228,0.12)_1px,transparent_1px)] [background-size:42px_42px]" />

                <div className="relative mx-auto flex h-full w-full max-w-[1500px] flex-col px-5 pb-8 pt-24 sm:px-9 lg:px-14">
                    {selectedPublisher ? (
                        <>
                            <button type="button" onClick={() => { setPublisher(null); setKuroCategory(null); }} className="mb-8 flex w-fit items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-white/70 transition hover:border-cyan-200/40 hover:bg-cyan-200/[0.08] hover:text-white">
                                <ArrowLeft size={15} /> เลือกค่ายอื่น
                            </button>

                            {publisher === "kuro" && kuroCategory ? (
                                kuroCategory === "tools" ? (
                                    <section className="my-auto">
                                        <div className="mb-8 flex items-end justify-between gap-5">
                                            <div>
                                                <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.24em] text-cyan-200">KURO GAMES · GAME TOOLS</p>
                                                <h1 className="text-3xl font-black tracking-tight sm:text-5xl">เลือกเกม</h1>
                                                <p className="mt-3 text-sm text-white/60">เลือกเกมเพื่อเปิดเครื่องมือของเกมนั้น</p>
                                            </div>
                                            <span className="hidden text-xs text-white/40 sm:block">{launcherGames.filter((game) => game.publisher === "Kuro Games").length} GAME</span>
                                        </div>
                                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                            {launcherGames.filter((game) => game.publisher === "Kuro Games").map((game) => (
                                                <Link key={game.id} to="/game-tools/$gameId" params={{ gameId: game.id.toLowerCase() }} className="group relative flex min-h-56 overflow-hidden rounded-2xl border border-white/10 bg-[#101528]/80 p-5 text-left shadow-[0_15px_45px_rgba(0,0,0,0.2)] backdrop-blur-md transition hover:-translate-y-1 hover:border-cyan-100/40 hover:bg-[#151c34]/90">
                                                    <img src={game.icon} alt="" className="absolute inset-0 h-full w-full object-cover opacity-20 transition duration-300 group-hover:scale-105 group-hover:opacity-30" />
                                                    <div className="absolute inset-0 bg-gradient-to-t from-[#080b16] via-[#080b16]/75 to-transparent" />
                                                    <div className="relative mt-auto flex w-full items-end justify-between gap-4">
                                                        <span><span className="mb-2 block text-[9px] font-bold uppercase tracking-[.2em] text-cyan-200/75">KURO GAMES</span><b className="text-xl font-black">{game.name}</b></span>
                                                        <ArrowRight size={18} className="mb-1 shrink-0 text-cyan-100/55 transition group-hover:translate-x-1 group-hover:text-cyan-100" />
                                                    </div>
                                                </Link>
                                            ))}
                                        </div>
                                    </section>
                                ) : (
                                    <section className="mx-auto my-auto max-w-xl text-center">
                                        <img src={selectedPublisher.logo} alt="" className="mx-auto mb-7 h-24 w-24 rounded-2xl border border-white/15 object-cover shadow-[0_0_42px_rgba(76,183,255,0.18)]" />
                                        <p className="mb-3 text-[10px] font-extrabold uppercase tracking-[0.24em] text-cyan-200">KURO GAMES · {selectedKuroLabel}</p>
                                        <h1 className="text-3xl font-black tracking-tight sm:text-5xl">กำลังเตรียมพื้นที่เกม</h1>
                                        <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-white/60">เพิ่มเกมของ Kuro Games แล้วเกมนั้นจะแสดงใน {selectedKuroLabel} ของค่ายนี้</p>
                                        <button type="button" onClick={() => setKuroCategory(null)} className="mt-8 rounded-xl border border-cyan-200/35 bg-cyan-200/[0.08] px-5 py-3 text-sm font-bold text-cyan-50 transition hover:bg-cyan-200/[0.15]">กลับไปเลือกเมนู</button>
                                    </section>
                                )
                            ) : (
                                <>
                                    <div className="mb-9 flex items-center gap-5">
                                        <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl border border-cyan-100/20 bg-[#101526] shadow-[0_0_36px_rgba(71,166,246,0.16)] sm:size-20">
                                            <img src={selectedPublisher.logo} alt={`${selectedPublisher.name} logo`} className="h-full w-full object-contain p-2" />
                                        </div>
                                        <div>
                                            <p className="mb-2 text-[9px] font-extrabold uppercase tracking-[0.25em] text-cyan-200">PUBLISHER · {selectedPublisher.label}</p>
                                            <h1 className="text-3xl font-black tracking-tight sm:text-5xl">เลือกเมนูที่ต้องการ</h1>
                                            <p className="mt-2 text-xs text-white/55 sm:text-sm">เลือกหมวดการใช้งานของ {selectedPublisher.name}</p>
                                        </div>
                                    </div>

                                    <div className="grid gap-4 md:grid-cols-3">
                                        {categories.map(({ id, title, description, icon: Icon, to }) => {
                                            const card = (
                                                <>
                                                    <span className="mb-8 grid size-12 place-items-center rounded-xl border border-cyan-100/20 bg-cyan-300/[0.08] text-cyan-100 transition group-hover:border-cyan-100/50 group-hover:bg-cyan-300/[0.15]">
                                                        <Icon size={22} />
                                                    </span>
                                                    <span className="grid gap-2">
                                                        <b className="text-lg font-extrabold">{title}</b>
                                                        <small className="max-w-[250px] text-xs leading-5 text-white/55">{description}</small>
                                                    </span>
                                                    <ArrowRight size={18} className="absolute bottom-6 right-6 text-cyan-100/55 transition group-hover:translate-x-1 group-hover:text-cyan-100" />
                                                </>
                                            );
                                            const className = "group relative flex min-h-48 flex-col items-start rounded-2xl border border-white/10 bg-[#101528]/80 p-5 text-left shadow-[0_15px_45px_rgba(0,0,0,0.2)] backdrop-blur-md transition duration-200 hover:-translate-y-1 hover:border-cyan-100/40 hover:bg-[#151c34]/90";
                                            return publisher === "hoyoverse" ? (
                                                <Link key={id} to={to} className={className}>{card}</Link>
                                            ) : (
                                                <button key={id} type="button" onClick={() => setKuroCategory(id)} className={className}>{card}</button>
                                            );
                                        })}
                                    </div>
                                </>
                            )}
                        </>
                    ) : (
                        <>
                            <div className="mb-8 flex items-end justify-between gap-5">
                                <div>
                                    <p className="mb-3 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.25em] text-cyan-200"><Sparkles size={14} /> GAME CENTER</p>
                                    <h1 className="text-4xl font-black tracking-tight sm:text-6xl">เลือกค่ายเกม</h1>
                                    <p className="mt-3 max-w-xl text-sm leading-6 text-white/60">รวม Game Library, Game Tools และ Game Systems แยกตามค่าย เพื่อให้เพิ่มค่ายเกมใหม่ได้ง่าย</p>
                                </div>
                                <div className="hidden items-center gap-2 pb-2 text-[9px] font-bold uppercase tracking-[0.18em] text-white/35 sm:flex"><Boxes size={16} /> Publisher selector</div>
                            </div>

                            <div className="grid gap-4 md:grid-cols-2">
                                {(Object.entries(publishers) as [Publisher, (typeof publishers)[Publisher]][]).map(([id, item], index) => (
                                    <button key={id} type="button" onClick={() => setPublisher(id)} className="group relative flex min-h-64 items-center gap-6 overflow-hidden rounded-2xl border border-white/10 bg-[#101528]/75 p-6 text-left shadow-[0_20px_60px_rgba(0,0,0,0.25)] backdrop-blur-md transition duration-300 hover:-translate-y-1 hover:border-cyan-100/45 hover:bg-[#151c34]/90 sm:min-h-72 sm:p-8">
                                        <div className={`absolute -right-12 -top-16 size-56 rounded-full blur-3xl transition-opacity group-hover:opacity-90 ${index === 0 ? "bg-blue-500/15" : "bg-fuchsia-500/15"}`} />
                                        <span className="relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-white/15 bg-[#080b16] shadow-[0_0_35px_rgba(71,166,246,0.15)] sm:size-28">
                                            <img src={item.logo} alt={`${item.name} logo`} className="h-full w-full object-contain p-2" />
                                        </span>
                                        <span className="relative grid min-w-0 gap-3">
                                            <small className="text-[9px] font-extrabold uppercase tracking-[0.22em] text-cyan-200">GAME PUBLISHER · 0{index + 1}</small>
                                            <b className="text-2xl font-black tracking-tight sm:text-3xl">{item.name}</b>
                                            <span className="max-w-xs text-xs leading-5 text-white/55">{item.description}</span>
                                            <span className="mt-1 inline-flex items-center gap-2 text-xs font-bold text-cyan-100">เลือกค่ายนี้ <ArrowRight size={14} className="transition group-hover:translate-x-1" /></span>
                                        </span>
                                    </button>
                                ))}
                            </div>

                            <div className="mt-auto flex items-center gap-2 pt-8 text-[9px] font-semibold uppercase tracking-[0.16em] text-white/30"><Gamepad2 size={14} /> One launcher · multiple publishers · separate game spaces</div>
                        </>
                    )}
                </div>
            </div>
        </main>
    );
}
