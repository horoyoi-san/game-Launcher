
import { create } from 'zustand'

interface ModalState {
    isOpenDownloadDataModal: boolean;
    isOpenPrepareServerModal: boolean;
    isOpenCloseModal: boolean;
    isOpenSettingModal: boolean;
    setIsOpenDownloadDataModal: (modal: boolean) => void;
    setIsOpenPrepareServerModal: (modal: boolean) => void;
    setIsOpenCloseModal: (modal: boolean) => void;
    setIsOpenSettingModal: (modal: boolean) => void;
}

const useModalStore = create<ModalState>((set, get) => ({
    isOpenDownloadDataModal: false,
    isOpenPrepareServerModal: false,
    isOpenCloseModal: false,
    isOpenSettingModal: false,
    setIsOpenDownloadDataModal: (modal: boolean) => set({ isOpenDownloadDataModal: modal }),
    setIsOpenPrepareServerModal: (modal: boolean) => set({ isOpenPrepareServerModal: modal }),
    setIsOpenCloseModal: (modal: boolean) => set({ isOpenCloseModal: modal }),
    setIsOpenSettingModal: (modal: boolean) => set({ isOpenSettingModal: modal }),
}));

export default useModalStore;
