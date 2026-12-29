"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import useUserDataStore from "@hsr/stores/userDataStore";
import { useTranslations } from "next-intl";
import { slotIconMap } from "../card/relicCard";
import useModelStore from '@hsr/stores/modelStore';
import { replaceByParam } from '@hsr/helper';
import useRelicMakerStore from '@hsr/stores/relicMakerStore';
import useCurrentDataStore from "@hsr/stores/currentDataStore";
import useDetailDataStore from "@hsr/stores/detailDataStore";
import { getLocaleName } from '@hsr/helper';
import useLocaleStore from "@hsr/stores/localeStore";
import { useShallow } from 'zustand/react/shallow';
import { Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { useRouter } from "next/navigation";
import { calcCharacterTotalStats } from "@hsr/helper/calcCharacterStats";

export default function RelicsInfo() {
  const router = useRouter();

  const { setSelectedRelicSlot, selectedRelicSlot } = useRelicMakerStore(
    useShallow((state) => ({
      setSelectedRelicSlot: state.setSelectedRelicSlot,
      selectedRelicSlot: state.selectedRelicSlot,
    }))
  )

  const {
    setIsOpenQuickView,
    setIsOpenManageProfiles,
  } = useModelStore(
    useShallow((state) => ({
      setIsOpenQuickView: state.setIsOpenQuickView,
      setIsOpenManageProfiles: state.setIsOpenManageProfiles,
    }))
  )
  const transI18n = useTranslations("DataPage")

  const getSlotName = (slot: string) => {
    const slotKey = slotIconMap[slot]?.key;
    return slotKey && transI18n.has(slotKey) ? transI18n(slotKey) : slot;
  };
  const { avatarSelected } = useCurrentDataStore(
    useShallow((state) => ({
      avatarSelected: state.avatarSelected,
    }))
  )
  const { mapRelicSet, subAffix, mainAffix, mapAvatar, mapLightCone } = useDetailDataStore(
    useShallow((state) => ({
      mapRelicSet: state.mapRelicSet,
      subAffix: state.subAffix,
      mainAffix: state.mainAffix,
      mapAvatar: state.mapAvatar,
      mapLightCone: state.mapLightCone,
    }))
  )
  const { locale } = useLocaleStore(
    useShallow((state) => ({
      locale: state.locale,
    }))
  )

  const userAvatar = useUserDataStore(state => state.avatars[avatarSelected?.ID ?? ""])
  const setAvatar = useUserDataStore(state => state.setAvatar)
  const currentProfile = userAvatar?.profileList?.[userAvatar.profileSelect] ?? userAvatar?.profileList?.[0]

  const relicStats = useMemo(() => calcCharacterTotalStats({
    avatarSelected,
    avatarData: userAvatar,
    avatarProfile: currentProfile,
    mapAvatar,
    mapLightCone,
    mainAffix,
    subAffix,
    mapRelicSet,
    transI18n,
  }), [avatarSelected, userAvatar, currentProfile, mapAvatar, mapLightCone, mainAffix, subAffix, mapRelicSet, transI18n])

  const [relicSlotToDelete, setRelicSlotToDelete] = useState<string | null>(null);

  const handleShow = (modalId: string) => {
    const modal = document.getElementById(modalId) as HTMLDialogElement | null;
    if (modal) {
      modal.classList.add("modal-open");
      modal.setAttribute("open", "true");
    }
  };

  const handleCloseModal = (modalId: string) => {
    const modal = document.getElementById(modalId) as HTMLDialogElement | null;
    if (modal) {
      modal.classList.remove("modal-open");
      modal.removeAttribute("open");
    }
  };


  const getRelic = useCallback((slot: string) => {
    const avatar = userAvatar;
    if (avatar) {
      const profile = avatar.profileList?.[avatar.profileSelect] ?? avatar.profileList?.[0];
      return profile?.relics?.[slot] || null;
    }
    return null;
  }, [userAvatar]);

  const handlerDeleteRelic = (slot: string) => {
    const avatar = userAvatar;
    if (avatar) {
      const profileIndex = avatar.profileSelect;
      const currentProfile = avatar.profileList?.[profileIndex];
      if (currentProfile) {
        const newRelics = { ...currentProfile.relics };
        delete newRelics[slot];
        const newProfileList = [...avatar.profileList];
        newProfileList[profileIndex] = {
          ...currentProfile,
          relics: newRelics,
        };
        setAvatar({
          ...avatar,
          profileList: newProfileList,
        });
      }
    }
  };

  const requestDeleteRelic = (slot: string) => {
    setRelicSlotToDelete(slot);
    handleShow("delete_relic_confirm_modal");
  };

  const handleConfirmDelete = () => {
    if (relicSlotToDelete) {
      handlerDeleteRelic(relicSlotToDelete);
      toast.success(transI18n("relicDeletedSuccessfully"));
      handleCloseModal("delete_relic_confirm_modal");
      setRelicSlotToDelete(null);
    }
  };

  const handleCancelDelete = () => {
    handleCloseModal("delete_relic_confirm_modal");
    setRelicSlotToDelete(null);
  };

  const handlerChangeRelic = (slot: string) => {
    setSelectedRelicSlot(slot)
    router.push(`/relic-picker?slot=${slot}`, { scroll: false })
  }

  const relicEffects = useMemo(() => {
    const avatar = userAvatar;
    const relicCount: { [key: string]: number } = {};
    const currentProfile = avatar?.profileList?.[avatar?.profileSelect] ?? avatar?.profileList?.[0];
    if (currentProfile?.relics) {
      for (const relic of Object.values(currentProfile.relics)) {
        if (relic) {
          relicCount[relic.relic_set_id] = (relicCount[relic.relic_set_id] || 0) + 1;
        }
      }
    }
    const listEffects: { key: string, count: number }[] = [];
    Object.entries(relicCount).forEach(([key, value]) => {
      if (value >= 2) {
        listEffects.push({ key: key, count: value });
      }
    });
    return listEffects;
  }, [userAvatar]);
  const hasEquippedRelics = Object.values(currentProfile?.relics ?? {}).some(Boolean);

  useEffect(() => {
    const handleEscKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (relicSlotToDelete) setRelicSlotToDelete(null);
      }
    };

    window.addEventListener('keydown', handleEscKey);
    return () => window.removeEventListener('keydown', handleEscKey);
  }, [relicSlotToDelete]);

  useEffect(() => {
    if (!selectedRelicSlot) {
      setSelectedRelicSlot("1");
    }
  }, [selectedRelicSlot, setSelectedRelicSlot]);

  const relicSlots = [
    { slot: "1", left: "26%", top: "18%" },
    { slot: "2", left: "19%", top: "72%" },
    { slot: "3", left: "70%", top: "80%" },
    { slot: "4", left: "80%", top: "27%" },
    { slot: "5", left: "58%", top: "64%" },
    { slot: "6", left: "50%", top: "46%" },
  ];

  return (
    <div className="relative h-[min(72dvh,calc(100dvh-8rem))] min-h-[20rem] w-full">
      <div className="absolute inset-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_clamp(220px,25%,320px)]">
        <div className="relative flex min-h-0 items-center justify-center">
          <div className="relative aspect-square w-full max-w-[740px] select-none lg:h-[90%] lg:w-auto lg:max-w-full lg:-translate-x-4">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[13%] rounded-full border-2 border-blue-100/90 shadow-[0_0_22px_rgba(147,197,253,0.8),inset_0_0_24px_rgba(96,165,250,0.3)]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[16%] rounded-full border border-white/20"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[17%] rounded-full bg-[radial-gradient(circle,rgb(159, 152, 49),rgb(133, 115, 14)_72%,transparent)]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 h-[38%] w-[38%] -translate-x-1/2 -translate-y-1/2"
            >
              {Array.from({ length: 82 }, (_, index) => {
                const angle = (index / 82) * Math.PI * 2;
                return (
                  <span
                    key={index}
                    className="absolute h-[18px] w-[2px] rounded-full bg-white shadow-[0_0_4px_rgba(255,255,255,1),0_0_10px_rgba(255,255,255,0.95),0_0_20px_rgba(255,255,255,0.75)]"
                    style={{
                      left: `${50 + Math.cos(angle) * 50}%`,
                      top: `${50 + Math.sin(angle) * 50}%`,
                      transform: `translate(-50%, -50%) rotate(${(angle * 180) / Math.PI + 90}deg)`,
                    }}
                  />
                );
              })}
            </div>
            {relicSlots.map(({ slot, left, top }) => {
              const equipped = getRelic(slot);
              const slotInfo = slotIconMap[slot];
              const isPlanarSphere = slot === "5";
              const isLinkRope = slot === "6";
              return (
                <div
                  key={slot}
                  className={`group absolute aspect-square -translate-x-1/2 -translate-y-1/2 ${
                    isPlanarSphere ? "z-20 w-[15%]" : isLinkRope ? "z-10 w-[35%]" : "w-[18%]"
                  }`}
                  style={{ left, top }}
                >
                  <button
                    type="button"
                    title={transI18n(slotInfo.key)}
                    aria-label={`${transI18n(slotInfo.key)}${equipped ? ` +${equipped.level}` : ""}`}
                    onClick={() => handlerChangeRelic(slot)}
                    className={`relative flex h-full w-full items-center justify-center rounded-full transition hover:scale-105 ${
                      isLinkRope || isPlanarSphere
                        ? "border-0 bg-transparent shadow-none"
                        : `border-[3px] ${
                            equipped
                              ? "border-amber-200/80 bg-slate-950/65 shadow-[0_0_18px_rgba(253,230,138,0.55)]"
                              : "border-amber-200/80 bg-slate-950/45 shadow-[0_0_14px_rgba(253,230,138,0.22)]"
                          }`
                    }`}
                  >
                    {equipped ? (
                      <Image
                        src={`${process.env.CDN_URL}/spriteoutput/relicfigures/iconrelic_${equipped.relic_set_id}_${slot}.webp`}
                        alt=""
                        width={64}
                        height={64}
                        unoptimized
                        className="h-[140%] w-[140%] max-w-none object-contain"
                      />
                    ) : (
                      <span className="text-3xl font-light text-white">+</span>
                    )}
                    <span className={`absolute ${isLinkRope ? "top-1/2 -translate-y-1/2" : "-bottom-8"} flex items-center gap-1 rounded-full bg-black/90 px-2 py-1 text-xs font-bold text-white shadow sm:text-base`}>
                      <span className="h-3 w-3 rounded-full border-2 border-amber-300 sm:h-4 sm:w-4 sm:border-[3px]" />
                      +{equipped?.level ?? 0}
                    </span>
                  </button>
                  {equipped && (
                    <button
                      type="button"
                      aria-label={transI18n("deleteRelic")}
                      title={transI18n("deleteRelic")}
                      onClick={(event) => {
                        event.stopPropagation();
                        requestDeleteRelic(slot);
                      }}
                      className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-rose-500 text-white opacity-0 shadow transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <aside className="hsr-lightcone-panel relative z-20 flex max-h-40 w-full flex-col overflow-hidden pt-1 text-right text-sm text-white sm:max-h-48 lg:absolute lg:bottom-20 lg:right-0 lg:top-0 lg:max-h-none lg:w-[clamp(220px,25%,320px)] lg:text-base">
          {(["HP", "ATK", "DEF"] as const).map((key) => {
            const stat = relicStats?.[key];
            return stat ? (
              <div key={key} className="hsr-side-stat-row flex items-center justify-between">
                <span className="flex items-center gap-2 uppercase">
                  <Image src={`${process.env.CDN_URL}/${stat.icon}`} alt="" width={22} height={22} unoptimized className="h-[22px] w-[22px] object-contain" />
                  {stat.name}
                </span>
                <span className="font-mono text-base">{Math.round(stat.value)}</span>
              </div>
            ) : null;
          })}
          <div className="mt-2 flex shrink-0 items-center gap-2 text-left text-lg font-semibold">
            <p className="shrink-0">{transI18n("setEffects")}</p>
            <span aria-hidden="true" className="h-px flex-1 bg-white/35" />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto text-left">
            {relicEffects.map((setEffect) => {
              const relicInfo = mapRelicSet[setEffect.key];
              if (!relicInfo) return null;
              return (
                <div key={setEffect.key} className="py-1.5">
                  <p className="text-base font-bold leading-snug text-amber-300">
                    {getLocaleName(locale, relicInfo.Name)} ({setEffect.count})
                  </p>
                  {Object.entries(relicInfo.Skills).map(([requireNum, value]) => {
                    if (Number(requireNum) > setEffect.count) return null;
                    return (
                      <p key={requireNum} className="mt-1 text-sm leading-[1.4] text-emerald-300">
                        {replaceByParam(getLocaleName(locale, value.Desc), value.Param || [])}
                      </p>
                    );
                  })}
                </div>
              );
            })}
            {!hasEquippedRelics && <p className="pt-2 text-white/60">{transI18n("noRelicEquipped")}</p>}
          </div>
        </aside>
      </div>

      <div className="absolute bottom-4 left-[calc(50%+38px)] z-30 flex -translate-x-1/2 items-center gap-2 sm:left-auto sm:right-0 sm:translate-x-0">
        <button
          type="button"
          onClick={() => setIsOpenManageProfiles(true)}
          className="h-8 whitespace-nowrap w-[min(6.5rem,25vw)] shrink-0 rounded-full border border-white/80 bg-white/90 px-2 text-xs font-semibold text-black shadow-sm hover:bg-white"
        >
          {transI18n("loadout")}
        </button>
        <button
          type="button"
          onClick={() => setIsOpenQuickView(true)}
          className="hidden h-8 w-28 whitespace-nowrap shrink-0 rounded-full border border-white/80 bg-white/90 px-2 text-xs font-semibold text-black shadow-sm hover:bg-white sm:inline-flex sm:items-center sm:justify-center"
        >
          {transI18n("quickView")}
        </button>
        <button
          type="button"
          onClick={() => router.push(`/relic-picker?slot=${selectedRelicSlot || "1"}`, { scroll: false })}
          className="h-8 whitespace-nowrap w-[min(9rem,30vw)] shrink-0 rounded-full border border-white/80 bg-white/90 px-2 text-xs font-semibold text-black shadow-sm hover:bg-white"
        >
          {transI18n("switch")}
        </button>
      </div>

      <dialog id="delete_relic_confirm_modal" className={`modal modal-bottom sm:modal-middle ${relicSlotToDelete ? "modal-open" : ""}`} open={Boolean(relicSlotToDelete)}>
        <div className="modal-box hsr-menu-panel max-w-md p-6 overflow-hidden relative">
          <div className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-32 h-32 bg-rose-500/15 rounded-full" />

          <div className="relative z-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-400 border border-rose-500/30 flex items-center justify-center mx-auto shadow-[0_0_20px_rgba(244,63,94,0.2)]">
              <Trash2 className="w-6 h-6 stroke-[1.75]" />
            </div>

            <div className="space-y-1.5">
              <h3 className="font-black text-lg text-base-content tracking-tight">
                {transI18n("deleteRelic")}
              </h3>
              <p className="text-xs sm:text-sm text-base-content/70 leading-relaxed">
                {transI18n("deleteRelicConfirm")}{" "}
                <span className="font-bold text-amber-400 capitalize font-mono">
                  {relicSlotToDelete ? getSlotName(relicSlotToDelete) : ""}
                </span>
                ?
              </p>
            </div>

            {relicSlotToDelete && getRelic(relicSlotToDelete) && (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-base-200/70 border border-white/10 text-left">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-base-300/60 border border-amber-500/30 shrink-0">
                  <Image
                    src={`${process.env.CDN_URL}/spriteoutput/relicfigures/iconrelic_${getRelic(relicSlotToDelete)?.relic_set_id}_${relicSlotToDelete}.webp`}
                    alt={transI18n("relic")}
                    unoptimized
                    width={36}
                    height={36}
                    className="w-7 h-7 object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-base-content truncate">
                    {getLocaleName(locale, mapRelicSet[getRelic(relicSlotToDelete)?.relic_set_id || ""]?.Name)}
                  </p>
                  <p className="text-[11px] text-base-content/60 font-mono">
                    +{getRelic(relicSlotToDelete)?.level} &bull; <span>{relicSlotToDelete ? getSlotName(relicSlotToDelete) : ""}</span>
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleCancelDelete}
                className="flex-1 h-10 px-4 rounded-xl font-bold text-xs sm:text-sm bg-base-200 hover:bg-base-300 text-base-content/80 hover:text-base-content border border-white/10 transition-all cursor-pointer"
              >
                {transI18n("cancel")}
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="flex-1 h-10 px-4 rounded-xl font-bold text-xs sm:text-sm bg-linear-to-r from-rose-500 to-red-600 hover:from-rose-400 hover:to-red-500 text-white shadow-md shadow-rose-500/25 hover:shadow-rose-500/40 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{transI18n("confirmDelete")}</span>
              </button>
            </div>
          </div>
        </div>
        <div className="modal-backdrop bg-black/60 cursor-pointer" onClick={handleCancelDelete} />
      </dialog>
    </div>
  );
}
