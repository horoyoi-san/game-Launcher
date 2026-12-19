"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { PanelLeft, X } from "lucide-react"
import PageNavigation from "@hsr/components/pageNavigation"

export default function PageNavigationRegion() {
  const pathname = usePathname()
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => setIsOpen(false), [pathname])

  if (pathname === "/settings") return null

  return (
    <>
      <aside className="relative z-20 hidden h-full w-[clamp(16rem,22vw,26.25rem)] shrink-0 overflow-hidden bg-transparent lg:flex">
        <PageNavigation />
      </aside>
      <button
        type="button"
        aria-label="Open page navigation"
        aria-expanded={isOpen}
        aria-controls="hsr-page-navigation-drawer"
        onClick={() => setIsOpen(true)}
        className="hsr-page-nav-trigger fixed bottom-3 z-[60] flex h-9 w-9 items-center justify-center rounded-full border border-base-content/20 bg-base-100/35 text-base-content shadow-lg backdrop-blur-md transition-colors hover:bg-base-100/55 sm:h-10 sm:w-10 lg:hidden"
      >
        <PanelLeft className="h-4 w-4 sm:h-5 sm:w-5" />
      </button>
      {isOpen && (
        <div className="hsr-page-navigation-drawer-root fixed inset-y-0 right-0 z-[80] lg:hidden">
          <button
            type="button"
            aria-label="Close page navigation"
            onClick={() => setIsOpen(false)}
            className="absolute inset-0 bg-black/55 backdrop-blur-sm"
          />
          <aside
            id="hsr-page-navigation-drawer"
            aria-label="Page navigation"
            className="hsr-page-navigation-drawer absolute inset-y-0 left-0 overflow-y-auto"
          >
            <div className="h-full min-h-0 overflow-y-auto">
              <button
                type="button"
                aria-label="Close page navigation"
                onClick={() => setIsOpen(false)}
                className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-slate-950/45 text-white/80"
              >
                <X className="h-4 w-4" />
              </button>
              <PageNavigation />
            </div>
          </aside>
        </div>
      )}
    </>
  )
}
