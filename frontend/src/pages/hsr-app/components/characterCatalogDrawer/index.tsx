"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Menu, Settings } from "lucide-react";
import { useTranslations } from "next-intl";
import AvatarBar from "@hsr/components/avatarBar";

export default function CharacterCatalogDrawer() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const transI18n = useTranslations("DataPage");

  useEffect(() => {
    if (!isOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector('[aria-labelledby="character-filter-title"]')) {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isOpen]);

  return (
    <>
      {!isOpen && (
        <>
          <button
            type="button"
            aria-label="Settings"
            title="Settings"
            onClick={() => router.push("/settings")}
            className="hsr-settings-trigger fixed bottom-[12px] z-[60] flex h-9 w-9 items-center justify-center rounded-full border border-base-content/20 bg-base-100/35 text-base-content shadow-lg backdrop-blur-md transition-colors hover:bg-base-100/55 sm:h-10 sm:w-10"
          >
            <Settings className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label={transI18n("avatars")}
            aria-expanded={isOpen}
            title={transI18n("avatars")}
            onClick={() => setIsOpen(true)}
            className="hsr-catalog-trigger fixed bottom-[12px] z-[60] flex h-9 w-9 items-center justify-center rounded-full border border-base-content/20 bg-base-100/35 text-base-content shadow-lg backdrop-blur-md transition-colors hover:bg-base-100/55 sm:h-10 sm:w-10"
          >
            <Menu className="h-5 w-5" />
          </button>
        </>
      )}

      {isOpen && (
        <div className="hsr-catalog-drawer-root fixed inset-y-0 right-0 z-[80]">
          <button
            type="button"
            aria-label={transI18n("cancel")}
            onClick={() => setIsOpen(false)}
            className="absolute inset-0 bg-transparent"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={transI18n("avatars")}
            className="hsr-character-catalog-panel absolute inset-y-0 left-0 flex w-[min(88vw,595px)] max-w-[calc(100vw-76px)] flex-col overflow-hidden sm:w-[min(40vw,595px)] lg:w-[min(31vw,595px)]"
          >
            <div className="min-h-0 flex-1 overflow-hidden">
              <AvatarBar compact onClose={() => setIsOpen(false)} />
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
