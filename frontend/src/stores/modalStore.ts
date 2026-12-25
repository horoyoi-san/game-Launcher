
import { create } from 'zustand'

interface ModalState {
    isOpenCloseModal: boolean;
    isOpenSettingModal: boolean;

    setIsOpenCloseModal: (modal: boolean) => void;
    setIsOpenSettingModal: (modal: boolean) => void;
}

const useModalStore = create<ModalState>((set) => ({
    isOpenCloseModal: false,
    isOpenSettingModal: false,

    setIsOpenCloseModal: (modal: boolean) => set({ isOpenCloseModal: modal }),
    setIsOpenSettingModal: (modal: boolean) => set({ isOpenSettingModal: modal }),
}));

export default useModalStore;