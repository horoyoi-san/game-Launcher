import { createRootRoute, Outlet, useRouterState } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { ToastContainer } from 'react-toastify'
import { useGlobalEvents } from '@/hooks';
import useModalStore from '@/stores/modalStore';;
import SettingModal from '@/components/settingModal';
import CloseModal from '@/components/closeModal';
import Header from '@/components/header';

export const Route = createRootRoute({
    component: RootLayout
})

const pixelTiles = Array.from({ length: 96 }, (_, index) => {
    const column = index % 12
    const row = Math.floor(index / 12)

    return {
        id: index,
        order: Math.round(Math.max(Math.abs(column - 5.5), Math.abs(row - 3.5))),
    }
})

function RootLayout() {
    const { setIsOpenCloseModal, isOpenCloseModal, isOpenSettingModal, setIsOpenSettingModal } = useModalStore()
    const pathname = useRouterState({ select: (state) => state.location.pathname })
    const previousPathname = useRef(pathname)
    const [showPixelTransition, setShowPixelTransition] = useState(false)

    useGlobalEvents();

    useEffect(() => {
        if (previousPathname.current === pathname) return
        previousPathname.current = pathname
        setShowPixelTransition(true)
        const timeout = window.setTimeout(() => setShowPixelTransition(false), 430)
        return () => window.clearTimeout(timeout)
    }, [pathname])


    return (
        <>
            <div className="arcade-overlay" aria-hidden="true" />
            <Header />

            <div className="min-h-[78vh]">
                <Outlet />
            </div>

            {showPixelTransition && (
                <div className="pixel-transition" aria-hidden="true">
                    {pixelTiles.map((tile) => (
                        <span
                            key={tile.id}
                            className="pixel-transition__tile"
                            style={{ animationDelay: `${tile.order * 30}ms` }}
                        />
                    ))}
                </div>
            )}

            <CloseModal isOpen={isOpenCloseModal} onClose={() => setIsOpenCloseModal(false)} />
            <SettingModal isOpen={isOpenSettingModal} onClose={() => setIsOpenSettingModal(false)} />
            <ToastContainer
                theme="dark"
                toastClassName="arcade-frame"
                progressClassName="!bg-cyan-300"
            />
        </>
    )
}
